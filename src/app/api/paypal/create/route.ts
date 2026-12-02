import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { getLocale, getT } from "@/lib/i18n/server";
import { getBool, SETTING_KEYS } from "@/lib/settings";
import { buildCheckoutPlan, isPlanError } from "@/lib/checkout-core";
import { isPayPalConfigured, createPayPalOrder } from "@/lib/paypal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BRAND = "w0nder.Market";

// Startet eine PayPal-Bestellung. Betrag + Positionen werden serverseitig aus der
// Datenbank berechnet (siehe buildCheckoutPlan) – identisch zum Stripe-Checkout.
// Der tatsächliche Einzug + die Lieferung passieren erst beim Capture (siehe ../capture).
export async function POST(req: NextRequest) {
  const [locale, t, tw] = await Promise.all([getLocale(), getT("shop"), getT("wallet")]);

  if (!isPayPalConfigured()) {
    return NextResponse.json({ error: t("checkout.notConfigured") }, { status: 503 });
  }

  let rawItems: unknown[];
  let couponCodeInput = "";
  let useBalance = false;
  try {
    const body = await req.json();
    rawItems = Array.isArray(body?.items) ? body.items : [];
    couponCodeInput = typeof body?.couponCode === "string" ? body.couponCode : "";
    useBalance = body?.useBalance === true;
  } catch {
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

  // Deckt Guthaben/Rabatt die Bestellung komplett ab, ist keine PayPal-Zahlung nötig.
  if (plan.totalCents === 0) {
    return NextResponse.json({ error: tw("checkout.paypalZeroTotal") }, { status: 400 });
  }

  try {
    const referenceId = randomUUID();
    const description = `${BRAND} · ${plan.firstLineName}${plan.lineCount > 1 ? " …" : ""}`;
    const paypalOrderId = await createPayPalOrder({
      amountCents: plan.totalCents,
      currency: "EUR",
      referenceId,
      description,
      brandName: BRAND,
    });
    return NextResponse.json({ id: paypalOrderId });
  } catch (err) {
    console.error("[paypal/create] Fehler:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: t("checkout.failed") }, { status: 502 });
  }
}
