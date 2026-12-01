// Berechtigungen für STAFF-Konten. ADMIN hat immer alle Rechte.
// Gespeichert als JSON-Array von Permission-Strings auf User.permissions.

export const PERMISSIONS = [
  "products", // Produkte & Varianten verwalten
  "keys", // Lizenz-Keys / Lieferpool verwalten
  "orders", // Bestellungen einsehen
  "users", // Nutzer verwalten (sperren, Guthaben, Rollen)
  "coupons", // Gutscheine
  "reviews", // Bewertungen moderieren
  "tickets", // Support-Tickets beantworten
  "pages", // Rechtstexte & FAQ bearbeiten
  "settings", // Shop-Einstellungen (Banner, Discord, Stufen)
  "stats", // Statistiken einsehen
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function parsePermissions(raw: string | null | undefined): Permission[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((p): p is Permission => (PERMISSIONS as readonly string[]).includes(p));
  } catch {
    return [];
  }
}

export function serializePermissions(perms: Permission[]): string {
  const unique = Array.from(new Set(perms.filter((p) => (PERMISSIONS as readonly string[]).includes(p))));
  return JSON.stringify(unique);
}

/** ADMIN darf alles; STAFF nur, wenn die Permission im Array steht; USER nie. */
export function roleHasPermission(
  role: string,
  permissionsRaw: string | null | undefined,
  perm: Permission,
): boolean {
  if (role === "ADMIN") return true;
  if (role !== "STAFF") return false;
  return parsePermissions(permissionsRaw).includes(perm);
}
