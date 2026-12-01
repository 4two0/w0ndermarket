import "server-only";

// [MIRAGE] Reseller-API-Client für die Mirage-Lizenzschlüssel-Ausstellung.
//
// Der Reseller-Key ist ein SERVER-SECRET und steht ausschließlich in der Umgebung
// (MIRAGE_RESELLER_KEY). Er wird NIE im Code, im Repo, in Fehlermeldungen oder in Logs
// ausgegeben. Dieses Modul liest ihn nur aus process.env.
//
// Dokumentierte API (Reseller):
//   Base URL : https://mirageprivate.club/auth/api/v1 (per MIRAGE_API_BASE überschreibbar)
//   Auth     : Header "Authorization: Bearer rsk_…"
//   Antwort  : { "ok": true, … } bzw. { "ok": false, "error": { "code", "message" } }
//   Endpunkte:
//     GET  /auth/validate          – Key prüfen
//     GET  /products               – Katalog (product_ref + Tiers day/days3/week/month/lifetime)
//     POST /keys/issue             – Key ausstellen; Header "Idempotency-Key" ist PFLICHT
//                                    (Retries liefern denselben Key), Body { product_ref, tier, quantity }
//   Rate-Limit: 60 Requests/Minute pro Key.

// Tiers stehen in einem client-sicheren Modul (auch vom Admin-Formular genutzt) und werden
// hier für die öffentliche API dieses Moduls re-exportiert.
export { MIRAGE_TIERS, isMirageTier, type MirageTier } from "./mirage-tiers";

const DEFAULT_BASE = "https://mirageprivate.club/auth/api/v1";
const REQUEST_TIMEOUT_MS = 15_000;

/** Base-URL ohne abschließenden Slash. */
function baseUrl(): string {
  const raw = process.env.MIRAGE_API_BASE?.trim() || DEFAULT_BASE;
  return raw.replace(/\/+$/, "");
}

/** Reseller-Key aus der Server-Umgebung (nie geloggt, nie zurückgegeben). */
function resellerKey(): string | null {
  const key = process.env.MIRAGE_RESELLER_KEY?.trim();
  return key ? key : null;
}

/** true, wenn ein Reseller-Key als Server-Secret gesetzt ist. */
export function isMirageConfigured(): boolean {
  return resellerKey() !== null;
}

/** Fehler der Mirage-API – enthält NIEMALS den Key, nur Code/Message/Status. */
export class MirageError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "MirageError";
    this.code = code;
    this.status = status;
  }
}

type MirageResponse = { ok?: boolean; error?: { code?: string; message?: string } } & Record<string, unknown>;

interface RequestOptions {
  method: "GET" | "POST";
  path: string;
  body?: unknown;
  /** Für POST /keys/issue zwingend – stabiler Schlüssel, Retries liefern denselben Key. */
  idempotencyKey?: string;
}

/**
 * Führt einen authentifizierten Request gegen die Mirage-API aus und gibt die geparste
 * Antwort zurück. Wirft MirageError bei { ok: false } oder HTTP-/Netzwerkfehlern.
 * Der Authorization-Header (mit dem Key) wird niemals geloggt.
 */
async function request({ method, path, body, idempotencyKey }: RequestOptions): Promise<MirageResponse> {
  const key = resellerKey();
  if (!key) {
    throw new MirageError("MIRAGE_RESELLER_KEY ist nicht gesetzt.", "not_configured", 0);
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${key}`, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    // Netzwerk-/Timeout-Fehler – ohne Key, nur die Fehlerart.
    const message = err instanceof Error ? err.message : "Netzwerkfehler";
    throw new MirageError(`Mirage-Request fehlgeschlagen: ${message}`, "network", 0);
  } finally {
    clearTimeout(timeout);
  }

  let data: MirageResponse = {};
  try {
    data = (await res.json()) as MirageResponse;
  } catch {
    // Keine/ungültige JSON-Antwort.
    if (!res.ok) throw new MirageError(`HTTP ${res.status}`, "http_error", res.status);
    throw new MirageError("Ungültige Antwort der Mirage-API.", "invalid_response", res.status);
  }

  if (!res.ok || data.ok === false) {
    const code = data.error?.code || "error";
    const message = data.error?.message || `HTTP ${res.status}`;
    throw new MirageError(message, code, res.status);
  }

  return data;
}

/** GET /auth/validate – prüft, ob der konfigurierte Key gültig ist. */
export async function validateResellerKey(): Promise<MirageResponse> {
  return request({ method: "GET", path: "/auth/validate" });
}

/** GET /products – verfügbarer Katalog (für die Zuordnung im Admin). */
export async function fetchMirageProducts(): Promise<MirageResponse> {
  return request({ method: "GET", path: "/products" });
}

/** Zieht robust die ausgestellten Key-Strings aus der (nicht strikt dokumentierten) Antwort. */
function extractKeys(data: MirageResponse): string[] {
  const out: string[] = [];
  const push = (v: unknown) => {
    if (typeof v === "string" && v.trim()) out.push(v.trim());
  };
  // Mögliche Formen: { keys: ["…"] } | { keys: [{ key: "…" }] } | { key: "…" } | { license: "…" }
  const candidates: unknown[] = [data.keys, data.key, data.license, (data.data as Record<string, unknown>)?.keys];
  for (const c of candidates) {
    if (Array.isArray(c)) {
      for (const item of c) {
        if (typeof item === "string") push(item);
        else if (item && typeof item === "object") {
          const o = item as Record<string, unknown>;
          push(o.key ?? o.value ?? o.license ?? o.code);
        }
      }
    } else {
      push(c);
    }
  }
  return out;
}

/**
 * POST /keys/issue – stellt für ein Mirage-Produkt/Tier Key(s) aus.
 * Der Idempotency-Key ist zwingend: ein erneuter Aufruf mit demselben Schlüssel liefert
 * garantiert dieselben Keys, ohne doppelt abzurechnen.
 * Gibt die Liste der ausgestellten Key-Strings zurück (üblicherweise genau `quantity` viele).
 */
export async function issueMirageKey(opts: {
  productRef: string;
  tier: string;
  idempotencyKey: string;
  quantity?: number;
}): Promise<string[]> {
  const quantity = opts.quantity && opts.quantity > 0 ? Math.floor(opts.quantity) : 1;
  if (!opts.productRef.trim()) throw new MirageError("product_ref fehlt.", "bad_request", 0);
  if (!opts.tier.trim()) throw new MirageError("tier fehlt.", "bad_request", 0);
  if (!opts.idempotencyKey.trim()) throw new MirageError("Idempotency-Key fehlt.", "bad_request", 0);

  const data = await request({
    method: "POST",
    path: "/keys/issue",
    idempotencyKey: opts.idempotencyKey,
    body: { product_ref: opts.productRef, tier: opts.tier, quantity },
  });

  const keys = extractKeys(data);
  if (keys.length === 0) {
    throw new MirageError("Mirage lieferte keinen Key in der Antwort.", "no_key_returned", 200);
  }
  return keys;
}
