import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { getProduct } from "@/lib/products";

export const runtime = "nodejs";

interface CartItem {
  id: string;
  qty: number;
}

// Erstellt eine Stripe-Checkout-Session. Preise kommen IMMER aus dem Server-Katalog,
// niemals aus dem vom Client gesendeten Betrag.
export async function POST(req: NextRequest) {
  if (!stripe) {
    return NextResponse.json(
      { error: "Stripe ist nicht konfiguriert (STRIPE_SECRET_KEY fehlt)." },
      { status: 503 }
    );
  }

  let items: CartItem[];
  try {
    const body = await req.json();
    items = Array.isArray(body?.items) ? body.items : [];
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const lineItems = items
    .map((it) => {
      const product = getProduct(it.id);
      const qty = Math.max(1, Math.min(10, Math.floor(Number(it.qty) || 0)));
      if (!product) return null;
      return {
        quantity: qty,
        price_data: {
          currency: "eur",
          unit_amount: product.priceCents,
          product_data: {
            name: product.title,
            description: product.sub,
            metadata: { productId: product.id },
          },
        },
      };
    })
    .filter(Boolean) as any[];

  if (lineItems.length === 0) {
    return NextResponse.json({ error: "Warenkorb ist leer." }, { status: 400 });
  }

  const base = process.env.NEXT_PUBLIC_BASE_URL || `${req.nextUrl.origin}`;

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      // productId + Menge in Metadaten, damit die Lieferung im Webhook weiss,
      // welche Keys auszuliefern sind.
      metadata: {
        cart: JSON.stringify(
          items.map((it) => ({
            productId: it.id,
            quantity: Math.max(1, Math.floor(Number(it.qty) || 1)),
          }))
        ),
      },
      customer_creation: "always",
      success_url: `${base}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/?canceled=1`,
    });

    return NextResponse.json({ url: session.url });
  } catch (err: any) {
    console.error("[checkout] Fehler:", err?.message || err);
    return NextResponse.json(
      { error: "Checkout konnte nicht erstellt werden." },
      { status: 500 }
    );
  }
}
