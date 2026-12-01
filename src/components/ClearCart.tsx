"use client";

import { useEffect } from "react";

// Leert den Warenkorb im Browser nach erfolgreichem Kauf.
export default function ClearCart() {
  useEffect(() => {
    try {
      localStorage.removeItem("wm-cart");
    } catch {}
  }, []);
  return null;
}
