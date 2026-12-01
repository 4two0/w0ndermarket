import "server-only";

// Warenkorb in den Metadaten der Stripe-Checkout-Session.
// Stripe erlaubt höchstens 500 Zeichen pro Metadaten-Wert. Der JSON-String wird daher
// bei Bedarf auf mehrere Schlüssel verteilt: cart, cart_2, cart_3, …

export interface CartMetaEntry {
  productId: string;
  /** null nur bei Sessions aus der Zeit vor den Laufzeiten (Altformat ohne variantId). */
  variantId: string | null;
  quantity: number;
}

const CHUNK = 490;
const MAX_CHUNKS = 40;
export const MAX_UNITS_PER_LINE = 10;

export function encodeCartMetadata(cart: { productId: string; variantId: string; quantity: number }[]): Record<string, string> {
  const json = JSON.stringify(cart.map((c) => ({ productId: c.productId, variantId: c.variantId, quantity: c.quantity })));
  const out: Record<string, string> = {};
  for (let i = 0, n = 0; i < json.length; i += CHUNK, n++) {
    if (n >= MAX_CHUNKS) throw new Error("Warenkorb ist zu groß für die Stripe-Metadaten.");
    out[n === 0 ? "cart" : `cart_${n + 1}`] = json.slice(i, i + CHUNK);
  }
  return out;
}

/** Liest den Warenkorb aus den Metadaten; gleiche Varianten werden zusammengefasst. */
export function decodeCartMetadata(metadata: Record<string, string> | null | undefined): CartMetaEntry[] {
  if (!metadata?.cart) return [];
  let raw = metadata.cart;
  for (let n = 2; n <= MAX_CHUNKS && metadata[`cart_${n}`] !== undefined; n++) raw += metadata[`cart_${n}`];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const merged = new Map<string, CartMetaEntry>();
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry as Record<string, unknown>;
      const productId = String(e.productId ?? "");
      const variantId = typeof e.variantId === "string" && e.variantId ? e.variantId : null;
      const quantity = Math.floor(Number(e.quantity) || 0);
      if (!productId || quantity < 1) continue;
      const key = variantId ?? `legacy:${productId}`;
      const prev = merged.get(key);
      merged.set(key, {
        productId,
        variantId,
        quantity: Math.min(MAX_UNITS_PER_LINE, (prev?.quantity ?? 0) + quantity),
      });
    }
    return Array.from(merged.values());
  } catch {
    return [];
  }
}
