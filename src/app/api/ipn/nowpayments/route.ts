import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { verifyNowPaymentsSignature, hasNowPaymentsIpnSecret } from "@/lib/nowpayments";
import { fulfillCheckoutSession } from "@/lib/fulfillment";
import { applyPaidSideEffects } from "@/lib/post-purchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// IPN-Callback von NOWPayments (Server-zu-Server). Signiert per HMAC-SHA512.
// Liefert erst bei payment_status "finished" aus (voll bezahlt & abgeschlossen).
// Idempotent über die synthetische Session-ID "np_<orderId>" – mehrfache Callbacks schaden nicht.
export async function POST(req: NextRequest) {
  if (!hasNowPaymentsIpnSecret()) {
    console.error("[ipn/nowpayments] NOWPAYMENTS_IPN_SECRET nicht gesetzt – Callback abgelehnt.");
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const raw = await req.text();
  const sig = req.headers.get("x-nowpayments-sig");
  if (!verifyNowPaymentsSignature(raw, sig)) {
    console.error("[ipn/nowpayments] Ungültige Signatur – Callback abgelehnt.");
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const orderId = String(payload.order_id ?? "").trim();
  const status = String(payload.payment_status ?? "").toLowerCase();
  if (!orderId) return NextResponse.json({ ok: true });

  // Nur bei vollständig abgeschlossener Zahlung ausliefern. Andere Status (waiting,
  // confirming, confirmed, sending, partially_paid, …) nur bestätigen.
  if (status !== "finished") {
    return NextResponse.json({ ok: true });
  }

  const pending = await db.pendingCheckout.findUnique({ where: { id: orderId } });
  if (!pending || pending.provider !== "nowpayments") {
    return NextResponse.json({ ok: true });
  }

  // Integrität: der von NOWPayments bestätigte Preis muss unserer gespeicherten Summe entsprechen.
  const priceAmount = Number(payload.price_amount);
  const priceCurrency = String(payload.price_currency ?? "").toLowerCase();
  const expected = Math.round(pending.totalCents) / 100;
  if (!Number.isFinite(priceAmount) || Math.abs(priceAmount - expected) > 0.009 || priceCurrency !== "eur") {
    console.error(
      `[ipn/nowpayments] Betrags-/Währungs-Mismatch (Order ${orderId}): ` +
        `${priceAmount} ${priceCurrency}, erwartet ${expected} eur.`
    );
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  let metadata: Record<string, string> = {};
  try {
    metadata = JSON.parse(pending.metadata) as Record<string, string>;
  } catch {
    console.error(`[ipn/nowpayments] Metadaten von Order ${orderId} nicht lesbar.`);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const syntheticSession = {
    id: `np_${orderId}`,
    customer_email: pending.email,
    customer_details: { email: pending.email },
    amount_total: pending.totalCents,
    metadata,
  } as unknown as Stripe.Checkout.Session;

  try {
    const order = await fulfillCheckoutSession(syntheticSession);
    await applyPaidSideEffects(order, metadata);
    await db.pendingCheckout.updateMany({
      where: { id: orderId, consumedAt: null },
      data: { consumedAt: new Date() },
    });
  } catch (err) {
    console.error("[ipn/nowpayments] Lieferung fehlgeschlagen:", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
