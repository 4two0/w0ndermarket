import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";

// [SECURITY] Einmal-Tokens für E-Mail-Bestätigung und Passwort-Reset.
// Der rohe Token steht NUR in der Mail/URL; in der DB liegt ausschließlich sein SHA-256-Hash.
// So ist ein DB-Leak wertlos: aus dem Hash lässt sich kein gültiger Link rekonstruieren.

export type AuthTokenType = "VERIFY_EMAIL" | "RESET_PASSWORD";

// Gültigkeitsdauern.
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 Stunden
const RESET_TTL_MS = 60 * 60 * 1000; // 1 Stunde

function ttlFor(type: AuthTokenType): number {
  return type === "RESET_PASSWORD" ? RESET_TTL_MS : VERIFY_TTL_MS;
}

/** [SECURITY] SHA-256-Hex des rohen Tokens – nur das wird gespeichert/verglichen. */
function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/**
 * Erstellt einen neuen Einmal-Token für den User und gibt den ROHEN Token zurück
 * (für die URL). Zuvor werden offene (unbenutzte) Tokens desselben Typs entwertet,
 * damit immer nur der neueste Link gilt.
 */
export async function createAuthToken(userId: string, type: AuthTokenType): Promise<string> {
  // [SECURITY] 32 Byte Zufall → 64 Hex-Zeichen, praktisch nicht erratbar.
  const raw = randomBytes(32).toString("hex");
  const tokenHash = hashToken(raw);
  const expiresAt = new Date(Date.now() + ttlFor(type));

  // Ältere offene Tokens desselben Typs als benutzt markieren (Single-Use-Garantie).
  await db.authToken.updateMany({
    where: { userId, type, usedAt: null },
    data: { usedAt: new Date() },
  });

  await db.authToken.create({
    data: { userId, type, tokenHash, expiresAt },
  });

  return raw;
}

export interface VerifiedToken {
  id: string;
  userId: string;
}

/**
 * Prüft einen rohen Token: muss existieren, vom richtigen Typ, nicht benutzt und nicht
 * abgelaufen sein. Verbraucht ihn NICHT – das übernimmt consumeAuthToken nach der Aktion.
 */
export async function verifyAuthToken(raw: string, type: AuthTokenType): Promise<VerifiedToken | null> {
  if (!raw) return null;
  const tokenHash = hashToken(raw);
  const row = await db.authToken.findUnique({ where: { tokenHash } });
  if (!row || row.type !== type || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
    return null;
  }
  return { id: row.id, userId: row.userId };
}

/**
 * [SECURITY] Markiert den Token atomar als benutzt und gibt die userId zurück.
 * Durch die Bedingung usedAt=null kann derselbe Token nicht zweimal eingelöst werden
 * (Schutz gegen doppelte/parallele Nutzung). Gibt null zurück, wenn schon verbraucht.
 */
export async function consumeAuthToken(raw: string, type: AuthTokenType): Promise<string | null> {
  if (!raw) return null;
  const tokenHash = hashToken(raw);
  const result = await db.authToken.updateMany({
    where: { tokenHash, type, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (result.count !== 1) return null;
  const row = await db.authToken.findUnique({ where: { tokenHash } });
  return row?.userId ?? null;
}
