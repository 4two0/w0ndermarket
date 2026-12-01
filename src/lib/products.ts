import "server-only";
import { db } from "./db";
import { parseFeatures } from "./format";
import { sortByDuration } from "./durations";

// Produktkatalog aus der Datenbank = Single Source of Truth für Preise.
// Preise stehen an den Varianten (Laufzeiten); jede Variante hat einen eigenen Key-Pool.
// Der Server berechnet Beträge IMMER aus der DB, nie aus Client-Daten.
// Preise in Cent (EUR), um Rundungsfehler zu vermeiden.

export { formatEUR } from "./format";

export type Category = string;

// [MIRAGE] Für Mirage-gebundene Varianten gibt es keinen lokalen Key-Pool: Keys werden nach der
// Zahlung dynamisch ausgestellt. Im Shop/Checkout gelten sie als "auf Lager" (Sentinel-Bestand).
export const MIRAGE_STOCK = 9999;

/** true, wenn für diese Variante Keys dynamisch über Mirage ausgestellt werden. */
function isMirageBound(mirageProductRef: string | null, mirageTier: string | null): boolean {
  return !!mirageProductRef && !!mirageTier;
}

/** Serialisierbare Laufzeit-Variante für Client Components (Shop). */
export interface ProductVariantView {
  id: string;
  /** Laufzeit-Code; Anzeigename im Client über useDurationLabel(). */
  duration: string;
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
  /** Produktbild (z. B. /api/files/<datei>) oder null → Karte zeigt Farbverlauf + Kürzel. */
  imageUrl: string | null;
  /** Nur aktive Varianten, nach Laufzeit sortiert. */
  variants: ProductVariantView[];
  /** Niedrigster Preis aller aktiven Varianten ("ab"-Preis). */
  fromPriceCents: number;
  /** Anlagezeitpunkt (ms seit Epoch) – für Sortierung "Neueste zuerst" im Shop. */
  createdAtMs: number;
}

/** Eine freigegebene Bewertung in serialisierbarer Form (Produktseite). */
export interface ReviewView {
  id: string;
  rating: number;
  text: string;
  createdAtMs: number;
  /** Anzeigename des Käufers (Vorname/Name), sonst null → Client zeigt Platzhalter. */
  author: string | null;
}

/** Vollständiges Produkt für die Produktseite (inkl. Beschreibung, Bild, Bewertungen). */
export interface ProductDetail extends Product {
  description: string | null;
  imageUrl: string | null;
  reviews: ReviewView[];
  /** Durchschnittsbewertung (1 Nachkommastelle) oder null, wenn keine Bewertungen. */
  ratingAverage: number | null;
  /** Galerie: Bilder, hochgeladene Videos und eingebettete Videos (in Anzeige-Reihenfolge). */
  media: { id: string; kind: string; url: string }[];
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
      priceCents: v.priceCents,
      stock: isMirageBound(p.mirageProductRef, v.mirageTier) ? MIRAGE_STOCK : stock[v.id] ?? 0,
    }));
    products.push({
      id: p.id,
      cat: p.category,
      title: p.title,
      sub: p.subtitle,
      color: p.color,
      badge: p.badge,
      features: parseFeatures(p.features),
      imageUrl: p.imageUrl,
      variants,
      fromPriceCents: Math.min(...variants.map((v) => v.priceCents)),
      createdAtMs: p.createdAt.getTime(),
    });
  }
  return products;
}

/**
 * Ein einzelnes aktives Produkt mit aktiven Varianten, Bestand, Beschreibung, Bild und
 * freigegebenen Bewertungen. Gibt null zurück, wenn das Produkt fehlt, inaktiv ist oder
 * keine aktive Variante hat.
 */
export async function getProductById(id: string): Promise<ProductDetail | null> {
  const p = await db.product.findFirst({
    where: { id, active: true },
    include: {
      variants: { where: { active: true } },
      reviews: {
        where: { approved: true },
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true } } },
      },
      media: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!p || p.variants.length === 0) return null;

  const stock = await getAvailableKeyCountsByVariant(p.variants.map((v) => v.id));
  const variants = sortByDuration(p.variants).map((v) => ({
    id: v.id,
    duration: v.duration,
    priceCents: v.priceCents,
    stock: isMirageBound(p.mirageProductRef, v.mirageTier) ? MIRAGE_STOCK : stock[v.id] ?? 0,
  }));

  const reviews: ReviewView[] = p.reviews.map((r) => ({
    id: r.id,
    rating: r.rating,
    text: r.text,
    createdAtMs: r.createdAt.getTime(),
    author: r.user?.name?.trim() || null,
  }));
  const ratingAverage =
    reviews.length > 0 ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10 : null;

  return {
    id: p.id,
    cat: p.category,
    title: p.title,
    sub: p.subtitle,
    color: p.color,
    badge: p.badge,
    features: parseFeatures(p.features),
    variants,
    fromPriceCents: Math.min(...variants.map((v) => v.priceCents)),
    createdAtMs: p.createdAt.getTime(),
    description: p.description,
    imageUrl: p.imageUrl,
    reviews,
    ratingAverage,
    media: p.media.map((m) => ({ id: m.id, kind: m.kind, url: m.url })),
  };
}

/**
 * IDs der meistverkauften Produkte (nach bezahlten Bestellpositionen), absteigend.
 * Für Bestseller-Badges und Sortierung „Beliebt".
 */
export async function getBestsellerIds(limit = 3): Promise<string[]> {
  const items = await db.orderItem.findMany({
    where: { order: { status: "PAID" } },
    select: { productId: true },
  });
  const counts = new Map<string, number>();
  for (const it of items) counts.set(it.productId, (counts.get(it.productId) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}

/** Verwandte aktive Produkte derselben Kategorie (ohne das Produkt selbst). */
export async function getRelatedProducts(productId: string, category: string, limit = 3): Promise<Product[]> {
  const all = await getActiveProducts();
  return all.filter((p) => p.id !== productId && p.cat === category).slice(0, limit);
}

/** Ein kürzlich verkauftes Produkt (Titel + Zeitpunkt) für „Zuletzt verkauft"-Hinweise. */
export interface RecentSale {
  title: string;
  createdAtMs: number;
}

/** Letzte bezahlte Verkäufe (für Social Proof). Ohne Käuferdaten. */
export async function getRecentSales(limit = 8): Promise<RecentSale[]> {
  const items = await db.orderItem.findMany({
    where: { order: { status: "PAID" } },
    orderBy: { order: { createdAt: "desc" } },
    take: limit,
    select: { title: true, order: { select: { createdAt: true } } },
  });
  return items.map((it) => ({ title: it.title, createdAtMs: it.order.createdAt.getTime() }));
}

/** Gesamtzahl bezahlter Verkäufe (verkaufte Einheiten) – für einen Verkaufszähler. */
export async function getTotalSalesCount(): Promise<number> {
  return db.orderItem.count({ where: { order: { status: "PAID" } } });
}
