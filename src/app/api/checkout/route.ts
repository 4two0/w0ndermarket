import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getAvailableKeyCountsByVariant } from "@/lib/products";
import { durationLabelFor } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n/server";
import { encodeCartMetadata, MAX_UNITS_PER_LINE } from "@/lib/cart-metadata";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Erstellt eine Stripe-Checkout-Session. Preise kommen IMMER aus der Datenbank
// (Preis der gewählten Laufzeit-Variante), niemals aus Daten des Clients.
// Produkte werden mit ihrem echten Namen und der Laufzeit übergeben.
// Fehlermeldungen und Laufzeit-Bezeichnungen der Stripe-Positionen kommen in der Sprache
// des Käufers; die Sprache wird zusätzlich in den Session-Metadaten (locale) gespeichert,
// damit die Liefer-E-Mail sie verwenden kann.
export async function POST(req: NextRequest) {
  const [locale, t] = await Promise.all([getLocale(), getT("shop")]);
  const durationLabel = (code: string) => durationLabelFor(locale, code);

  if (!stripe) {
    return NextResponse.json({ error: t("checkout.notConfigured") }, { status: 503 });
  }

  let rawItems: unknown[];
  try {
    const body = await req.json();
    rawItems = Array.isArray(body?.items) ? body.items : [];
  } catch {
    return NextResponse.json({ error: t("checkout.invalidRequest") }, { status: 400 });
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
    const available = stock[variantId] ?? 0;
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
  }

  const user = await getCurrentUser();
  const base = process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;

  const metadata: Record<string, string> = encodeCartMetadata(cart);
  if (user) metadata.userId = user.id;
  metadata.locale = locale;

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      // productId + variantId + Menge (und ggf. userId) in den Metadaten, damit die Lieferung
      // weiß, aus welchem Laufzeit-Pool Keys auszuliefern sind und wem die Bestellung gehört.
      metadata,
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
