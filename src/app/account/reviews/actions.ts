"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { createReview, ReviewError, type ReviewErrorCode } from "@/lib/reviews";

// Server Action zum Abgeben einer Produktbewertung aus dem Kundenkonto.

export type ReviewFormState = { ok?: boolean; error?: string; message?: string };

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

export async function submitReview(_state: ReviewFormState, formData: FormData): Promise<ReviewFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Freviews");

  const t = await getT("account");
  const orderItemId = str(formData, "orderItemId").trim();
  const rating = parseInt(str(formData, "rating"), 10);
  const text = str(formData, "text");

  // Fehlercode der Bewertung → übersetzter Text.
  const errorText: Record<ReviewErrorCode, string> = {
    rating: t("reviews.errors.rating"),
    notFound: t("reviews.errors.notFound"),
    notOwner: t("reviews.errors.notOwner"),
    notPaid: t("reviews.errors.notPaid"),
    exists: t("reviews.errors.exists"),
  };

  try {
    await createReview(user, orderItemId, rating, text);
  } catch (err) {
    if (err instanceof ReviewError) return { error: errorText[err.code] };
    throw err;
  }

  revalidatePath("/account/reviews");
  return { ok: true, message: t("reviews.saved") };
}
