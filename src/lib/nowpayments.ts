import "server-only";
import crypto from "node:crypto";

// NOWPayments – Krypto-Zahlung über gehostete Rechnung (neutral vom zweiten Shop übernommen).
// Konfiguration nur über Server-Secrets, nie im Code:
//   NOWPAYMENTS_API_KEY    – API-Key aus dem NOWPayments-Dashboard
//   NOWPAYMENTS_IPN_SECRET – IPN-Secret (signiert die Callback-Benachrichtigungen)
//   NOWPAYMENTS_SANDBOX    – "true"/"1" für die Sandbox, sonst Live
//
// Ablauf: Wir erstellen eine gehostete Rechnung und leiten den Käufer dorthin. Er wählt
// seine Coin und zahlt. NOWPayments ruft danach asynchron unseren IPN-Callback auf
// (serverseitig, signiert) – erst dann wird ausgeliefert.

const API_KEY = process.env.NOWPAYMENTS_API_KEY || "";
const IPN_SECRET = process.env.NOWPAYMENTS_IPN_SECRET || "";
const SANDBOX = ["true", "1", "yes"].includes((process.env.NOWPAYMENTS_SANDBOX || "").toLowerCase());

export function isNowPaymentsConfigured(): boolean {
  return Boolean(API_KEY);
}

export function hasNowPaymentsIpnSecret(): boolean {
  return Boolean(IPN_SECRET);
}

function base(): string {
  return SANDBOX ? "https://api-sandbox.nowpayments.io/v1" : "https://api.nowpayments.io/v1";
}

export class NowPaymentsError extends Error {}

/**
 * Erstellt eine gehostete NOWPayments-Rechnung und gibt {id, url} zurück.
 * Betrag/Währung werden ausschließlich serverseitig vorgegeben.
 */
export async function createNowPaymentsInvoice(opts: {
  amountCents: number;
  currency: string; // z. B. "EUR" (wird klein geschrieben an die API übergeben)
  orderId: string;
  description: string;
  ipnCallbackUrl: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<{ id: string; url: string }> {
  const res = await fetch(`${base()}/invoice`, {
    method: "POST",
    headers: { "x-api-key": API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      price_amount: Math.round(opts.amountCents) / 100,
      price_currency: opts.currency.toLowerCase(),
      order_id: opts.orderId,
      order_description: opts.description.slice(0, 120),
      ipn_callback_url: opts.ipnCallbackUrl,
      success_url: opts.successUrl,
      cancel_url: opts.cancelUrl,
    }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string | number; invoice_url?: string };
  if ((res.status !== 200 && res.status !== 201) || !json.invoice_url) {
    console.error("[nowpayments] Invoice-Fehler:", res.status);
    throw new NowPaymentsError("Krypto-Checkout konnte nicht gestartet werden.");
  }
  return { id: String(json.id ?? ""), url: json.invoice_url };
}

/** Schlüssel rekursiv sortieren – NOWPayments signiert über den sortierten JSON-Body. */
function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

/**
 * Prüft die IPN-Signatur: HMAC-SHA512 über den schlüssel-sortierten JSON-Body mit dem
 * IPN-Secret, verglichen mit dem Header `x-nowpayments-sig`.
 */
export function verifyNowPaymentsSignature(rawBody: string, signature: string | null): boolean {
  if (!IPN_SECRET || !signature) return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return false;
  }
  const sorted = JSON.stringify(sortDeep(parsed));
  const calc = crypto.createHmac("sha512", IPN_SECRET).update(sorted).digest("hex");
  const a = Buffer.from(calc);
  const b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
