import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { sendMail, brandedEmail, appUrl } from "./mailer";
import { translatorFor, durationLabelFor } from "./i18n";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./i18n/config";
import { getAvailableKeyCountsByVariant } from "./products";

// Wieder-auf-Lager-Benachrichtigungen. Wird aufgerufen, wenn neue Keys eingetroffen sind
// (z. B. aus dem Admin-Panel nach dem Hinzufügen von Keys). Benachrichtigt offene
// RestockSubscription-Zeilen per Marken-Mail und setzt notifiedAt, damit niemand doppelt
// angeschrieben wird. Fehlender Mailversand bricht nie ab.

interface SubRow {
  id: string;
  email: string;
  variantId: string | null;
  locale: string;
}

/**
 * Benachrichtigt Interessenten, dass ein Produkt (optional eine bestimmte Laufzeit) wieder
 * verfügbar ist. Berücksichtigt produktweite Abos (variantId = null) und – wenn eine
 * variantId übergeben wird – zusätzlich die Abos genau dieser Laufzeit.
 * Es wird nur benachrichtigt, wenn tatsächlich freie Keys vorhanden sind.
 * Gibt die Anzahl der benachrichtigten Abos zurück.
 */
export async function notifyRestocked(productId: string, variantId?: string | null): Promise<number> {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, title: true, active: true },
  });
  if (!product) return 0;

  const where: Prisma.RestockSubscriptionWhereInput = { productId, notifiedAt: null };
  if (variantId) {
    where.OR = [{ variantId }, { variantId: null }];
  }

  const subs = (await db.restockSubscription.findMany({
    where,
    select: { id: true, email: true, variantId: true, locale: true },
  })) as SubRow[];
  if (subs.length === 0) return 0;

  // Freie Keys je betroffener Variante bestimmen. Für produktweite Abos genügt irgendeine Variante.
  const neededVariantIds = Array.from(
    new Set(subs.map((s) => s.variantId).filter((v): v is string => !!v).concat(variantId ? [variantId] : []))
  );
  const stockByVariant =
    neededVariantIds.length > 0 ? await getAvailableKeyCountsByVariant(neededVariantIds) : {};

  // Für produktweite Abos: gibt es irgendeinen freien Key im ganzen Produkt?
  let productHasStock = false;
  if (subs.some((s) => !s.variantId)) {
    const free = await db.licenseKey.count({ where: { productId, orderItemId: null } });
    productHasStock = free > 0;
  }

  const variantDuration = new Map<string, string>();
  if (neededVariantIds.length > 0) {
    const variants = await db.productVariant.findMany({
      where: { id: { in: neededVariantIds } },
      select: { id: true, duration: true },
    });
    for (const v of variants) variantDuration.set(v.id, v.duration);
  }

  let notified = 0;
  for (const sub of subs) {
    const inStock = sub.variantId ? (stockByVariant[sub.variantId] ?? 0) > 0 : productHasStock;
    if (!inStock) continue;

    const claimed = await db.restockSubscription.updateMany({
      where: { id: sub.id, notifiedAt: null },
      data: { notifiedAt: new Date() },
    });
    if (claimed.count !== 1) continue; // schon von parallelem Lauf benachrichtigt

    notified += 1;
    void sendRestockEmail({
      email: sub.email,
      locale: isLocale(sub.locale) ? sub.locale : DEFAULT_LOCALE,
      productTitle: product.title,
      duration: sub.variantId ? variantDuration.get(sub.variantId) ?? null : null,
    });
  }

  if (notified > 0) {
    console.log(`[restock] ${notified} Benachrichtigung(en) für Produkt ${productId} ausgelöst.`);
  }
  return notified;
}

async function sendRestockEmail(opts: {
  email: string;
  locale: Locale;
  productTitle: string;
  duration: string | null;
}): Promise<void> {
  try {
    const t = translatorFor(opts.locale, "wallet");
    const name = opts.duration
      ? `${opts.productTitle} · ${durationLabelFor(opts.locale, opts.duration)}`
      : opts.productTitle;
    const url = appUrl();
    const html = brandedEmail({
      locale: opts.locale,
      heading: t("restock.heading"),
      bodyHtml:
        `<p>${t("restock.intro", { name })}</p>` +
        `<p style="margin:24px 0"><a href="${url}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${t(
          "restock.cta"
        )}</a></p>`,
    });
    await sendMail({ to: opts.email, subject: t("restock.subject", { name }), html });
  } catch (err) {
    console.warn("[restock] Mailversand fehlgeschlagen:", err);
  }
}
