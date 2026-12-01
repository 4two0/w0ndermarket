"use server";

import { requireUser } from "@/lib/auth";
import { toggleWishlist } from "@/lib/wishlist";
import { revalidatePath } from "next/cache";

// Merkliste umschalten (von Herz-Button auf Karten/Produktseite). Gibt den neuen Status zurück.
export async function toggleWishlistAction(productId: string): Promise<{ inList: boolean }> {
  const user = await requireUser("/account/wishlist");
  const inList = await toggleWishlist(user.id, String(productId));
  revalidatePath("/account/wishlist");
  return { inList };
}
