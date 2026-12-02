import "server-only";

// PayPal Orders v2 – serverseitiger Client (neutral vom zweiten Shop übernommen).
// Konfiguration ausschließlich über Server-Secrets, niemals im Code:
//   PAYPAL_CLIENT_ID, PAYPAL_SECRET, PAYPAL_MODE ("live" | "sandbox", Standard: sandbox)
// Für die Smart-Buttons im Browser wird zusätzlich NEXT_PUBLIC_PAYPAL_CLIENT_ID genutzt
// (nur die öffentliche Client-ID, kein Secret).
//
// Wie Stripe: ohne Secrets startet der Server weiterhin, PayPal ist dann einfach
// deaktiviert (isPayPalConfigured() === false) und der Button wird nicht angezeigt.

const CLIENT_ID = process.env.PAYPAL_CLIENT_ID || "";
const SECRET = process.env.PAYPAL_SECRET || "";
const MODE = (process.env.PAYPAL_MODE || "sandbox").toLowerCase();

export function isPayPalConfigured(): boolean {
  return Boolean(CLIENT_ID && SECRET);
}

function base(): string {
  return MODE === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

/** Cent → PayPal-Betragsstring mit 2 Nachkommastellen ("1234" → "12.34"). */
export function centsToAmount(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2);
}

// Access-Token im Prozess zwischenspeichern (mit Sicherheitsabstand vor Ablauf).
let tokenCache: { token: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  const now = Date.now();
  if (tokenCache && tokenCache.expiresAt > now + 30_000) return tokenCache.token;

  const auth = Buffer.from(`${CLIENT_ID}:${SECRET}`).toString("base64");
  const res = await fetch(`${base()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !json.access_token) {
    console.error("[paypal] Token-Fehler:", res.status);
    throw new PayPalError("Zahlungsanbieter nicht erreichbar.");
  }
  tokenCache = {
    token: json.access_token,
    expiresAt: now + (json.expires_in ?? 300) * 1000,
  };
  return json.access_token;
}

export class PayPalError extends Error {}

async function call(
  method: string,
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {}
): Promise<{ status: number; json: Record<string, unknown> }> {
  const token = await getAccessToken();
  const res = await fetch(`${base()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, json };
}

/**
 * Erstellt eine PayPal-Bestellung (intent CAPTURE) und gibt die PayPal-Order-ID zurück.
 * Betrag/Währung werden ausschließlich serverseitig vorgegeben.
 */
export async function createPayPalOrder(opts: {
  amountCents: number;
  currency: string;
  referenceId: string;
  description: string;
  brandName: string;
}): Promise<string> {
  const { status, json } = await call(
    "POST",
    "/v2/checkout/orders",
    {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: opts.referenceId,
          custom_id: opts.referenceId,
          description: opts.description.slice(0, 120),
          amount: { currency_code: opts.currency, value: centsToAmount(opts.amountCents) },
        },
      ],
      application_context: {
        brand_name: opts.brandName.slice(0, 120),
        shipping_preference: "NO_SHIPPING",
        user_action: "PAY_NOW",
      },
    },
    { "PayPal-Request-Id": `create-${opts.referenceId}` }
  );
  const id = typeof json.id === "string" ? json.id : "";
  if ((status !== 200 && status !== 201) || !id) {
    console.error("[paypal] Create-Fehler:", status);
    throw new PayPalError("PayPal-Checkout konnte nicht gestartet werden.");
  }
  return id;
}

export interface PayPalCapture {
  status: string;
  captureId: string | null;
  payerEmail: string | null;
  amountValue: string | null;
  currency: string | null;
  customId: string | null;
}

/**
 * Captured eine PayPal-Bestellung und liefert die verifizierbaren Felder zurück.
 * Behandelt ORDER_ALREADY_CAPTURED idempotent (GET statt erneutem Capture).
 * Die inhaltliche Prüfung (Betrag == serverseitige Summe, Währung, Referenz) macht der Aufrufer.
 */
export async function capturePayPalOrder(paypalOrderId: string, referenceId: string): Promise<PayPalCapture> {
  let { status, json } = await call(
    "POST",
    `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
    undefined,
    { "PayPal-Request-Id": `capture-${referenceId}` }
  );

  const details = Array.isArray(json.details) ? (json.details as Array<Record<string, unknown>>) : [];
  const alreadyCaptured = status === 422 && details[0]?.issue === "ORDER_ALREADY_CAPTURED";
  if (alreadyCaptured) {
    ({ status, json } = await call("GET", `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`));
  } else if (status !== 200 && status !== 201) {
    console.error("[paypal] Capture-Fehler:", status);
    throw new PayPalError("Zahlung konnte nicht abgeschlossen werden.");
  }

  const units = Array.isArray(json.purchase_units) ? (json.purchase_units as Array<Record<string, unknown>>) : [];
  const unit = (units[0] ?? {}) as Record<string, unknown>;
  const payments = (unit.payments ?? {}) as Record<string, unknown>;
  const captures = Array.isArray(payments.captures) ? (payments.captures as Array<Record<string, unknown>>) : [];
  const cap = captures[0] as Record<string, unknown> | undefined;
  if (!cap) throw new PayPalError("Zahlung konnte nicht verifiziert werden.");

  const amount = (cap.amount ?? {}) as Record<string, unknown>;
  const payer = (json.payer ?? {}) as Record<string, unknown>;
  const unitCustom = typeof unit.custom_id === "string" ? unit.custom_id : null;

  return {
    status: typeof cap.status === "string" ? cap.status : "UNKNOWN",
    captureId: typeof cap.id === "string" ? cap.id : null,
    payerEmail: typeof payer.email_address === "string" ? payer.email_address : null,
    amountValue: typeof amount.value === "string" ? amount.value : null,
    currency: typeof amount.currency_code === "string" ? amount.currency_code : null,
    customId: typeof cap.custom_id === "string" ? cap.custom_id : unitCustom,
  };
}
