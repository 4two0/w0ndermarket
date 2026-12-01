import "server-only";
import type { Product as DbProduct } from "@prisma/client";
import { db } from "./db";
import { parseFeatures } from "./format";

// Produktkatalog aus der Datenbank = Single Source of Truth für Preise.
// Der Server berechnet Beträge IMMER aus der DB, nie aus Client-Daten.
// Preise in Cent (EUR), um Rundungsfehler zu vermeiden.

export { formatEUR } from "./format";

export type Category = string;

/** Serialisierbare Produktform für Client Components (Shop). */
export interface Product {
  id: string;
  cat: Category;
  title: string;
  sub: string;
  priceCents: number;
  color: string;
  badge: string | null;
  features: string[];
}

export function toProduct(p: DbProduct): Product {
  return {
    id: p.id,
    cat: p.category,
    title: p.title,
    sub: p.subtitle,
    priceCents: p.priceCents,
    color: p.color,
    badge: p.badge,
    features: parseFeatures(p.features),
  };
}

/** Aktive Produkte, sortiert nach sortOrder, dann Titel. */
export async function getActiveProducts(): Promise<Product[]> {
  const rows = await db.product.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });
  return rows.map(toProduct);
}

/** Produkt per ID (auch inaktive – Aufrufer prüfen `active` bei Bedarf über getActiveProductById). */
export async function getProductById(id: string): Promise<Product | null> {
  const row = await db.product.findUnique({ where: { id } });
  return row ? toProduct(row) : null;
}

/** Nur aktive Produkte – für Checkout/Lieferlogik. */
export async function getActiveProductById(id: string): Promise<Product | null> {
  const row = await db.product.findUnique({ where: { id } });
  return row && row.active ? toProduct(row) : null;
}

/** Anzahl noch nicht vergebener Keys pro Produkt-ID (fehlende IDs = 0). */
export async function getAvailableKeyCounts(productIds?: string[]): Promise<Record<string, number>> {
  const groups = await db.licenseKey.groupBy({
    by: ["productId"],
    where: {
      orderItemId: null,
      ...(productIds ? { productId: { in: productIds } } : {}),
    },
    _count: { _all: true },
  });
  const counts: Record<string, number> = {};
  for (const id of productIds ?? []) counts[id] = 0;
  for (const g of groups) counts[g.productId] = g._count._all;
  return counts;
}
