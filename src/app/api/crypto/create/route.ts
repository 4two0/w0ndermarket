import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getLocale, getT } from "@/lib/i18n/server";
import { getBool, SETTING_KEYS } from "@/lib/settings";
import { buildCheckoutPlan, isPlanError } from "@/lib/checkout-core";
import { isNowPaymentsConfigured, createNowPaymentsInvoice } from "@/lib/nowpayments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BRAND = "w0nder.Market";

// Startet eine Krypto-Zahlung (NOWPayments, gehostete Rechnung). Betrag + Positionen werden
// serverseitig aus der DB berechnet (buildCheckoutPlan) und als PendingCheckout gespeichert,
// damit der asynchrone IPN-Callback (der nur die order_id kennt) später ausliefern kann.
export async function POST(req: NextRequest) {
  const [locale, t, tw] = await Promise.all([getLocale(), getT("shop"), getT("wallet")]);

  if (!isNowPaymentsConfigured()) {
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
  if (plan.totalCents === 0) {
    return NextResponse.json({ error: tw("checkout.paypalZeroTotal") }, { status: 400 });
  }

  const orderId = randomUUID();

  // Offene Sitzung speichern – der IPN-Callback liest sie anhand der order_id wieder aus.
  try {
    await db.pendingCheckout.create({
      data: {
        id: orderId,
        provider: "nowpayments",
        email: user?.email ?? "",
        userId: user?.id ?? null,
        totalCents: plan.totalCents,
        currency: "EUR",
        metadata: JSON.stringify(plan.metadata),
      },
    });
  } catch (err) {
    console.error("[crypto/create] PendingCheckout fehlgeschlagen:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: t("checkout.failed") }, { status: 500 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;
  try {
    const description = `${BRAND} · ${plan.firstLineName}${plan.lineCount > 1 ? " …" : ""}`;
    const invoice = await createNowPaymentsInvoice({
      amountCents: plan.totalCents,
      currency: "EUR",
      orderId,
      description,
      ipnCallbackUrl: `${baseUrl}/api/ipn/nowpayments`,
      successUrl: `${baseUrl}/success?order=${encodeURIComponent(orderId)}&crypto=1`,
      cancelUrl: `${baseUrl}/?canceled=1`,
    });
    return NextResponse.json({ url: invoice.url });
  } catch (err) {
    console.error("[crypto/create] Fehler:", err instanceof Error ? err.message : err);
    // Verwaiste PendingCheckout aufräumen (nicht kritisch).
    await db.pendingCheckout.deleteMany({ where: { id: orderId, consumedAt: null } }).catch(() => {});
    return NextResponse.json({ error: t("checkout.failed") }, { status: 502 });
  }
}
