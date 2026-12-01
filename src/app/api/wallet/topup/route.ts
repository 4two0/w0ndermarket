import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { requireUser } from "@/lib/auth";
import { getLocale, getT } from "@/lib/i18n/server";
import { formatEUR } from "@/lib/format";
import { MIN_TOPUP_CENTS, MAX_TOPUP_CENTS } from "@/lib/post-purchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Guthaben aufladen: erstellt eine Stripe-Checkout-Session, die KEIN Produkt liefert, sondern
// per metadata.kind="wallet_topup" markiert ist. Der gemeinsame Webhook (/api/webhook) verbucht
// die bezahlte Session als TOPUP-Guthaben (idempotent). Der Betrag kommt serverseitig gedeckelt.
// Grenzen (MIN/MAX_TOPUP_CENTS) liegen in lib/post-purchase.ts.

export async function POST(req: NextRequest) {
  const [user, locale, tw] = await Promise.all([
    requireUser("/account/balance"),
    getLocale(),
    getT("wallet"),
  ]);

  if (!stripe) {
    return NextResponse.json({ error: tw("balance.error") }, { status: 503 });
  }

  let amountCents = 0;
  try {
    const body = await req.json();
    // Akzeptiert amountCents (Ganzzahl) oder amountEuros (Dezimal) aus dem Formular.
    if (typeof body?.amountCents === "number") {
      amountCents = Math.round(body.amountCents);
    } else if (body?.amountEuros != null) {
      amountCents = Math.round(Number(body.amountEuros) * 100);
    }
  } catch {
    return NextResponse.json(
      { error: tw("balance.invalidAmount", { min: formatEUR(MIN_TOPUP_CENTS, locale) }) },
      { status: 400 }
    );
  }

  if (!Number.isFinite(amountCents) || amountCents < MIN_TOPUP_CENTS || amountCents > MAX_TOPUP_CENTS) {
    return NextResponse.json(
      { error: tw("balance.invalidAmount", { min: formatEUR(MIN_TOPUP_CENTS, locale) }) },
      { status: 400 }
    );
  }

  const base = process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;

  try {
    const metadata: Record<string, string> = {
      kind: "wallet_topup",
      userId: user.id,
      amountCents: String(amountCents),
      locale,
    };
    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = {
      quantity: 1,
      price_data: {
        currency: "eur",
        unit_amount: amountCents,
        product_data: { name: "w0nder.Market Guthaben" },
      },
    };
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [lineItem],
      metadata,
      customer_email: user.email,
      customer_creation: "always",
      locale,
      success_url: `${base}/account/balance?topup=1`,
      cancel_url: `${base}/account/balance?canceled=1`,
    });
    if (!session.url) throw new Error("Stripe hat keine Checkout-URL geliefert.");
    return NextResponse.json({ url: session.url });
  } catch (err: unknown) {
    console.error("[wallet/topup] Fehler:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: tw("balance.error") }, { status: 500 });
  }
}
