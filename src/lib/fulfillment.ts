import { promises as fs } from "fs";
import path from "path";
import { getProduct } from "./products";

// Einfache dateibasierte Lieferung fuer EINEN Server-Prozess (Rootserver, pm2 single instance).
// keys.json = Pool verfuegbarer Lizenz-Keys / Zugangsdaten pro Produkt.
// orders.json = Protokoll ausgelieferter Bestellungen (idempotent ueber Stripe-Session-ID).
//
// HINWEIS: Fuer mehrere Instanzen oder hohe Last spaeter durch eine echte DB
// (z. B. SQLite/Postgres) ersetzen. Datei-Locking ist hier bewusst simpel gehalten.

const DATA_DIR = path.join(process.cwd(), "data");
const KEYS_FILE = path.join(DATA_DIR, "keys.json");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");

type KeyPool = Record<string, string[]>;

interface OrderRecord {
  sessionId: string;
  email: string;
  createdAt: string;
  items: { productId: string; title: string; key: string }[];
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(file, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(file: string, data: unknown): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2), "utf8");
}

export async function findOrder(sessionId: string): Promise<OrderRecord | null> {
  const orders = await readJson<OrderRecord[]>(ORDERS_FILE, []);
  return orders.find((o) => o.sessionId === sessionId) ?? null;
}

/**
 * Liefert fuer eine bezahlte Stripe-Session die Keys aus und protokolliert die Bestellung.
 * Idempotent: Eine bereits ausgelieferte Session gibt dieselbe Bestellung zurueck,
 * ohne weitere Keys zu verbrauchen.
 */
export async function fulfillOrder(
  sessionId: string,
  email: string,
  lineItems: { productId: string; quantity: number }[]
): Promise<OrderRecord> {
  const existing = await findOrder(sessionId);
  if (existing) return existing;

  const keys = await readJson<KeyPool>(KEYS_FILE, {});
  const delivered: OrderRecord["items"] = [];

  for (const li of lineItems) {
    const product = getProduct(li.productId);
    if (!product) continue;
    for (let i = 0; i < li.quantity; i++) {
      const pool = keys[li.productId] ?? [];
      const key = pool.shift() ?? "AUSVERKAUFT – bitte Support kontaktieren";
      keys[li.productId] = pool;
      delivered.push({ productId: li.productId, title: product.title, key });
    }
  }

  await writeJson(KEYS_FILE, keys);

  const order: OrderRecord = {
    sessionId,
    email,
    createdAt: new Date().toISOString(),
    items: delivered,
  };

  const orders = await readJson<OrderRecord[]>(ORDERS_FILE, []);
  orders.push(order);
  await writeJson(ORDERS_FILE, orders);

  await sendDeliveryEmail(order);
  return order;
}

/**
 * Versendet die Lieferung per SMTP, falls konfiguriert. Ohne SMTP-Konfiguration
 * wird die Lieferung nur geloggt (die Keys sind trotzdem auf der Erfolgsseite sichtbar).
 * Nodemailer wird dynamisch geladen, damit das Projekt ohne das Paket baut.
 */
async function sendDeliveryEmail(order: OrderRecord): Promise<void> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !order.email) {
    console.log(`[fulfillment] Lieferung (ohne Mailversand) fuer ${order.email}:`, order.items);
    return;
  }
  try {
    // @ts-expect-error - optionales Paket, erst nach `npm i nodemailer` vorhanden
    const nodemailer = (await import("nodemailer")).default;
    const transport = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || 587),
      secure: Number(SMTP_PORT) === 465,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    });
    const body = order.items
      .map((i) => `${i.title}: ${i.key}`)
      .join("\n");
    await transport.sendMail({
      from: SMTP_FROM || "shop@w0nder.eu",
      to: order.email,
      subject: "Deine Bestellung bei w0nder.Market",
      text: `Danke fuer deinen Kauf!\n\n${body}\n\nBei Fragen: Support kontaktieren.`,
    });
    console.log(`[fulfillment] Lieferung per Mail an ${order.email} gesendet.`);
  } catch (err) {
    console.error("[fulfillment] Mailversand fehlgeschlagen:", err);
  }
}
