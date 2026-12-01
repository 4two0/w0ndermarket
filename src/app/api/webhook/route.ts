import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import {
  fulfillCheckoutSession,
  markOrderRefunded,
  findOrderByStripeSession,
} from "@/lib/fulfillment";
import { db } from "@/lib/db";
import { topUpBalance, refundBalance } from "@/lib/balance";
import { applyPaidSideEffects, toInt, WALLET_TOPUP_PREFIX } from "@/lib/post-purchase";

export const runtime = "nodejs";
// Rohen Body für die Signaturprüfung behalten.
export const dynamic = "force-dynamic";

// Stripe-Events (im Dashboard aktivieren):
//   checkout.session.completed               -> Lieferung (nur wenn payment_status === "paid")
//   checkout.session.async_payment_succeeded -> Lieferung bei verzögerten Zahlarten (z. B. SEPA)
//   charge.refunded                          -> Bestellung als REFUNDED markieren (+ Guthaben zurück)
//
// Guthaben-Aufladungen laufen über DENSELBEN Webhook: solche Sessions tragen metadata.kind="wallet_topup"
// (siehe /api/wallet/topup) und werden hier als TOPUP verbucht statt als Produktkauf ausgeliefert.
export async function POST(req: NextRequest) {
  if (!stripe) {
    return NextResponse.json({ error: "Stripe nicht konfiguriert." }, { status: 503 });
  }

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const sig = req.headers.get("stripe-signature");
  const raw = await req.text();

  if (!secret || !sig) {
    return NextResponse.json({ error: "Webhook-Secret oder Signatur fehlt." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, sig, secret);
  } catch (err: unknown) {
    console.error("[webhook] Signatur ungültig:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Signatur ungültig." }, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status !== "paid") {
        console.log(
          `[webhook] ${event.type} für ${session.id} mit payment_status=${session.payment_status} – wartet auf Zahlungseingang.`
        );
        break;
      }

      // Guthaben-Aufladung statt Produktkauf?
      if (session.metadata?.kind === "wallet_topup") {
        try {
          await fulfillWalletTopUp(session);
        } catch (err) {
          console.error(`[webhook] Guthaben-Aufladung für ${session.id} fehlgeschlagen:`, err);
          return NextResponse.json({ error: "Aufladung fehlgeschlagen." }, { status: 500 });
        }
        break;
      }

      try {
        // Idempotente Lieferung (Webhook + Erfolgsseite können beide aufrufen).
        const existing = await findOrderByStripeSession(session.id);
        const order = existing ?? (await fulfillCheckoutSession(session));
        await applyPaidSideEffects(order, session.metadata);
        console.log(`[webhook] Session ${session.id} ausgeliefert (Bestellung ${order.id}, ${order.email}).`);
      } catch (err) {
        console.error(`[webhook] Lieferung für ${session.id} fehlgeschlagen:`, err);
        // 500 -> Stripe wiederholt den Webhook (Lieferung und Nebeneffekte sind idempotent).
        return NextResponse.json({ error: "Lieferung fehlgeschlagen." }, { status: 500 });
      }
      break;
    }

    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      if (!charge.refunded) {
        console.log(
          `[webhook] Teilerstattung für Charge ${charge.id} (${charge.amount_refunded}/${charge.amount} Cent) – Bestellstatus bleibt PAID.`
        );
        break;
      }
      const paymentIntent =
        typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      if (!paymentIntent) {
        console.warn(`[webhook] charge.refunded ${charge.id} ohne payment_intent – keine Bestellung zuordenbar.`);
        break;
      }
      try {
        const sessions = await stripe.checkout.sessions.list({ payment_intent: paymentIntent, limit: 1 });
        const session = sessions.data[0];
        if (!session) {
          console.warn(`[webhook] Keine Checkout-Session zu PaymentIntent ${paymentIntent} gefunden.`);
          break;
        }
        // Eingesetztes Guthaben zurückbuchen (idempotent) und Bestellung als REFUNDED markieren.
        const order = await db.order.findUnique({
          where: { stripeSessionId: session.id },
          select: { id: true, userId: true, balanceUsedCents: true },
        });
        const found = await markOrderRefunded(session.id);
        if (order?.userId && order.balanceUsedCents > 0) {
          await refundBalance({
            userId: order.userId,
            amountCents: order.balanceUsedCents,
            orderId: order.id,
            stripeSessionId: `refund:${session.id}`,
            note: "Erstattung: eingesetztes Guthaben zurückgebucht",
          });
        }
        console.log(
          found
            ? `[webhook] Bestellung zu Session ${session.id} als REFUNDED markiert.`
            : `[webhook] Erstattung für Session ${session.id}, aber keine Bestellung in der DB gefunden.`
        );
      } catch (err) {
        console.error(`[webhook] Erstattung für ${charge.id} konnte nicht verarbeitet werden:`, err);
        return NextResponse.json({ error: "Erstattung nicht verarbeitet." }, { status: 500 });
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}

/** Guthaben-Aufladung verbuchen (idempotent über die stripeSessionId der Aufladesession). */
async function fulfillWalletTopUp(session: Stripe.Checkout.Session): Promise<void> {
  const userId = session.metadata?.userId;
  const amountCents = session.amount_total ?? toInt(session.metadata?.amountCents);
  if (!userId || amountCents <= 0) {
    console.warn(`[webhook] Guthaben-Aufladung ${session.id} ohne userId/Betrag – übersprungen.`);
    return;
  }
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) {
    console.warn(`[webhook] Guthaben-Aufladung ${session.id}: User ${userId} existiert nicht.`);
    return;
  }
  const booked = await topUpBalance({
    userId,
    amountCents,
    stripeSessionId: `${WALLET_TOPUP_PREFIX}${session.id}`,
    note: "Guthaben-Aufladung",
  });
  console.log(
    booked
      ? `[webhook] Guthaben von ${userId} um ${amountCents} Cent aufgeladen (Session ${session.id}).`
      : `[webhook] Guthaben-Aufladung ${session.id} war bereits verbucht.`
  );
}
