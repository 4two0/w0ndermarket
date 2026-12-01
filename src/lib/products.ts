import "server-only";
import { db } from "./db";
import { parseFeatures } from "./format";
import { durationLabel, sortByDuration } from "./durations";

// Produktkatalog aus der Datenbank = Single Source of Truth für Preise.
// Preise stehen an den Varianten (Laufzeiten); jede Variante hat einen eigenen Key-Pool.
// Der Server berechnet Beträge IMMER aus der DB, nie aus Client-Daten.
// Preise in Cent (EUR), um Rundungsfehler zu vermeiden.

export { formatEUR } from "./format";

export type Category = string;

/** Serialisierbare Laufzeit-Variante für Client Components (Shop). */
export interface ProductVariantView {
  id: string;
  duration: string;
  label: string;
  priceCents: number;
  /** Freie Keys im Pool dieser Variante. */
  stock: number;
}

/** Serialisierbare Produktform für Client Components (Shop). */
export interface Product {
  id: string;
  cat: Category;
  title: string;
  sub: string;
  color: string;
  badge: string | null;
  features: string[];
  /** Nur aktive Varianten, nach Laufzeit sortiert. */
  variants: ProductVariantView[];
  /** Niedrigster Preis aller aktiven Varianten ("ab"-Preis). */
  fromPriceCents: number;
}

/** Anzahl noch nicht vergebener Keys pro Varianten-ID (fehlende IDs = 0). */
export async function getAvailableKeyCountsByVariant(variantIds: string[]): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const id of variantIds) counts[id] = 0;
  if (variantIds.length === 0) return counts;
  const groups = await db.licenseKey.groupBy({
    by: ["variantId"],
    where: { orderItemId: null, variantId: { in: variantIds } },
    _count: { _all: true },
  });
  for (const g of groups) counts[g.variantId] = g._count._all;
  return counts;
}

/**
 * Aktive Produkte mit mindestens einer aktiven Variante, sortiert nach sortOrder, dann Titel.
 * Produkte ganz ohne aktive Variante haben keinen Preis und werden im Shop nicht gezeigt.
 */
export async function getActiveProducts(): Promise<Product[]> {
  const rows = await db.product.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    include: { variants: { where: { active: true } } },
  });
  const stock = await getAvailableKeyCountsByVariant(rows.flatMap((p) => p.variants.map((v) => v.id)));

  const products: Product[] = [];
  for (const p of rows) {
    if (p.variants.length === 0) continue;
    const variants = sortByDuration(p.variants).map((v) => ({
      id: v.id,
      duration: v.duration,
      label: durationLabel(v.duration),
      priceCents: v.priceCents,
      stock: stock[v.id] ?? 0,
    }));
    products.push({
      id: p.id,
      cat: p.category,
      title: p.title,
      sub: p.subtitle,
      color: p.color,
      badge: p.badge,
      features: parseFeatures(p.features),
      variants,
      fromPriceCents: Math.min(...variants.map((v) => v.priceCents)),
    });
  }
  return products;
}
