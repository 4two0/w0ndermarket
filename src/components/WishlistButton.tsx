"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { toggleWishlistAction } from "@/app/account/wishlist/actions";

// Herz-Button zum Vormerken. Für nicht angemeldete Nutzer führt der Klick zum Login.

export default function WishlistButton({
  productId,
  initialInList,
  loggedIn,
  variant = "icon",
}: {
  productId: string;
  initialInList: boolean;
  loggedIn: boolean;
  variant?: "icon" | "full";
}) {
  const t = useT("shop");
  const router = useRouter();
  const [inList, setInList] = useState(initialInList);
  const [pending, startTransition] = useTransition();

  function onClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!loggedIn) {
      router.push(`/login?next=${encodeURIComponent("/product/" + productId)}`);
      return;
    }
    startTransition(async () => {
      try {
        const res = await toggleWishlistAction(productId);
        setInList(res.inList);
      } catch {
        /* ignore – Button bleibt im alten Zustand */
      }
    });
  }

  const label = inList ? t("wishlist.remove") : t("wishlist.add");
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-pressed={inList}
      aria-label={label}
      title={label}
      className={`wish-btn${inList ? " active" : ""}${variant === "full" ? " wish-btn-full" : ""}`}
    >
      <span aria-hidden="true">{inList ? "♥" : "♡"}</span>
      {variant === "full" && <span className="wish-btn-label">{label}</span>}
    </button>
  );
}
