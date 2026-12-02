import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getCurrentUser } from "@/lib/auth";
import { getLocale, getT } from "@/lib/i18n/server";
import { getBool, SETTING_KEYS } from "@/lib/settings";
import { buildCheckoutPlan, isPlanError } from "@/lib/checkout-core";
import { isPayPalConfigured, capturePayPalOrder, centsToAmount } from "@/lib/paypal";
import { fulfillCheckoutSession } from "@/lib/fulfillment";
import { applyPaidSideEffects } from "@/lib/post-purchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Captured eine zuvor gestartete PayPal-Bestellung und liefert aus.
// Sicherheit: Die Summe wird serverseitig NEU berechnet (buildCheckoutPlan) und mit dem
// von PayPal tatsächlich eingezogenen Betrag abgeglichen. Stimmt er nicht exakt überein
// (z. B. manipulierter Warenkorb zwischen Start und Capture), wird NICHT ausgeliefert.
// Die Lieferung selbst ist idempotent über die synthetische Session-ID "pp_<orderId>".
export async function POST(req: NextRequest) {
  const [locale, t, tw] = await Promise.all([getLocale(), getT("shop"), getT("wallet")]);

  if (!isPayPalConfigured()) {
    return NextResponse.json({ error: t("checkout.notConfigured") }, { status: 503 });
  }

  let paypalOrderId = "";
  let rawItems: unknown[];
  let couponCodeInput = "";
  let useBalance = false;
  try {
    const body = await req.json();
    paypalOrderId = String(body?.orderID ?? "").trim();
    rawItems = Array.isArray(body?.items) ? body.items : [];
    couponCodeInput = typeof body?.couponCode === "string" ? body.couponCode : "";
    useBalance = body?.useBalance === true;
  } catch {
    return NextResponse.json({ error: t("checkout.invalidRequest") }, { status: 400 });
  }
  if (!paypalOrderId) {
    return NextResponse.json({ error: t("checkout.invalidRequest") }, { status: 400 });
  }

  const user = await getCurrentUser();
  if (!user && !(await getBool(SETTING_KEYS.guestCheckout))) {
    return NextResponse.json({ error: tw("checkout.loginRequired") }, { status: 401 });
  }

  const plan = await buildCheckoutPlan({
    rawItems,
    couponCodeInput,
    useBalance,
    userId: user?.id ?? null,
    userEmail: user?.email ?? null,
    locale,
    t,
    tw,
  });
  if (isPlanError(plan)) {
    return NextResponse.json({ error: plan.error }, { status: plan.status });
  }
  if (plan.totalCents === 0) {
    return NextResponse.json({ error: tw("checkout.paypalZeroTotal") }, { status: 400 });
  }

  // PayPal einziehen (idempotent bei ORDER_ALREADY_CAPTURED).
  let capture;
  try {
    capture = await capturePayPalOrder(paypalOrderId, paypalOrderId);
  } catch (err) {
    console.error("[paypal/capture] Fehler:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: t("checkout.failed") }, { status: 502 });
  }

  // Niemals dem Browser vertrauen: eingezogenen Betrag + Währung gegen unsere Summe prüfen.
  const amountOk = capture.amountValue === centsToAmount(plan.totalCents) && capture.currency === "EUR";
  const statusOk = capture.status === "COMPLETED";
  if (!statusOk || !amountOk) {
    console.error(
      `[paypal/capture] Verifizierung fehlgeschlagen (Order ${paypalOrderId}): status=${capture.status}, ` +
        `Betrag=${capture.amountValue} ${capture.currency}, erwartet=${centsToAmount(plan.totalCents)} EUR.`
    );
    return NextResponse.json({ error: t("checkout.paypalVerifyFailed") }, { status: 400 });
  }

  const email = (user?.email || capture.payerEmail || "").trim();

  // Synthetische Session wie beim 0-€-/Guthaben-Pfad – die Lieferung kennt nur dieses Shape.
  const syntheticSession = {
    id: `pp_${paypalOrderId}`,
    customer_email: email,
    customer_details: { email },
    amount_total: plan.totalCents,
    metadata: plan.metadata,
  } as unknown as Stripe.Checkout.Session;

  try {
    const order = await fulfillCheckoutSession(syntheticSession);
    await applyPaidSideEffects(order, plan.metadata);
    return NextResponse.json({ url: `/success?order=${encodeURIComponent(order.id)}` });
  } catch (err) {
    console.error("[paypal/capture] Lieferung fehlgeschlagen:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: t("checkout.failed") }, { status: 500 });
  }
}
