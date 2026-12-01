import "server-only";
import type Stripe from "stripe";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { stripe } from "./stripe";
import { decodeCartMetadata, type CartMetaEntry } from "./cart-metadata";
import { isMirageConfigured, issueMirageKey, MirageError } from "./mirage";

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

const variantInclude = {
  product: { select: { title: true, mirageProductRef: true } },
} satisfies Prisma.ProductVariantInclude;
type VariantWithProduct = Prisma.ProductVariantGetPayload<{ include: typeof variantInclude }>;

/**
 * [MIRAGE] Ist diese Variante an die Mirage-Reseller-API gebunden?
 * Bedingung: Produkt hat einen mirageProductRef UND die Variante hat ein mirageTier.
 * Für solche Varianten kommt der Key nicht aus dem lokalen Pool, sondern wird nach der
 * Zahlung dynamisch über /keys/issue ausgestellt.
 */
function isMirageVariant(variant: Pick<VariantWithProduct, "mirageTier" | "product">): boolean {
  return !!variant.product.mirageProductRef && !!variant.mirageTier;
}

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
  if (existing) {
    // Idempotent: Bestellung existiert schon. Trotzdem offene Mirage-Keys nachziehen
    // (z. B. wenn die API beim ersten Versuch nicht erreichbar war) und aktuell zurückgeben.
    await ensureMirageKeysIssued(existing.id);
    return (await findOrderByStripeSession(session.id)) ?? existing;
  }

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

          // [MIRAGE] Mirage-gebundene Varianten bekommen keinen Pool-Key: der Key wird
          // nach dem Commit über die Reseller-API ausgestellt (siehe ensureMirageKeysIssued).
          if (isMirageVariant(variant)) continue;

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

  // [MIRAGE] Keys für Mirage-gebundene Positionen jetzt ausstellen (außerhalb der Transaktion,
  // da Netzwerk-Call) – bevor die Bestellung für Anzeige und Liefermail zurückgegeben wird.
  await ensureMirageKeysIssued(created.id);
  const delivered = (await db.order.findUnique({ where: { id: created.id }, include: orderInclude })) ?? created;

  const result = toFulfilled(delivered);
  console.log(
    `[fulfillment] Bestellung ${result.id} (Session ${session.id}) angelegt: ${result.items.length} Einheit(en), ${result.items.filter((i) => i.key).length} Key(s) ausgeliefert.`
  );
  // Keine Mail hier: die (markengestaltete, lokalisierte) Liefermail verschickt
  // applyPaidSideEffects() in src/lib/post-purchase.ts – genau einmal pro Bestellung.
  return result;
}

/* ───────────── [MIRAGE] Dynamische Key-Ausstellung ───────────── */

const mirageItemInclude = {
  variant: { include: { product: { select: { mirageProductRef: true } } } },
} satisfies Prisma.OrderItemInclude;
type MirageOrderItem = Prisma.OrderItemGetPayload<{ include: typeof mirageItemInclude }>;

export type MirageIssueStatus = "issued" | "skipped" | "failed";

/** Stabiler Idempotency-Key je Bestellposition: Retries liefern von Mirage denselben Key. */
function idempotencyKeyFor(orderItemId: string): string {
  return `w0nder:${orderItemId}`;
}

/**
 * Stellt für genau EINE Bestellposition den Mirage-Key aus (falls nötig) und speichert ihn
 * als LicenseKey an der Position. Idempotent:
 *  - "skipped": Position hat schon einen Key oder ist nicht Mirage-gebunden.
 *  - "issued":  Key wurde ausgestellt und gespeichert.
 *  - "failed":  Mirage-Fehler (Position bleibt ohne Key, kann später erneut versucht werden).
 * Fehler werden protokolliert OHNE den Reseller-Key und OHNE den Key-Wert.
 */
export async function issueMirageForOrderItem(orderItemId: string): Promise<MirageIssueStatus> {
  const item: MirageOrderItem | null = await db.orderItem.findUnique({
    where: { id: orderItemId },
    include: mirageItemInclude,
  });
  if (!item) return "skipped";

  const productRef = item.variant?.product.mirageProductRef;
  const tier = item.variant?.mirageTier;
  if (!productRef || !tier || !item.variantId) return "skipped"; // keine Mirage-Position

  // Schon ein Key vorhanden? Dann nichts tun (idempotent).
  const existingKey = await db.licenseKey.findFirst({ where: { orderItemId: item.id }, select: { id: true } });
  if (existingKey) return "skipped";

  if (!isMirageConfigured()) {
    console.error(
      `[mirage] MIRAGE_RESELLER_KEY nicht gesetzt – Position ${item.id} kann nicht ausgeliefert werden.`
    );
    return "failed";
  }

  let value: string;
  try {
    const keys = await issueMirageKey({ productRef, tier, idempotencyKey: idempotencyKeyFor(item.id) });
    value = keys[0];
  } catch (err) {
    const info = err instanceof MirageError ? `${err.code} (HTTP ${err.status}): ${err.message}` : String(err);
    console.error(`[mirage] Key-Ausstellung für Position ${item.id} fehlgeschlagen: ${info}`);
    return "failed";
  }

  try {
    await db.licenseKey.create({
      data: {
        productId: item.productId,
        variantId: item.variantId,
        value,
        orderItemId: item.id,
        deliveredAt: new Date(),
      },
    });
  } catch (err) {
    // Paralleler Aufruf hat den Key schon gespeichert (orderItemId ist unique).
    if (isUniqueViolation(err)) return "skipped";
    throw err;
  }
  console.log(`[mirage] Key für Position ${item.id} (Produkt ${item.productId}) ausgestellt.`);
  return "issued";
}

/**
 * Stellt alle noch offenen Mirage-Keys einer Bestellung aus (idempotent). Wird nach der
 * Lieferung aufgerufen und kann gefahrlos wiederholt werden (Webhook/Erfolgsseite/Admin).
 */
export async function ensureMirageKeysIssued(orderId: string): Promise<void> {
  const items = await db.orderItem.findMany({
    where: { orderId, key: null },
    include: mirageItemInclude,
  });
  for (const item of items) {
    if (!item.variant?.product.mirageProductRef || !item.variant?.mirageTier) continue;
    await issueMirageForOrderItem(item.id);
  }
}

/** Markiert die Bestellung zu einer Checkout-Session als erstattet. Gibt true zurück, wenn gefunden. */
export async function markOrderRefunded(stripeSessionId: string): Promise<boolean> {
  const res = await db.order.updateMany({
    where: { stripeSessionId },
    data: { status: "REFUNDED" },
  });
  return res.count > 0;
}
