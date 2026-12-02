import "server-only";
import { db } from "./db";
import { getAvailableKeyCountsByVariant, MIRAGE_STOCK } from "./products";
import { durationLabelFor } from "./i18n";
import { formatEUR } from "./format";
import { encodeCartMetadata, MAX_UNITS_PER_LINE } from "./cart-metadata";
import { computePricing } from "./pricing";
import type { Locale } from "./i18n/config";
import type { Translator } from "./i18n/translate";
import type { Messages } from "./i18n/messages";

// Gemeinsame, serverseitige Warenkorb-Prüfung + Preisberechnung.
// Wird von den PayPal-Routen (create/capture) genutzt und spiegelt exakt die Logik
// aus /api/checkout (Stripe): Preise kommen IMMER aus der Datenbank, Gutschein/Stufe/
// Guthaben werden ausschließlich serverseitig angewandt. So ist die Summe, die PayPal
// berechnet, dieselbe autoritative Summe wie bei Stripe – der Browser wird nie vertraut.

export interface CartInputItem {
  productId: string;
  variantId: string;
  qty: number;
}

type ShopT = Translator<Messages["shop"]>;
type WalletT = Translator<Messages["wallet"]>;

export interface CheckoutPlan {
  cart: { productId: string; variantId: string; quantity: number }[];
  metadata: Record<string, string>;
  subtotalCents: number;
  totalCents: number;
  /** Produktname der ersten Position (für die PayPal-Beschreibung). */
  firstLineName: string;
  lineCount: number;
}

export interface CheckoutPlanError {
  error: string;
  status: number;
}

export function isPlanError(x: CheckoutPlan | CheckoutPlanError): x is CheckoutPlanError {
  return (x as CheckoutPlanError).error !== undefined;
}

/**
 * Validiert den Warenkorb, prüft Verfügbarkeit und berechnet die Summe.
 * Gibt entweder einen fertigen Plan (inkl. Lieferungs-Metadaten) oder einen Fehler zurück.
 */
export async function buildCheckoutPlan(args: {
  rawItems: unknown[];
  couponCodeInput: string;
  useBalance: boolean;
  userId: string | null;
  userEmail: string | null;
  locale: Locale;
  t: ShopT;
  tw: WalletT;
}): Promise<CheckoutPlan | CheckoutPlanError> {
  const { rawItems, couponCodeInput, useBalance, userId, locale, t, tw } = args;
  const durationLabel = (code: string) => durationLabelFor(locale, code);

  // Gleiche Varianten zusammenfassen, Mengen validieren.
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
      return { error: t("checkout.invalidCart"), status: 400 };
    }
    wanted.set(variantId, { productId, qty: (prev?.qty ?? 0) + qty });
  }
  if (wanted.size === 0) {
    return { error: t("checkout.emptyCart"), status: 400 };
  }

  const variantIds = Array.from(wanted.keys());
  const [variants, stock] = await Promise.all([
    db.productVariant.findMany({ where: { id: { in: variantIds } }, include: { product: true } }),
    getAvailableKeyCountsByVariant(variantIds),
  ]);
  const byId = new Map(variants.map((v) => [v.id, v]));

  const cart: { productId: string; variantId: string; quantity: number }[] = [];
  const pricingLines: { variantId: string; unitCents: number; quantity: number }[] = [];
  let firstLineName = "";

  for (const [variantId, { productId, qty }] of wanted) {
    const variant = byId.get(variantId);
    if (!variant || variant.productId !== productId || !variant.active || !variant.product.active) {
      const title = variant ? `${variant.product.title} · ${durationLabel(variant.duration)}` : null;
      return {
        error: title ? t("checkout.unavailableNamed", { name: title }) : t("checkout.unavailable"),
        status: 400,
      };
    }
    const name = `${variant.product.title} · ${durationLabel(variant.duration)}`;
    if (!firstLineName) firstLineName = name;
    if (qty > MAX_UNITS_PER_LINE) {
      return { error: t("checkout.maxPerOrder", { name, max: MAX_UNITS_PER_LINE }), status: 400 };
    }
    // [MIRAGE] Mirage-gebundene Varianten haben keinen Pool, gelten aber als verfügbar.
    const mirageBound = !!variant.product.mirageProductRef && !!variant.mirageTier;
    const available = mirageBound ? MIRAGE_STOCK : stock[variantId] ?? 0;
    if (available === 0) {
      return { error: t("checkout.soldOut", { name }), status: 409 };
    }
    if (qty > available) {
      return { error: t("checkout.notEnough", { name, count: available, qty }), status: 409 };
    }
    cart.push({ productId: variant.productId, variantId: variant.id, quantity: qty });
    pricingLines.push({ variantId: variant.id, unitCents: variant.priceCents, quantity: qty });
  }

  // Preisaufstellung: Gutschein → Stufe → Guthaben (einzige Quelle der Wahrheit).
  const pricing = await computePricing({
    lineItems: pricingLines,
    userId: userId ?? null,
    couponCode: couponCodeInput,
    useBalance: useBalance && !!userId,
  });

  if (couponCodeInput.trim() && pricing.couponError) {
    const msg = tw(`coupon.errors.${pricing.couponError}`, {
      min: formatEUR(pricing.couponMinOrderCents, locale),
    });
    return { error: msg, status: 400 };
  }

  const metadata: Record<string, string> = encodeCartMetadata(cart);
  if (userId) metadata.userId = userId;
  metadata.locale = locale;
  metadata.subtotalCents = String(pricing.subtotalCents);
  metadata.discountCents = String(pricing.couponDiscountCents);
  metadata.tierDiscountCents = String(pricing.tierDiscountCents);
  metadata.balanceUsedCents = String(pricing.balanceUsedCents);
  if (pricing.couponCode) metadata.couponCode = pricing.couponCode;

  return {
    cart,
    metadata,
    subtotalCents: pricing.subtotalCents,
    totalCents: pricing.totalCents,
    firstLineName,
    lineCount: cart.length,
  };
}
