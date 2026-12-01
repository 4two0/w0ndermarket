import "server-only";
import type Stripe from "stripe";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { stripe } from "./stripe";
import { formatEUR } from "./format";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./i18n/config";
import { durationLabelFor, translatorFor } from "./i18n";
import { decodeCartMetadata, type CartMetaEntry } from "./cart-metadata";

// Lieferung bezahlter Stripe-Checkout-Sessions über Prisma (SQLite).
// - Idempotent über die eindeutige Order.stripeSessionId: Webhook und Erfolgsseite
//   können beide aufrufen, es wird trotzdem nur einmal ausgeliefert.
// - Alles in EINER Transaktion: Order, ein OrderItem pro Einheit, ein Key pro Item –
//   der Key kommt aus dem Pool der gekauften Laufzeit-Variante.
// - Nach dem Commit wird der Käufer beim ersten Kauf zum "Customer" (customerSince).

export interface FulfilledItem {
  id: string;
  productId: string;
  variantId: string | null;
  /** Laufzeit-Code (Snapshot), Anzeige über durationLabelFor() / useDurationLabel(). */
  duration: string;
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
      variantId: i.variantId,
      duration: i.duration,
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

/**
 * Tatsächlich bezahlte Stückpreise aus den Stripe-Line-Items (berücksichtigt z. B. Rabatte),
 * Schlüssel = variantId (bzw. "legacy:<productId>" bei Altsessions ohne variantId).
 * Fällt bei Fehlern auf den DB-Preis der Variante zurück.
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
      const meta =
        product && typeof product === "object" && !("deleted" in product && product.deleted)
          ? (product as Stripe.Product).metadata
          : undefined;
      const key = meta?.variantId || (meta?.productId ? `legacy:${meta.productId}` : "");
      if (key && li.quantity) {
        prices.set(key, Math.round(li.amount_total / li.quantity));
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

const variantInclude = { product: { select: { title: true } } } satisfies Prisma.ProductVariantInclude;
type VariantWithProduct = Prisma.ProductVariantGetPayload<{ include: typeof variantInclude }>;

/**
 * Ordnet jedem Warenkorb-Eintrag seine Variante zu. Altsessions ohne variantId (vor Einführung
 * der Laufzeiten erstellt) bekommen die Lifetime-Variante bzw. die einzige Variante des Produkts.
 */
async function resolveVariants(
  cart: CartMetaEntry[]
): Promise<{ entry: CartMetaEntry; variant: VariantWithProduct | null }[]> {
  const ids = cart.map((c) => c.variantId).filter((v): v is string => !!v);
  const legacyProductIds = cart.filter((c) => !c.variantId).map((c) => c.productId);
  const [byIdRows, legacyRows] = await Promise.all([
    ids.length ? db.productVariant.findMany({ where: { id: { in: ids } }, include: variantInclude }) : [],
    legacyProductIds.length
      ? db.productVariant.findMany({ where: { productId: { in: legacyProductIds } }, include: variantInclude })
      : [],
  ]);
  const byId = new Map(byIdRows.map((v) => [v.id, v]));
  return cart.map((entry) => {
    if (entry.variantId) {
      const v = byId.get(entry.variantId);
      return { entry, variant: v && v.productId === entry.productId ? v : null };
    }
    const candidates = legacyRows.filter((v) => v.productId === entry.productId);
    const variant =
      candidates.find((v) => v.duration === "LIFETIME") ?? (candidates.length === 1 ? candidates[0] : null);
    return { entry, variant };
  });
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
  const cart = decodeCartMetadata(session.metadata);
  const userId = await resolveUserId(session.metadata?.userId || undefined);
  const unitPrices = await paidUnitPrices(session.id);
  const resolved = await resolveVariants(cart);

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
      for (const { entry, variant } of resolved) {
        if (!variant) {
          console.error(
            `[fulfillment] ACHTUNG: Laufzeit-Variante "${entry.variantId ?? "(ohne)"}" von Produkt "${entry.productId}" aus Session ${session.id} existiert nicht mehr – ${entry.quantity} Einheit(en) nicht ausgeliefert.`
          );
          continue;
        }
        const priceKey = entry.variantId ?? `legacy:${entry.productId}`;
        const unitCents = unitPrices.get(priceKey) ?? variant.priceCents;
        for (let i = 0; i < entry.quantity; i++) {
          const item = await tx.orderItem.create({
            data: {
              orderId: order.id,
              productId: variant.productId,
              variantId: variant.id,
              duration: variant.duration,
              title: variant.product.title,
              unitCents,
            },
          });
          computedTotal += unitCents;

          const key = await tx.licenseKey.findFirst({
            where: { variantId: variant.id, orderItemId: null },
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
            `[fulfillment] AUSVERKAUFT: Kein freier Key für "${variant.productId}" · ${variant.duration} (Bestellung ${order.id}, Session ${session.id}, Item ${item.id}). Bitte manuell nachliefern.`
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
  // Mail in der Sprache, die der Käufer beim Checkout gewählt hatte (sonst Deutsch).
  const metaLocale = session.metadata?.locale;
  const locale: Locale = isLocale(metaLocale) ? metaLocale : DEFAULT_LOCALE;
  await sendDeliveryEmail(result, locale);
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
async function sendDeliveryEmail(order: FulfilledOrder, locale: Locale): Promise<void> {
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
    const t = translatorFor(locale, "shop");
    const body = order.items
      .map((i) => `${i.title} · ${durationLabelFor(locale, i.duration)}: ${i.key ?? t("mail.keyPending")}`)
      .join("\n");
    await transport.sendMail({
      from: SMTP_FROM || "shop@w0nder.eu",
      to: order.email,
      subject: t("mail.subject"),
      text:
        `${t("mail.thanks")}\n\n${body}\n\n${t("mail.total", { total: formatEUR(order.totalCents, locale) })}\n\n` +
        `${t("mail.tip")}\n${t("mail.questions")}`,
    });
    console.log(`[fulfillment] Lieferung per Mail an ${order.email} gesendet.`);
  } catch (err) {
    console.error("[fulfillment] Mailversand fehlgeschlagen:", err);
  }
}
