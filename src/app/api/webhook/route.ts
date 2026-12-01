import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { fulfillCheckoutSession, markOrderRefunded } from "@/lib/fulfillment";

export const runtime = "nodejs";
// Rohen Body für die Signaturprüfung behalten.
export const dynamic = "force-dynamic";

// Stripe-Events (im Dashboard aktivieren):
//   checkout.session.completed               -> Lieferung (nur wenn payment_status === "paid")
//   checkout.session.async_payment_succeeded -> Lieferung bei verzögerten Zahlarten (z. B. SEPA)
//   charge.refunded                          -> Bestellung als REFUNDED markieren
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
          `[webhook] ${event.type} für ${session.id} mit payment_status=${session.payment_status} – Lieferung wartet auf Zahlungseingang.`
        );
        break;
      }
      try {
        const order = await fulfillCheckoutSession(session);
        console.log(`[webhook] Session ${session.id} ausgeliefert (Bestellung ${order.id}, ${order.email}).`);
      } catch (err) {
        console.error(`[webhook] Lieferung für ${session.id} fehlgeschlagen:`, err);
        // 500 -> Stripe wiederholt den Webhook (Lieferung ist idempotent).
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
        const found = await markOrderRefunded(session.id);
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
