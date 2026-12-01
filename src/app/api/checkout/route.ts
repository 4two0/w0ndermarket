import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getAvailableKeyCounts } from "@/lib/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_UNITS_PER_LINE = 10;

// Erstellt eine Stripe-Checkout-Session. Preise kommen IMMER aus der Datenbank,
// niemals aus Daten des Clients. Produkte werden mit ihrem echten Namen übergeben.
export async function POST(req: NextRequest) {
  if (!stripe) {
    return NextResponse.json(
      { error: "Stripe ist nicht konfiguriert (STRIPE_SECRET_KEY fehlt)." },
      { status: 503 }
    );
  }

  let rawItems: unknown[];
  try {
    const body = await req.json();
    rawItems = Array.isArray(body?.items) ? body.items : [];
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  // Gleiche Produkt-IDs zusammenfassen, Mengen validieren.
  const wanted = new Map<string, number>();
  for (const it of rawItems) {
    if (!it || typeof it !== "object") continue;
    const id = String((it as Record<string, unknown>).id ?? "").trim();
    const qty = Math.floor(Number((it as Record<string, unknown>).qty) || 0);
    if (!id || qty < 1) continue;
    wanted.set(id, (wanted.get(id) ?? 0) + qty);
  }
  if (wanted.size === 0) {
    return NextResponse.json({ error: "Warenkorb ist leer." }, { status: 400 });
  }

  const ids = Array.from(wanted.keys());
  const [products, stock] = await Promise.all([
    db.product.findMany({ where: { id: { in: ids } } }),
    getAvailableKeyCounts(ids),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
  const cart: { productId: string; quantity: number }[] = [];

  for (const [id, qty] of wanted) {
    const product = byId.get(id);
    if (!product || !product.active) {
      return NextResponse.json(
        {
          error: `Ein Artikel in deinem Warenkorb ist nicht mehr erhältlich${product ? ` („${product.title}“)` : ""}. Bitte entferne ihn und versuche es erneut.`,
        },
        { status: 400 }
      );
    }
    if (qty > MAX_UNITS_PER_LINE) {
      return NextResponse.json(
        { error: `„${product.title}“: maximal ${MAX_UNITS_PER_LINE} Stück pro Bestellung.` },
        { status: 400 }
      );
    }
    const available = stock[id] ?? 0;
    if (available === 0) {
      return NextResponse.json(
        { error: `„${product.title}“ ist leider ausverkauft. Bitte entferne den Artikel aus dem Warenkorb.` },
        { status: 409 }
      );
    }
    if (qty > available) {
      return NextResponse.json(
        {
          error: `„${product.title}“: nur noch ${available} Stück verfügbar, du hast ${qty} im Warenkorb. Bitte reduziere die Menge.`,
        },
        { status: 409 }
      );
    }

    lineItems.push({
      quantity: qty,
      price_data: {
        currency: "eur",
        unit_amount: product.priceCents,
        product_data: {
          name: product.title,
          description: product.subtitle || undefined,
          metadata: { productId: product.id },
        },
      },
    });
    cart.push({ productId: product.id, quantity: qty });
  }

  const user = await getCurrentUser();
  const base = process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin;

  const metadata: Record<string, string> = { cart: JSON.stringify(cart) };
  if (user) metadata.userId = user.id;

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      // productId + Menge (und ggf. userId) in den Metadaten, damit die Lieferung
      // weiß, welche Keys auszuliefern sind und welchem Konto die Bestellung gehört.
      metadata,
      ...(user ? { customer_email: user.email } : {}),
      customer_creation: "always",
      success_url: `${base}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/?canceled=1`,
    });

    if (!session.url) throw new Error("Stripe hat keine Checkout-URL geliefert.");
    return NextResponse.json({ url: session.url });
  } catch (err: unknown) {
    console.error("[checkout] Fehler:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Checkout konnte nicht erstellt werden. Bitte versuche es später erneut." },
      { status: 500 }
    );
  }
}
