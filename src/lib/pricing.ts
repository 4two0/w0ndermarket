import "server-only";
import { db } from "./db";
import { getTiers, tierForSpent } from "./settings";
import { validateCoupon, type CouponError } from "./coupons";
import { getBalance } from "./balance";

// Einzige Quelle der Wahrheit für die Bestellsummen (Checkout ruft ausschließlich dies auf).
// Alle Beträge in Cent, immer serverseitig aus der DB berechnet – nie aus Client-Daten.
//
// Reihenfolge der Rabatte (DOKUMENTIERT):
//   1. Zwischensumme  = Σ (Variantenpreis × Menge)
//   2. Gutschein      = Rabatt auf die Zwischensumme
//   3. Stufenrabatt   = percentOff der Customer-Stufe, angewandt auf (Zwischensumme − Gutschein)
//   4. Guthaben       = restliches Guthaben deckt den verbleibenden Betrag (zuletzt)
//   => Zu zahlen (Karte) = Zwischensumme − Gutschein − Stufe − Guthaben
//
// Lebenszeit-Umsatz für die Stufe = Summe der totalCents aller BEZAHLTEN Bestellungen des Users.

export interface PricingLine {
  variantId: string;
  unitCents: number;
  quantity: number;
}

export interface PricingInput {
  lineItems: PricingLine[];
  userId?: string | null;
  couponCode?: string | null;
  useBalance?: boolean;
}

export interface PricingResult {
  subtotalCents: number;
  couponCode: string | null;
  couponDiscountCents: number;
  /** Übersetzungsschlüssel-Suffix, falls der Gutschein nicht gilt; sonst null. */
  couponError: CouponError | null;
  couponMinOrderCents: number;
  tierName: string | null;
  tierPercentOff: number;
  tierDiscountCents: number;
  balanceAvailableCents: number;
  balanceUsedCents: number;
  /** Per Karte zu zahlender Betrag (0, wenn Guthaben alles deckt). */
  totalCents: number;
}

/** Lebenszeit-Umsatz = Summe der totalCents aller bezahlten Bestellungen des Users. */
export async function getLifetimeSpend(userId: string): Promise<number> {
  const agg = await db.order.aggregate({
    where: { userId, status: "PAID" },
    _sum: { totalCents: true },
  });
  return agg._sum.totalCents ?? 0;
}

/**
 * Berechnet die komplette Preisaufstellung einer Bestellung.
 * Gutschein und Guthaben werden hier gegen die DB geprüft; der Aufrufer (Checkout) übergibt
 * nur bereits aus der DB aufgelöste Zeilen (variantId, unitCents, quantity).
 */
export async function computePricing(input: PricingInput): Promise<PricingResult> {
  const subtotalCents = input.lineItems.reduce(
    (sum, li) => sum + Math.max(0, li.unitCents) * Math.max(0, li.quantity),
    0
  );

  // 1) Gutschein auf die Zwischensumme
  let couponCode: string | null = null;
  let couponDiscountCents = 0;
  let couponError: CouponError | null = null;
  let couponMinOrderCents = 0;
  if (input.couponCode && input.couponCode.trim()) {
    const res = await validateCoupon(input.couponCode, subtotalCents);
    if (res.ok) {
      couponCode = res.code;
      couponDiscountCents = res.discountCents;
    } else {
      couponError = res.error;
      couponMinOrderCents = res.minOrderCents;
    }
  }

  const afterCoupon = subtotalCents - couponDiscountCents;

  // 2) Stufenrabatt auf den um den Gutschein reduzierten Betrag (nur für eingeloggte User)
  let tierName: string | null = null;
  let tierPercentOff = 0;
  let tierDiscountCents = 0;
  if (input.userId) {
    const [tiers, spent] = await Promise.all([getTiers(), getLifetimeSpend(input.userId)]);
    const tier = tierForSpent(tiers, spent);
    if (tier && tier.percentOff > 0) {
      tierName = tier.name;
      tierPercentOff = tier.percentOff;
      tierDiscountCents = Math.min(afterCoupon, Math.round((afterCoupon * tier.percentOff) / 100));
    } else if (tier) {
      tierName = tier.name;
    }
  }

  const afterDiscounts = afterCoupon - tierDiscountCents;

  // 3) Guthaben zuletzt (nur eingeloggt und wenn gewünscht)
  let balanceAvailableCents = 0;
  let balanceUsedCents = 0;
  if (input.userId) {
    balanceAvailableCents = await getBalance(input.userId);
    if (input.useBalance && balanceAvailableCents > 0) {
      balanceUsedCents = Math.min(balanceAvailableCents, afterDiscounts);
    }
  }

  const totalCents = Math.max(0, afterDiscounts - balanceUsedCents);

  return {
    subtotalCents,
    couponCode,
    couponDiscountCents,
    couponError,
    couponMinOrderCents,
    tierName,
    tierPercentOff,
    tierDiscountCents,
    balanceAvailableCents,
    balanceUsedCents,
    totalCents,
  };
}
