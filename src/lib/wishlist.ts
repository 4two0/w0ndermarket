import "server-only";
import { db } from "./db";
import { getActiveProducts, type Product } from "./products";

// Merkliste (Wishlist): vorgemerkte Produkte eines Nutzers.

/** Produkt-IDs auf der Merkliste des Nutzers (für Herz-Status auf Karten/Produktseite). */
export async function wishlistProductIds(userId: string): Promise<Set<string>> {
  const rows = await db.wishlistItem.findMany({ where: { userId }, select: { productId: true } });
  return new Set(rows.map((r) => r.productId));
}

export async function isWishlisted(userId: string, productId: string): Promise<boolean> {
  const row = await db.wishlistItem.findUnique({
    where: { userId_productId: { userId, productId } },
    select: { id: true },
  });
  return !!row;
}

/** Produkt vormerken/entfernen. Gibt zurück, ob es danach auf der Liste ist. */
export async function toggleWishlist(userId: string, productId: string): Promise<boolean> {
  const existing = await db.wishlistItem.findUnique({
    where: { userId_productId: { userId, productId } },
    select: { id: true },
  });
  if (existing) {
    await db.wishlistItem.delete({ where: { id: existing.id } });
    return false;
  }
  // Nur echte, existierende Produkte vormerken.
  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) return false;
  await db.wishlistItem.create({ data: { userId, productId } });
  return true;
}

/** Vorgemerkte, noch aktive Produkte des Nutzers (neueste zuerst). */
export async function listWishlist(userId: string): Promise<Product[]> {
  const rows = await db.wishlistItem.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { productId: true },
  });
  if (rows.length === 0) return [];
  const order = new Map(rows.map((r, i) => [r.productId, i]));
  const active = await getActiveProducts();
  return active
    .filter((p) => order.has(p.id))
    .sort((a, b) => (order.get(a.id)! - order.get(b.id)!));
}
