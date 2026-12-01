"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ProductVariantView } from "@/lib/products";
import { useDurationLabel, useFormat, useT } from "@/lib/i18n/client";
import { CART_STORAGE_KEY } from "@/lib/cart-storage";

// Laufzeit-Auswahl + In-den-Warenkorb auf der Produktseite. Schreibt in denselben
// localStorage-Warenkorb (v2-Format) wie der Shop und leitet danach zum Warenkorb weiter,
// der im Shop über den Parameter ?cart=1 geöffnet wird.

const MAX_PER_LINE = 10;

interface ProductPurchaseProps {
  productId: string;
  variants: ProductVariantView[];
}

interface CartLine {
  productId: string;
  variantId: string;
  qty: number;
}

/** Fügt eine Einheit hinzu und begrenzt auf Bestand bzw. Maximalmenge. */
function addToStoredCart(productId: string, variant: ProductVariantView): void {
  const max = Math.min(MAX_PER_LINE, variant.stock);
  if (max < 1) return;
  let lines: CartLine[] = [];
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as { lines?: unknown }).lines)) {
      lines = ((parsed as { lines: unknown[] }).lines)
        .map((l) => {
          if (!l || typeof l !== "object") return null;
          const o = l as Record<string, unknown>;
          const qty = Math.floor(Number(o.qty) || 0);
          if (qty < 1) return null;
          return { productId: String(o.productId ?? ""), variantId: String(o.variantId ?? ""), qty };
        })
        .filter((l): l is CartLine => !!l);
    }
  } catch {
    lines = [];
  }

  const existing = lines.find((l) => l.variantId === variant.id);
  if (existing) existing.qty = Math.min(existing.qty + 1, max);
  else lines.push({ productId, variantId: variant.id, qty: 1 });

  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ v: 2, lines }));
  } catch {
    // Speicher nicht verfügbar – Weiterleitung passiert trotzdem.
  }
}

export default function ProductPurchase({ productId, variants }: ProductPurchaseProps) {
  const t = useT("shop");
  const fmt = useFormat();
  const durationLabel = useDurationLabel();
  const router = useRouter();

  const firstInStock = variants.find((v) => v.stock > 0) ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(firstInStock?.id ?? variants[0]?.id ?? null);
  const selected = variants.find((v) => v.id === selectedId) ?? null;
  const canAdd = !!selected && selected.stock > 0;

  function onAdd() {
    if (!selected || selected.stock < 1) return;
    addToStoredCart(productId, selected);
    router.push("/?cart=1#katalog");
  }

  return (
    <div className="buybox">
      <div className="dur-label" id="dur-label">
        {t("product.duration")}
      </div>
      <div className="dur-group" role="radiogroup" aria-labelledby="dur-label">
        {variants.map((v) => {
          const isSel = v.id === selectedId;
          const out = v.stock === 0;
          return (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={isSel}
              disabled={out}
              className="dur-opt"
              onClick={() => setSelectedId(v.id)}
            >
              <span className="dur-name">{durationLabel(v.duration)}</span>
              <span className="dur-price">{fmt.eur(v.priceCents)}</span>
              <span className={`dur-stock avail ${out ? "out" : v.stock <= 3 ? "low" : ""}`}>
                {out ? t("stock.soldOut") : v.stock <= 3 ? t("stock.low", { count: v.stock }) : t("stock.available")}
              </span>
            </button>
          );
        })}
      </div>

      <button className="btn-primary" type="button" disabled={!canAdd} onClick={onAdd}>
        {canAdd
          ? t("detail.addWithDuration", { duration: selected ? durationLabel(selected.duration) : "" })
          : t("stock.soldOut")}
      </button>
    </div>
  );
}
