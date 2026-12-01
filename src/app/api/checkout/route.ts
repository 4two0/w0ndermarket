import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getAvailableKeyCountsByVariant, MIRAGE_STOCK } from "@/lib/products";
import { durationLabelFor } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n/server";
import { formatEUR } from "@/lib/format";
import { encodeCartMetadata, MAX_UNITS_PER_LINE } from "@/lib/cart-metadata";
import { computePricing } from "@/lib/pricing";
import { getBool, SETTING_KEYS } from "@/lib/settings";
import { fulfillCheckoutSession } from "@/lib/fulfillment";
import { applyPaidSideEffects } from "@/lib/post-purchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Erstellt eine Stripe-Checkout-Session. Preise kommen IMMER aus der Datenbank
// (Preis der gewählten Laufzeit-Variante), niemals aus Daten des Clients.
// Optional: Gutscheincode (couponCode) und Guthaben (useBalance) – beide werden
// ausschließlich serverseitig geprüft und auf die Summe angewendet (siehe lib/pricing.ts).
// Deckt das Guthaben die Bestellung komplett (Gesamtbetrag 0), wird ohne Stripe direkt
// ausgeliefert. Alle Beträge wandern zusätzlich in die Session-Metadaten, damit der Webhook
// Guthaben belasten, den Gutschein hochzählen und die Bestellung sauber verbuchen kann.
export async function POST(req: NextRequest) {
  const [locale, t, tw] = await Promise.all([getLocale(), getT("shop"), getT("wallet")]);
  const durationLabel = (code: string) => durationLabelFor(locale, code);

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

  // Gast-Checkout respektieren: ist er deaktiviert, muss man sich anmelden.
  if (!user && !(await getBool(SETTING_KEYS.guestCheckout))) {
    return NextResponse.json({ error: tw("checkout.loginRequired") }, { status: 401 });
  }

  // Gleiche Varianten zusammenfassen, Mengen validieren. Jede Zeile = (productId, variantId).
  const wanted = new Map<string, { productId: string; qty: number }>();
  for (const it of rawItems) {
    if (!it || typeof it !== "object") continue;
    const r = it as Record<string, unknown>;
    const productId = String(r.productId ?? "").trim();
    const variantId = String(r.variantId ?? "").trim();
    const qty = Math.floor(Number(r.qty) || 0);
    if (!productId || !variantId || qty < 1) continue;
    const prev = wanted.get(variantId);
    if (prev && prev.productId !== productId) {
      return NextResponse.json({ error: t("checkout.invalidCart") }, { status: 400 });
    }
    wanted.set(variantId, { productId, qty: (prev?.qty ?? 0) + qty });
  }
  if (wanted.size === 0) {
    return NextResponse.json({ error: t("checkout.emptyCart") }, { status: 400 });
  }

  const variantIds = Array.from(wanted.keys());
  const [variants, stock] = await Promise.all([
    db.productVariant.findMany({ where: { id: { in: variantIds } }, include: { product: true } }),
    getAvailableKeyCountsByVariant(variantIds),
  ]);
  const byId = new Map(variants.map((v) => [v.id, v]));

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
  const cart: { productId: string; variantId: string; quantity: number }[] = [];
  const pricingLines: { variantId: string; unitCents: number; quantity: number }[] = [];

  for (const [variantId, { productId, qty }] of wanted) {
    const variant = byId.get(variantId);
    if (!variant || variant.productId !== productId || !variant.active || !variant.product.active) {
      const title = variant ? `${variant.product.title} · ${durationLabel(variant.duration)}` : null;
      return NextResponse.json(
        { error: title ? t("checkout.unavailableNamed", { name: title }) : t("checkout.unavailable") },
        { status: 400 }
      );
    }
    const name = `${variant.product.title} · ${durationLabel(variant.duration)}`;
    if (qty > MAX_UNITS_PER_LINE) {
      return NextResponse.json(
        { error: t("checkout.maxPerOrder", { name, max: MAX_UNITS_PER_LINE }) },
        { status: 400 }
      );
    }
    // [MIRAGE] Mirage-gebundene Varianten haben keinen Pool, gelten aber als verfügbar.
    const mirageBound = !!variant.product.mirageProductRef && !!variant.mirageTier;
    const available = mirageBound ? MIRAGE_STOCK : stock[variantId] ?? 0;
    if (available === 0) {
      return NextResponse.json({ error: t("checkout.soldOut", { name }) }, { status: 409 });
    }
    if (qty > available) {
      return NextResponse.json(
        { error: t("checkout.notEnough", { name, count: available, qty }) },
        { status: 409 }
      );
    }

    lineItems.push({
      quantity: qty,
      price_data: {
        currency: "eur",
        unit_amount: variant.priceCents,
        product_data: {
          name,
          description: variant.product.subtitle || undefined,
          metadata: { productId: variant.productId, variantId: variant.id, duration: variant.duration },
        },
      },
    });
    cart.push({ productId: variant.productId, variantId: variant.id, quantity: qty });
    pricingLines.push({ variantId: variant.id, unitCents: variant.priceCents, quantity: qty });
  }

  // Preisaufstellung: Gutschein → Stufe → Guthaben (einzige Quelle der Wahrheit).
  const pricing = await computePricing({
    lineItems: pricingLines,
    userId: user?.id ?? null,
    couponCode: couponCodeInput,
    useBalance: useBalance && !!user,
  });

  // Ungültiger Gutschein → klare Meldung statt stillem Verwerfen.
  if (couponCodeInput.trim() && pricing.couponError) {
    const msg = tw(`coupon.errors.${pricing.couponError}`, {
      min: formatEUR(pricing.couponMinOrderCents, locale),
    });
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  // Metadaten für Lieferung und Webhook-Nebeneffekte.
  const metadata: Record<string, string> = encodeCartMetadata(cart);
  if (user) metadata.userId = user.id;
  metadata.locale = locale;
  metadata.subtotalCents = String(pricing.subtotalCents);
  metadata.discountCents = String(pricing.couponDiscountCents);
  metadata.tierDiscountCents = String(pricing.tierDiscountCents);
  metadata.balanceUsedCents = String(pricing.balanceUsedCents);
  if (pricing.couponCode) metadata.couponCode = pricing.couponCode;

  // Deckt das Guthaben (bzw. ein 100 %-Rabatt) alles ab: ohne Stripe direkt ausliefern.
  if (pricing.totalCents === 0) {
    if (!user) {
      // Ohne Konto fehlt uns eine verlässliche E-Mail für die 0-€-Bestellung.
      return NextResponse.json({ error: tw("checkout.loginRequired") }, { status: 401 });
    }
    try {
      const syntheticId = `bal_${Date.now().toString(36)}_${randomUUID()}`;
      const syntheticSession = {
        id: syntheticId,
        customer_email: user.email,
        customer_details: { email: user.email },
        amount_total: 0,
        metadata,
      } as unknown as Stripe.Checkout.Session;
      const order = await fulfillCheckoutSession(syntheticSession);
      await applyPaidSideEffects(order, metadata);
      return NextResponse.json({ url: `/success?order=${encodeURIComponent(order.id)}` });
    } catch (err) {
      console.error("[checkout] 0-€-Lieferung fehlgeschlagen:", err);
      return NextResponse.json({ error: t("checkout.failed") }, { status: 500 });
    }
  }

  // Ab hier ist eine echte Zahlung nötig – Stripe muss konfiguriert sein.
  if (!stripe) {
    return NextResponse.json({ error: t("checkout.notConfigured") }, { status: 503 });
  }

  const base = process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;
  const reductionCents = pricing.subtotalCents - pricing.totalCents; // Gutschein + Stufe + Guthaben

  try {
    // Gutschein/Stufe/Guthaben als ein einmaliger Stripe-Rabatt (amount_off) abbilden, damit die
    // Positionen (für die Lieferung) erhalten bleiben und der tatsächlich belastete Betrag stimmt.
    let discounts: Stripe.Checkout.SessionCreateParams.Discount[] | undefined;
    if (reductionCents > 0) {
      const coupon = await stripe.coupons.create({
        amount_off: reductionCents,
        currency: "eur",
        duration: "once",
        name: "w0nder.Market Rabatt",
      });
      discounts = [{ coupon: coupon.id }];
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      metadata,
      ...(discounts ? { discounts } : {}),
      ...(user ? { customer_email: user.email } : {}),
      customer_creation: "always",
      locale,
      success_url: `${base}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/?canceled=1`,
    });

    if (!session.url) throw new Error("Stripe hat keine Checkout-URL geliefert.");
    return NextResponse.json({ url: session.url });
  } catch (err: unknown) {
    console.error("[checkout] Fehler:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: t("checkout.failed") }, { status: 500 });
  }
}
