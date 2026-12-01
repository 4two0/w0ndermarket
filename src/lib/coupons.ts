import "server-only";
import type { Coupon } from "@prisma/client";
import { db } from "./db";

// Gutscheine serverseitig prüfen und auf einen Warenkorb-Zwischensumme anwenden.
// Der Rabatt wird IMMER hier aus der DB berechnet – niemals aus Client-Daten.
// Reihenfolge der Rabatte im Checkout: Gutschein → Stufe → Guthaben (siehe pricing.ts).

/** Gründe, warum ein Gutschein nicht gilt (für übersetzte Meldungen im Checkout). */
export type CouponError =
  | "notFound"
  | "inactive"
  | "expired"
  | "exhausted"
  | "minOrder";

export interface CouponValidation {
  ok: boolean;
  /** Normalisierter Code (Großbuchstaben), nur bei ok. */
  code: string | null;
  discountCents: number;
  error: CouponError | null;
  /** Mindestbestellwert in Cent (für die "minOrder"-Meldung). */
  minOrderCents: number;
}

/** Reiner Rechenschritt: Rabatt eines Gutscheins auf eine Zwischensumme (nie größer als die Summe). */
export function computeCouponDiscount(
  coupon: Pick<Coupon, "percentOff" | "amountOffCents">,
  subtotalCents: number
): number {
  let discount = 0;
  if (coupon.percentOff && coupon.percentOff > 0) {
    discount += Math.round((subtotalCents * coupon.percentOff) / 100);
  }
  if (coupon.amountOffCents && coupon.amountOffCents > 0) {
    discount += coupon.amountOffCents;
  }
  return Math.max(0, Math.min(discount, subtotalCents));
}

/**
 * Prüft einen Gutscheincode gegen eine Zwischensumme und liefert den anwendbaren Rabatt.
 * Prüft: existiert, aktiv, nicht abgelaufen, Nutzungslimit nicht erreicht, Mindestbestellwert.
 */
export async function validateCoupon(rawCode: string, subtotalCents: number): Promise<CouponValidation> {
  const fail = (error: CouponError, minOrderCents = 0): CouponValidation => ({
    ok: false,
    code: null,
    discountCents: 0,
    error,
    minOrderCents,
  });

  const code = (rawCode ?? "").trim().toUpperCase();
  if (!code) return fail("notFound");

  const coupon = await db.coupon.findUnique({ where: { code } });
  if (!coupon) return fail("notFound");
  if (!coupon.active) return fail("inactive");
  if (coupon.validUntil && coupon.validUntil.getTime() < Date.now()) return fail("expired");
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) return fail("exhausted");
  if (subtotalCents < coupon.minOrderCents) return fail("minOrder", coupon.minOrderCents);

  return {
    ok: true,
    code: coupon.code,
    discountCents: computeCouponDiscount(coupon, subtotalCents),
    error: null,
    minOrderCents: coupon.minOrderCents,
  };
}

/**
 * Zählt die Einlösung eines Gutscheins hoch (nach bezahlter Bestellung).
 * Idempotenz liegt beim Aufrufer (Webhook löst die Nebeneffekte nur einmal pro Bestellung aus).
 */
export async function incrementCouponUse(code: string): Promise<void> {
  const normalized = (code ?? "").trim().toUpperCase();
  if (!normalized) return;
  await db.coupon.updateMany({
    where: { code: normalized },
    data: { usedCount: { increment: 1 } },
  });
}
