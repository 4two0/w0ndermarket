"use client";

import { useEffect } from "react";
import { CART_STORAGE_KEY, LEGACY_CART_STORAGE_KEY } from "@/lib/cart-storage";

// Leert den Warenkorb im Browser nach erfolgreichem Kauf.
export default function ClearCart() {
  useEffect(() => {
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
      localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
    } catch {}
  }, []);
  return null;
}
