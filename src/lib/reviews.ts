import "server-only";
import type { User } from "@prisma/client";
import { db } from "./db";

// Bewertungen – dürfen nur von echten Käufern angelegt werden: genau eine Bewertung
// pro gekaufter Einheit (OrderItem), und nur zu einer bezahlten Bestellung des Users.
// Neue Bewertungen sind immer approved=false und werden im Admin freigegeben.

const MAX_TEXT = 2000;

/** Fehlercodes für createReview – werden in der Server Action in Texte übersetzt. */
export type ReviewErrorCode =
  | "rating"
  | "notFound"
  | "notOwner"
  | "notPaid"
  | "exists";

export class ReviewError extends Error {
  code: ReviewErrorCode;
  constructor(code: ReviewErrorCode) {
    super(code);
    this.name = "ReviewError";
    this.code = code;
  }
}

/**
 * Bewertung anlegen. Prüft Besitz, bezahlten Status und Einmaligkeit.
 * Wirft ReviewError mit passendem Code, sonst gibt es die Bewertung zurück.
 */
export async function createReview(user: Pick<User, "id">, orderItemId: string, rating: number, text: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ReviewError("rating");
  }

  const item = await db.orderItem.findUnique({
    where: { id: orderItemId },
    select: {
      productId: true,
      order: { select: { userId: true, status: true } },
      review: { select: { id: true } },
    },
  });

  if (!item) throw new ReviewError("notFound");
  if (item.order.userId !== user.id) throw new ReviewError("notOwner");
  if (item.order.status !== "PAID") throw new ReviewError("notPaid");
  if (item.review) throw new ReviewError("exists");

  return db.review.create({
    data: {
      productId: item.productId,
      userId: user.id,
      orderItemId,
      rating,
      text: text.trim().slice(0, MAX_TEXT),
      approved: false,
    },
  });
}

/**
 * Bewertbare Einheiten des Users: alle Positionen aus bezahlten Bestellungen,
 * jeweils mit der vorhandenen Bewertung (falls schon abgegeben).
 */
export async function listReviewableItems(userId: string) {
  return db.orderItem.findMany({
    where: { order: { userId, status: "PAID" } },
    orderBy: { order: { createdAt: "desc" } },
    select: {
      id: true,
      title: true,
      duration: true,
      productId: true,
      order: { select: { id: true, createdAt: true } },
      review: { select: { id: true, rating: true, text: true, approved: true, createdAt: true } },
    },
  });
}

/** Freigegebene Bewertungen zu einem Produkt (vom Storefront genutzt). */
export async function listApprovedForProduct(productId: string) {
  return db.review.findMany({
    where: { productId, approved: true },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      rating: true,
      text: true,
      createdAt: true,
      user: { select: { name: true } },
    },
  });
}
