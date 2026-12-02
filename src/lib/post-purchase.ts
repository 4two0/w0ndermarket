import "server-only";
import { db } from "./db";
import { spendBalance } from "./balance";
import { incrementCouponUse } from "./coupons";
import { awardReferralIfEligible } from "./referral";
import { notifyPurchase, notifyLowStock } from "./notify";
import { createOrderTicket } from "./discord-tickets";
import { getInt, SETTING_KEYS } from "./settings";
import { getAvailableKeyCountsByVariant } from "./products";
import { sendMail, brandedEmail, appUrl } from "./mailer";
import { translatorFor, durationLabelFor } from "./i18n";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./i18n/config";
import { formatEUR } from "./format";
import type { FulfilledOrder } from "./fulfillment";

// Gemeinsame Nebeneffekte nach einem BEZAHLTEN Kauf. Bewusst NICHT in der Route (Next.js erlaubt
// dort keine zusätzlichen Exporte) und NICHT in fulfillment.ts (gemeinsame Basis, nicht ändern).
// Aufgerufen von Webhook, Checkout (0-€-Fall) und Erfolgsseite – alle idempotent.

/** Präfix der synthetischen stripeSessionId einer Guthaben-Aufladung (Webhook ↔ /api/wallet/topup). */
export const WALLET_TOPUP_PREFIX = "wallet-topup:";

/** Grenzen für die Guthaben-Aufladung (serverseitig erzwungen). */
export const MIN_TOPUP_CENTS = 500; // 5,00 €
export const MAX_TOPUP_CENTS = 50000; // 500,00 €

/**
 * Nebeneffekte nach bezahltem Kauf – EINMAL pro Bestellung (idempotent).
 * Idempotenz hängt an der Bestellung: Order.couponCode ist vor der ersten Verarbeitung `null`;
 * dieser Aufruf "claimt" ihn exklusiv (setzt ihn auf den Code bzw. "").
 * Danach: Guthaben belasten, Gutschein hochzählen, Empfehlungsprämie, Discord-Meldung,
 * Marken-Liefermail und Lagerwarnung. Meldungen/Mails dürfen nie durchschlagen.
 */
export async function applyPaidSideEffects(
  order: FulfilledOrder,
  metadata: Record<string, string> | null | undefined
): Promise<void> {
  const meta = metadata ?? {};
  const couponCode = (meta.couponCode ?? "").trim().toUpperCase();
  const discountCents = toInt(meta.discountCents);
  const tierDiscountCents = toInt(meta.tierDiscountCents);
  const balanceUsedCents = toInt(meta.balanceUsedCents);

  // Exklusiver Claim: nur der erste Aufruf setzt couponCode (von null auf Code bzw. "").
  const claim = await db.order.updateMany({
    where: { id: order.id, couponCode: null },
    data: { couponCode: couponCode || "", discountCents, tierDiscountCents, balanceUsedCents },
  });
  if (claim.count !== 1) return; // bereits verarbeitet

  // 1) Guthaben für diesen Kauf belasten (idempotent über die stripeSessionId).
  if (order.userId && balanceUsedCents > 0) {
    await safe(() =>
      spendBalance({
        userId: order.userId as string,
        amountCents: balanceUsedCents,
        orderId: order.id,
        stripeSessionId: order.stripeSessionId,
        note: "Bezahlung mit Guthaben",
      })
    );
  }

  // 2) Gutschein-Nutzung hochzählen.
  if (couponCode) await safe(() => incrementCouponUse(couponCode));

  // 3) Empfehlungsprämie bei der ersten bezahlten Bestellung der geworbenen Person.
  if (order.userId) {
    const paidCount = await db.order.count({ where: { userId: order.userId, status: "PAID" } });
    await safe(() =>
      awardReferralIfEligible({
        referredUserId: order.userId as string,
        stripeSessionId: order.stripeSessionId,
        orderId: order.id,
        isFirstPaidOrder: paidCount === 1,
      })
    );
  }

  // 4) Discord-Meldung über den Verkauf.
  await safe(() =>
    notifyPurchase({
      orderId: order.id,
      email: order.email,
      totalCents: order.totalCents,
      items: order.items.map((i) => ({ title: i.title, duration: durationLabelFor(DEFAULT_LOCALE, i.duration) })),
    })
  );

  // 5) Marken-Liefermail in der Sprache der Bestellung.
  const locale: Locale = isLocale(meta.locale) ? meta.locale : DEFAULT_LOCALE;
  await safe(() => sendDeliveryEmail(order, locale));

  // 6) Lagerwarnung je betroffener Variante.
  await safe(() => checkLowStock(order));

  // 7) Privater Discord-Bestell-Kanal („Ticket") – nur wenn aktiviert (DISCORD_ORDER_TICKETS).
  await safe(() => createOrderTicketForOrder(order, locale, couponCode || null));
}

/** Baut die Ticket-Eingabe aus der Bestellung (inkl. Discord-Konto des Käufers, falls verknüpft). */
async function createOrderTicketForOrder(
  order: FulfilledOrder,
  locale: Locale,
  couponCode: string | null
): Promise<void> {
  let customerDiscordId: string | null = null;
  let customerName: string | null = null;
  if (order.userId) {
    const u = await db.user.findUnique({
      where: { id: order.userId },
      select: { discordId: true, discordUsername: true },
    });
    customerDiscordId = u?.discordId ?? null;
    customerName = u?.discordUsername ?? null;
  }
  const summary = Array.from(
    new Set(order.items.map((i) => `${i.title} · ${durationLabelFor(locale, i.duration)}`))
  ).join(", ");
  const keys = order.items.map((i) => i.key).filter((k): k is string => !!k);

  await createOrderTicket({
    orderId: order.id,
    productSummary: summary || "—",
    paidLabel: `${formatEUR(order.totalCents, locale)}`,
    couponCode,
    email: order.email,
    keys,
    customerDiscordId,
    customerName,
  });
}

/** Marken-Liefermail: pro Artikel Key + ggf. Lieferhinweis und Download-Link (nur für Konten). */
async function sendDeliveryEmail(order: FulfilledOrder, locale: Locale): Promise<void> {
  if (!order.email) return;
  const t = translatorFor(locale, "wallet");
  const base = appUrl();

  const productIds = Array.from(new Set(order.items.map((i) => i.productId)));
  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, deliveryNote: true, deliveryFile: true },
  });
  const noteById = new Map(products.map((p) => [p.id, p.deliveryNote]));
  const fileById = new Map(products.map((p) => [p.id, p.deliveryFile]));

  const rows = order.items
    .map((i) => {
      const dur = durationLabelFor(locale, i.duration);
      const keyHtml = i.key
        ? `<code style="display:inline-block;background:#0b1220;border:1px solid #1e2a44;border-radius:8px;padding:6px 10px;font-family:ui-monospace,Menlo,Consolas,monospace;color:#e5eaf5">${esc(
            i.key
          )}</code>`
        : `<em style="color:#f59e0b">${t("delivery.keyPending")}</em>`;
      const note = noteById.get(i.productId);
      const noteHtml = note
        ? `<div style="margin-top:8px;color:#9fb0cc;font-size:13px;line-height:1.5">${escMultiline(note)}</div>`
        : "";
      const hasFile = !!fileById.get(i.productId);
      const dlHtml =
        hasFile && order.userId
          ? `<div style="margin-top:8px"><a href="${base}/api/download/${encodeURIComponent(
              i.productId
            )}" style="color:#60a5fa;text-decoration:none">${t("delivery.downloadLabel")}</a></div>`
          : "";
      return `<div style="padding:14px 0;border-bottom:1px solid #1e2a44">
        <div style="font-weight:600;color:#fff">${esc(i.title)} · <span style="color:#9fb0cc">${dur}</span></div>
        <div style="margin-top:8px">${keyHtml}</div>${noteHtml}${dlHtml}
      </div>`;
    })
    .join("");

  const bodyHtml =
    `<p>${t("delivery.thanks")}</p>${rows}` +
    `<p style="margin-top:18px;font-weight:700;color:#fff">${t("delivery.total", {
      total: formatEUR(order.totalCents, locale),
    })}</p>` +
    `<p style="margin-top:12px;color:#9fb0cc;font-size:13px">${t("delivery.tip")} ${t("delivery.questions")}</p>`;

  const html = brandedEmail({ heading: t("delivery.heading"), bodyHtml, locale });
  await sendMail({ to: order.email, subject: t("delivery.subject"), html });
}

/** Prüft je gekaufter Variante den Restbestand und meldet ihn, wenn er die Warnschwelle erreicht. */
async function checkLowStock(order: FulfilledOrder): Promise<void> {
  const variantIds = Array.from(new Set(order.items.map((i) => i.variantId).filter((v): v is string => !!v)));
  if (variantIds.length === 0) return;
  const [threshold, counts, mirageVariants] = await Promise.all([
    getInt(SETTING_KEYS.lowStockThreshold, 3),
    getAvailableKeyCountsByVariant(variantIds),
    // [MIRAGE] Mirage-gebundene Varianten haben keinen Pool – keine Lagerwarnung für sie.
    db.productVariant.findMany({
      where: { id: { in: variantIds }, mirageTier: { not: null }, product: { mirageProductRef: { not: null } } },
      select: { id: true },
    }),
  ]);
  const mirageVariantIds = new Set(mirageVariants.map((v) => v.id));
  const info = new Map<string, { title: string; duration: string }>();
  for (const i of order.items) if (i.variantId) info.set(i.variantId, { title: i.title, duration: i.duration });

  for (const variantId of variantIds) {
    if (mirageVariantIds.has(variantId)) continue;
    const remaining = counts[variantId] ?? 0;
    if (remaining <= threshold) {
      const meta = info.get(variantId);
      await safe(() =>
        notifyLowStock({
          productTitle: meta?.title ?? variantId,
          duration: durationLabelFor(DEFAULT_LOCALE, meta?.duration),
          remaining,
        })
      );
    }
  }
}

export function toInt(v: unknown): number {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** HTML-Escaping für in Mails eingebettete Werte (Keys, Titel, Hinweise). */
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function escMultiline(s: string): string {
  return esc(s).replace(/\r?\n/g, "<br>");
}

/** Führt einen best-effort-Nebeneffekt aus und schluckt Fehler (Lieferung darf nie scheitern). */
async function safe(fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    console.warn("[post-purchase] Nebeneffekt fehlgeschlagen:", err);
  }
}
