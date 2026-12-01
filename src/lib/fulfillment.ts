import "server-only";
import type Stripe from "stripe";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { stripe } from "./stripe";
import { formatEUR } from "./format";

// Lieferung bezahlter Stripe-Checkout-Sessions über Prisma (SQLite).
// - Idempotent über die eindeutige Order.stripeSessionId: Webhook und Erfolgsseite
//   können beide aufrufen, es wird trotzdem nur einmal ausgeliefert.
// - Alles in EINER Transaktion: Order, ein OrderItem pro Einheit, ein Key pro Item.
// - Nach dem Commit wird der Käufer beim ersten Kauf zum "Customer" (customerSince).

export interface FulfilledItem {
  id: string;
  productId: string;
  title: string;
  unitCents: number;
  key: string | null;
}

export interface FulfilledOrder {
  id: string;
  stripeSessionId: string;
  userId: string | null;
  email: string;
  totalCents: number;
  status: string;
  createdAt: Date;
  items: FulfilledItem[];
}

interface CartEntry {
  productId: string;
  quantity: number;
}

const MAX_UNITS_PER_LINE = 10;

const orderInclude = {
  items: { include: { key: true }, orderBy: { id: "asc" } },
} satisfies Prisma.OrderInclude;

type OrderWithItems = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

function toFulfilled(order: OrderWithItems): FulfilledOrder {
  return {
    id: order.id,
    stripeSessionId: order.stripeSessionId,
    userId: order.userId,
    email: order.email,
    totalCents: order.totalCents,
    status: order.status,
    createdAt: order.createdAt,
    items: order.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      title: i.title,
      unitCents: i.unitCents,
      key: i.key?.value ?? null,
    })),
  };
}

export async function findOrderByStripeSession(stripeSessionId: string): Promise<FulfilledOrder | null> {
  const order = await db.order.findUnique({ where: { stripeSessionId }, include: orderInclude });
  return order ? toFulfilled(order) : null;
}

function parseCart(raw: string | undefined | null): CartEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const merged = new Map<string, number>();
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const productId = String((entry as Record<string, unknown>).productId ?? "");
      const quantity = Math.floor(Number((entry as Record<string, unknown>).quantity) || 0);
      if (!productId || quantity < 1) continue;
      merged.set(productId, Math.min(MAX_UNITS_PER_LINE, (merged.get(productId) ?? 0) + quantity));
    }
    return Array.from(merged, ([productId, quantity]) => ({ productId, quantity }));
  } catch {
    return [];
  }
}

/**
 * Tatsächlich bezahlte Stückpreise je Produkt aus den Stripe-Line-Items
 * (berücksichtigt z. B. Rabatte). Fällt bei Fehlern auf den DB-Preis zurück.
 */
async function paidUnitPrices(sessionId: string): Promise<Map<string, number>> {
  const prices = new Map<string, number>();
  if (!stripe) return prices;
  try {
    const lineItems = await stripe.checkout.sessions.listLineItems(sessionId, {
      limit: 100,
      expand: ["data.price.product"],
    });
    for (const li of lineItems.data) {
      const product = li.price?.product;
      const productId =
        product && typeof product === "object" && !("deleted" in product && product.deleted)
          ? (product as Stripe.Product).metadata?.productId
          : undefined;
      if (productId && li.quantity) {
        prices.set(productId, Math.round(li.amount_total / li.quantity));
      }
    }
  } catch (err) {
    console.warn(`[fulfillment] Line-Items für ${sessionId} nicht abrufbar, nutze DB-Preise:`, err);
  }
  return prices;
}

/**
 * Ordnet die Bestellung NUR über metadata.userId zu (beim Checkout gesetzt, wenn der
 * Käufer eingeloggt war). Bewusst KEIN Abgleich per E-Mail: E-Mails sind nicht
 * verifiziert – sonst könnte jemand eine fremde Adresse registrieren und deren Keys sehen.
 */
async function resolveUserId(metadataUserId: string | undefined): Promise<string | null> {
  if (!metadataUserId) return null;
  const user = await db.user.findUnique({ where: { id: metadataUserId }, select: { id: true } });
  return user?.id ?? null;
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/**
 * Liefert eine BEZAHLTE Checkout-Session aus. Der Aufrufer prüft vorher payment_status.
 * Idempotent: Existiert die Bestellung schon, wird sie unverändert zurückgegeben.
 */
export async function fulfillCheckoutSession(session: Stripe.Checkout.Session): Promise<FulfilledOrder> {
  const existing = await findOrderByStripeSession(session.id);
  if (existing) return existing;

  const email = (session.customer_details?.email || session.customer_email || "").trim();
  const cart = parseCart(session.metadata?.cart);
  const userId = await resolveUserId(session.metadata?.userId || undefined);
  const unitPrices = await paidUnitPrices(session.id);

  const products = await db.product.findMany({
    where: { id: { in: cart.map((c) => c.productId) } },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  let created: OrderWithItems;
  try {
    created = await db.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          stripeSessionId: session.id,
          userId,
          email,
          totalCents: 0,
          status: "PAID",
        },
      });

      let computedTotal = 0;
      for (const entry of cart) {
        const product = productMap.get(entry.productId);
        if (!product) {
          console.error(
            `[fulfillment] ACHTUNG: Produkt "${entry.productId}" aus Session ${session.id} existiert nicht mehr – ${entry.quantity} Einheit(en) nicht ausgeliefert.`
          );
          continue;
        }
        const unitCents = unitPrices.get(product.id) ?? product.priceCents;
        for (let i = 0; i < entry.quantity; i++) {
          const item = await tx.orderItem.create({
            data: { orderId: order.id, productId: product.id, title: product.title, unitCents },
          });
          computedTotal += unitCents;

          const key = await tx.licenseKey.findFirst({
            where: { productId: product.id, orderItemId: null },
            orderBy: { createdAt: "asc" },
            select: { id: true },
          });
          if (key) {
            const claimed = await tx.licenseKey.updateMany({
              where: { id: key.id, orderItemId: null },
              data: { orderItemId: item.id, deliveredAt: new Date() },
            });
            if (claimed.count === 1) continue;
          }
          console.error(
            `[fulfillment] AUSVERKAUFT: Kein freier Key für "${product.id}" (Bestellung ${order.id}, Session ${session.id}, Item ${item.id}). Bitte manuell nachliefern.`
          );
        }
      }

      await tx.order.update({
        where: { id: order.id },
        data: { totalCents: session.amount_total ?? computedTotal },
      });

      return tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude });
    });
  } catch (err) {
    // Paralleler Aufruf (Webhook + Erfolgsseite) hat die Bestellung schon angelegt.
    if (isUniqueViolation(err)) {
      const order = await findOrderByStripeSession(session.id);
      if (order) return order;
    }
    throw err;
  }

  // "Customer"-Regel: beim ersten bezahlten Kauf customerSince setzen (nur wenn noch leer).
  if (created.userId) {
    await db.user.updateMany({
      where: { id: created.userId, customerSince: null },
      data: { customerSince: new Date() },
    });
  }

  const result = toFulfilled(created);
  console.log(
    `[fulfillment] Bestellung ${result.id} (Session ${session.id}) angelegt: ${result.items.length} Einheit(en), ${result.items.filter((i) => i.key).length} Key(s) ausgeliefert.`
  );
  await sendDeliveryEmail(result);
  return result;
}

/** Markiert die Bestellung zu einer Checkout-Session als erstattet. Gibt true zurück, wenn gefunden. */
export async function markOrderRefunded(stripeSessionId: string): Promise<boolean> {
  const res = await db.order.updateMany({
    where: { stripeSessionId },
    data: { status: "REFUNDED" },
  });
  return res.count > 0;
}

/**
 * Versendet die Lieferung per SMTP, falls konfiguriert. Ohne SMTP-Konfiguration
 * wird die Lieferung nur geloggt (die Keys sind trotzdem auf der Erfolgsseite und
 * im Kundenkonto sichtbar). Nodemailer wird dynamisch geladen, damit das Projekt
 * ohne das Paket baut.
 */
async function sendDeliveryEmail(order: FulfilledOrder): Promise<void> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !order.email) {
    console.log(
      `[fulfillment] SMTP nicht konfiguriert – keine Mail an ${order.email || "(ohne E-Mail)"} für Bestellung ${order.id}.`
    );
    return;
  }
  try {
    // Optionales Paket (erst nach `npm i nodemailer` vorhanden). Modulname als Variable +
    // webpackIgnore, damit der Build nicht versucht, das Paket aufzulösen.
    const moduleName = "nodemailer";
    const mod = await import(/* webpackIgnore: true */ moduleName);
    const nodemailer = mod.default ?? mod;
    const transport = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || 587),
      secure: Number(SMTP_PORT) === 465,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    });
    const body = order.items
      .map((i) => `${i.title}: ${i.key ?? "wird nachgeliefert – bitte Support kontaktieren"}`)
      .join("\n");
    await transport.sendMail({
      from: SMTP_FROM || "shop@w0nder.eu",
      to: order.email,
      subject: "Deine Bestellung bei w0nder.Market",
      text:
        `Danke für deinen Kauf!\n\n${body}\n\nGesamt: ${formatEUR(order.totalCents)}\n\n` +
        `Tipp: Wenn du beim Kauf eingeloggt bist, findest du Bestellungen und Keys jederzeit unter /account/orders.\n` +
        `Bei Fragen: Support kontaktieren.`,
    });
    console.log(`[fulfillment] Lieferung per Mail an ${order.email} gesendet.`);
  } catch (err) {
    console.error("[fulfillment] Mailversand fehlgeschlagen:", err);
  }
}
