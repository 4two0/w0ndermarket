// Laufzeiten (Durations) – Single Source of Truth für Shop, Checkout, Lieferung und Admin.
// Bewusst ohne "server-only": wird auch in Client Components (Shop, Admin-Formular) genutzt.
// Jede Laufzeit eines Produkts ist eine ProductVariant mit eigenem Preis und eigenem Key-Pool.

/** Alle Laufzeiten in Anzeige-Reihenfolge (kürzeste zuerst). */
export const DURATIONS = ["3D", "1W", "1M", "LIFETIME"] as const;

export type DurationCode = (typeof DURATIONS)[number];

/** Deutsche Anzeigenamen der Laufzeiten. */
export const DURATION_LABELS: Record<DurationCode, string> = {
  "3D": "3 Tage",
  "1W": "1 Woche",
  "1M": "1 Monat",
  LIFETIME: "Lifetime",
};

/** Kategorie, deren Produkte standardmäßig alle Laufzeiten bekommen. */
export const MOD_MENU_CATEGORY = "Mod-Menüs";

export function isDurationCode(value: unknown): value is DurationCode {
  return typeof value === "string" && (DURATIONS as readonly string[]).includes(value);
}

/** Anzeigename einer Laufzeit; unbekannte Codes werden unverändert angezeigt. */
export function durationLabel(code: string | null | undefined): string {
  if (!code) return "";
  return isDurationCode(code) ? DURATION_LABELS[code] : code;
}

/** Sortierschlüssel einer Laufzeit (unbekannte Codes ans Ende). */
export function durationRank(code: string): number {
  const i = (DURATIONS as readonly string[]).indexOf(code);
  return i === -1 ? DURATIONS.length : i;
}

/** Vergleichsfunktion für Array.sort nach Laufzeit. */
export function compareDurations(a: string, b: string): number {
  return durationRank(a) - durationRank(b);
}

/** Gibt eine nach Laufzeit sortierte Kopie zurück. */
export function sortByDuration<T extends { duration: string }>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => compareDurations(a.duration, b.duration));
}

/** Standard-Laufzeiten für neue Produkte: Mod-Menüs alle vier, alles andere nur Lifetime. */
export function defaultDurationsFor(category: string): DurationCode[] {
  return category.trim() === MOD_MENU_CATEGORY ? [...DURATIONS] : ["LIFETIME"];
}
