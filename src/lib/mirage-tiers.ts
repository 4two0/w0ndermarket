// [MIRAGE] Client-sichere Konstanten der Mirage-Tiers.
// Bewusst OHNE "server-only": wird sowohl serverseitig (mirage.ts, admin-actions.ts) als auch
// im Admin-Produktformular (Client Component) genutzt. Einzige Quelle der Wahrheit für die Tiers.

/** Gültige Mirage-Tiers laut Reseller-Dokumentation (kürzeste Laufzeit zuerst). */
export const MIRAGE_TIERS = ["day", "days3", "week", "month", "lifetime"] as const;

export type MirageTier = (typeof MIRAGE_TIERS)[number];

export function isMirageTier(value: unknown): value is MirageTier {
  return typeof value === "string" && (MIRAGE_TIERS as readonly string[]).includes(value);
}
