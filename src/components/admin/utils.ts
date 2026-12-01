// Kleine Helfer für die Admin-Seiten (serverseitig nutzbar, ohne Client-Code).

import { DURATIONS, type DurationCode } from "@/lib/durations";
import type { VariantFormValue } from "./ProductForm";

const berlinDayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Kalendertag in Europe/Berlin als "YYYY-MM-DD". */
export function berlinDayKey(d: Date): string {
  return berlinDayFmt.format(d);
}

/** Die letzten n Berliner Kalendertage (ältester zuerst), inkl. heute. */
export function lastBerlinDays(n: number, now = new Date()): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  // In 12-h-Schritten rückwärts gehen, damit Sommerzeit-Wechsel keinen Tag überspringen.
  for (let i = 0; keys.length < n && i < n * 3; i++) {
    const k = berlinDayKey(new Date(now.getTime() - i * 12 * 3600 * 1000));
    if (!seen.has(k)) {
      seen.add(k);
      keys.push(k);
    }
  }
  return keys.reverse();
}

export function firstParam(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? "";
  return v ?? "";
}

export function pageParam(v: string | string[] | undefined): number {
  const n = parseInt(firstParam(v), 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Cent → Eingabewert für das Preisfeld, z. B. 1299 → "12,99". */
export function centsToInput(cents: number): string {
  const euros = Math.floor(cents / 100);
  const rest = String(cents % 100).padStart(2, "0");
  return `${euros},${rest}`;
}

export function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 10)}…` : id;
}

export function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** Varianten-Zeilen für das Produktformular – immer alle vier Laufzeiten in fester Reihenfolge. */
export function variantFormValues(
  rows: {
    id: string;
    duration: string;
    priceCents: number;
    active: boolean;
    mirageTier?: string | null;
    _count: { keys: number; orderItems: number };
  }[],
  availableByVariant: Record<string, number> = {},
  defaultOffered: readonly DurationCode[] = ["LIFETIME"]
): VariantFormValue[] {
  return DURATIONS.map((duration) => {
    const row = rows.find((r) => r.duration === duration);
    if (!row) {
      return {
        duration,
        offered: rows.length === 0 && defaultOffered.includes(duration),
        price: "",
        active: true,
        availableKeys: 0,
        totalKeys: 0,
        sold: 0,
        mirageTier: "",
      };
    }
    return {
      duration,
      offered: true,
      price: centsToInput(row.priceCents),
      active: row.active,
      availableKeys: availableByVariant[row.id] ?? 0,
      totalKeys: row._count.keys,
      sold: row._count.orderItems,
      mirageTier: row.mirageTier ?? "",
    };
  });
}

/** Preisspanne aktiver Varianten, z. B. "4,49 € – 29,90 €"; ohne aktive Variante "–". */
export function priceRange(variants: { priceCents: number; active: boolean }[], fmt: (c: number) => string): string {
  const prices = variants.filter((v) => v.active).map((v) => v.priceCents);
  if (prices.length === 0) return "–";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? fmt(min) : `${fmt(min)} – ${fmt(max)}`;
}
