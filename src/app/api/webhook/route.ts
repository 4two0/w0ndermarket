import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { fulfillOrder } from "@/lib/fulfillment";

export const runtime = "nodejs";
// Rohen Body fuer die Signaturpruefung behalten.
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!stripe) {
    return NextResponse.json({ error: "Stripe nicht konfiguriert." }, { status: 503 });
  }

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const sig = req.headers.get("stripe-signature");
  const raw = await req.text();

  if (!secret || !sig) {
    return NextResponse.json({ error: "Webhook-Secret fehlt." }, { status: 400 });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(raw, sig, secret);
  } catch (err: any) {
    console.error("[webhook] Signatur ungültig:", err?.message);
    return NextResponse.json({ error: "Signatur ungültig." }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as any;
    const email: string =
      session.customer_details?.email || session.customer_email || "";
    let cart: { productId: string; quantity: number }[] = [];
    try {
      cart = JSON.parse(session.metadata?.cart || "[]");
    } catch {
      cart = [];
    }
    try {
      await fulfillOrder(session.id, email, cart);
      console.log(`[webhook] Bestellung ${session.id} ausgeliefert an ${email}`);
    } catch (err) {
      console.error("[webhook] Lieferung fehlgeschlagen:", err);
      // 500 -> Stripe wiederholt den Webhook (Lieferung ist idempotent).
      return NextResponse.json({ error: "Lieferung fehlgeschlagen." }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
