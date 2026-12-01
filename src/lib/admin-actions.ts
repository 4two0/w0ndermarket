"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { DURATIONS, type DurationCode } from "@/lib/durations";
import { isMirageTier } from "@/lib/mirage";
import { ensureMirageKeysIssued } from "@/lib/fulfillment";
import { getDurationLabel, getT } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translate";
import type { Messages } from "@/lib/i18n/messages";
import {
  deletePublicImage,
  deletePublicFile,
  savePrivateFile,
  savePublicImage,
  savePublicMedia,
  normalizeEmbedUrl,
} from "@/lib/uploads";
import { normalizeHex, setSetting, SETTING_KEYS } from "@/lib/settings";
import { LOCALES, isLocale } from "@/lib/i18n/config";
import { PERMISSIONS, serializePermissions, type Permission } from "@/lib/permissions";
import { notifyRestocked } from "@/lib/restock";

// Server Actions des Admin-Panels. Jede Action prüft zuerst die passende Berechtigung
// (requirePermission) bzw. requireAdmin für Rollen-/Rechtevergabe.

export type ActionState = { ok: boolean; message: string } | null;

type AdminT = Translator<Messages["admin"]>;
type AdminxT = Translator<Messages["adminx"]>;
type DurationLabel = (code: string | null | undefined) => string;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PRICE_RE = /^(\d{1,7})(?:[.,](\d{1,2}))?$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function fail(message: string): ActionState {
  return { ok: false, message };
}

function done(message: string): ActionState {
  return { ok: true, message };
}

function revalidateAdmin() {
  revalidatePath("/admin", "layout");
}

function revalidateShop() {
  revalidatePath("/", "layout");
}

/** "12,99" / "12.9" / "12" → Cent als Ganzzahl, ohne Gleitkomma-Rundungsfehler. */
function parsePriceToCents(raw: string): number | null {
  const m = PRICE_RE.exec(raw.replace(/\s|€/g, ""));
  if (!m) return null;
  const euros = parseInt(m[1], 10);
  const frac = (m[2] ?? "").padEnd(2, "0");
  return euros * 100 + parseInt(frac || "0", 10);
}

type ProductInput = {
  category: string;
  title: string;
  subtitle: string;
  color: string;
  badge: string | null;
  features: string;
  description: string | null;
  deliveryNote: string | null;
  // [MIRAGE] Reseller product_ref (leer = Produkt nutzt den lokalen Key-Pool).
  mirageProductRef: string | null;
  active: boolean;
  sortOrder: number;
};

// [MIRAGE] Erlaubtes Format eines Mirage product_ref, z. B. "APP-BE6FD3852D8CB8F2-F7AC5AFB".
const MIRAGE_REF_RE = /^[A-Za-z0-9._-]{1,100}$/;

function readProductInput(fd: FormData, t: AdminT): { data?: ProductInput; error?: string } {
  const category = str(fd, "category");
  const title = str(fd, "title");
  const subtitle = str(fd, "subtitle");
  const color = str(fd, "color") || "#3b82f6";
  const badge = str(fd, "badge");
  const featuresRaw = typeof fd.get("features") === "string" ? (fd.get("features") as string) : "";
  const description = str(fd, "description");
  const deliveryNote = str(fd, "deliveryNote");
  const mirageProductRef = str(fd, "mirageProductRef");
  const sortRaw = str(fd, "sortOrder") || "0";

  if (!category) return { error: t("actions.categoryMissing") };
  if (category.length > 60) return { error: t("actions.categoryTooLong", { max: 60 }) };
  if (!title) return { error: t("actions.titleMissing") };
  if (title.length > 120) return { error: t("actions.titleTooLong", { max: 120 }) };
  if (subtitle.length > 240) return { error: t("actions.subtitleTooLong", { max: 240 }) };

  if (!HEX_RE.test(color)) return { error: t("actions.invalidColor") };
  if (badge.length > 30) return { error: t("actions.badgeTooLong", { max: 30 }) };
  if (description.length > 5000) return { error: t("actions.subtitleTooLong", { max: 5000 }) };
  if (deliveryNote.length > 5000) return { error: t("actions.subtitleTooLong", { max: 5000 }) };
  if (mirageProductRef && !MIRAGE_REF_RE.test(mirageProductRef)) return { error: t("actions.invalidMirageRef") };

  if (!/^-?\d{1,6}$/.test(sortRaw)) return { error: t("actions.sortNotInteger") };
  const sortOrder = parseInt(sortRaw, 10);

  const features = featuresRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (features.length > 30) return { error: t("actions.tooManyFeatures", { max: 30 }) };

  return {
    data: {
      category,
      title,
      subtitle,
      color: color.toLowerCase(),
      badge: badge || null,
      features: JSON.stringify(features),
      description: description || null,
      deliveryNote: deliveryNote || null,
      mirageProductRef: mirageProductRef || null,
      active: fd.get("active") === "on",
      sortOrder,
    },
  };
}

/* ───────────── Laufzeit-Varianten ───────────── */

type VariantInput = {
  duration: DurationCode;
  offered: boolean;
  priceCents: number;
  active: boolean;
  // [MIRAGE] Mirage-Tier dieser Laufzeit (null = kein Mirage / aus dem Pool liefern).
  mirageTier: string | null;
};

/**
 * Liest den Varianten-Abschnitt des Produktformulars. Feldnamen je Laufzeit:
 * variant_<CODE>_offered (Checkbox), variant_<CODE>_price, variant_<CODE>_active (Checkbox).
 */
function readVariantInput(
  fd: FormData,
  t: AdminT,
  durationLabel: DurationLabel
): { data?: VariantInput[]; error?: string } {
  const out: VariantInput[] = [];
  for (const duration of DURATIONS) {
    const offered = fd.get(`variant_${duration}_offered`) === "on";
    const active = fd.get(`variant_${duration}_active`) === "on";
    if (!offered) {
      out.push({ duration, offered, priceCents: 0, active: false, mirageTier: null });
      continue;
    }
    const label = durationLabel(duration);
    const priceCents = parsePriceToCents(str(fd, `variant_${duration}_price`));
    if (priceCents === null) return { error: t("actions.invalidPrice", { duration: label }) };
    if (priceCents < 50) {
      return { error: t("actions.priceTooLow", { duration: label }) };
    }
    // [MIRAGE] Tier dieser Laufzeit (optional). Leer = Pool, sonst muss es ein gültiger Tier sein.
    const tierRaw = str(fd, `variant_${duration}_mirageTier`);
    if (tierRaw && !isMirageTier(tierRaw)) return { error: t("actions.invalidMirageTier", { duration: label }) };
    out.push({ duration, offered, priceCents, active, mirageTier: tierRaw || null });
  }
  if (!out.some((v) => v.offered)) return { error: t("actions.noDuration") };
  return { data: out };
}

/**
 * Upsert der Varianten eines Produkts. Nicht mehr angebotene Varianten werden gelöscht –
 * außer sie haben Keys oder Bestellungen, dann werden sie nur deaktiviert.
 * Gibt die Anzeigenamen der nur deaktivierten Laufzeiten zurück.
 */
async function saveVariants(
  tx: Prisma.TransactionClient,
  productId: string,
  inputs: VariantInput[],
  durationLabel: DurationLabel
): Promise<string[]> {
  const existing = await tx.productVariant.findMany({
    where: { productId },
    select: { id: true, duration: true, _count: { select: { keys: true, orderItems: true } } },
  });
  const byDuration = new Map(existing.map((v) => [v.duration, v]));
  const keptInactive: string[] = [];

  for (const input of inputs) {
    const current = byDuration.get(input.duration);
    if (input.offered) {
      await tx.productVariant.upsert({
        where: { productId_duration: { productId, duration: input.duration } },
        create: {
          productId,
          duration: input.duration,
          priceCents: input.priceCents,
          active: input.active,
          mirageTier: input.mirageTier,
        },
        update: { priceCents: input.priceCents, active: input.active, mirageTier: input.mirageTier },
      });
    } else if (current) {
      if (current._count.keys > 0 || current._count.orderItems > 0) {
        await tx.productVariant.update({ where: { id: current.id }, data: { active: false } });
        keptInactive.push(durationLabel(input.duration));
      } else {
        await tx.productVariant.delete({ where: { id: current.id } });
      }
    }
  }
  return keptInactive;
}

/* ───────────── Produkte ───────────── */

export async function createProduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const [t, durationLabel] = await Promise.all([getT("admin"), getDurationLabel()]);
  const id = str(fd, "id").toLowerCase();
  if (!id) return fail(t("actions.idMissing"));
  if (id.length > 60 || !SLUG_RE.test(id)) {
    return fail(t("actions.idInvalid"));
  }
  const parsed = readProductInput(fd, t);
  if (!parsed.data) return fail(parsed.error ?? t("actions.invalidInput"));
  const variants = readVariantInput(fd, t, durationLabel);
  if (!variants.data) return fail(variants.error ?? t("actions.invalidDurations"));

  const exists = await db.product.findUnique({ where: { id }, select: { id: true } });
  if (exists) return fail(t("actions.idExists", { id }));

  const productData = parsed.data;
  const variantData = variants.data;
  await db.$transaction(async (tx) => {
    await tx.product.create({ data: { id, ...productData } });
    await saveVariants(tx, id, variantData, durationLabel);
  });
  revalidateAdmin();
  revalidateShop();
  redirect(`/admin/products/${encodeURIComponent(id)}?created=1`);
}

export async function updateProduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const [t, durationLabel] = await Promise.all([getT("admin"), getDurationLabel()]);
  const id = str(fd, "id");
  const parsed = readProductInput(fd, t);
  if (!parsed.data) return fail(parsed.error ?? t("actions.invalidInput"));
  const variants = readVariantInput(fd, t, durationLabel);
  if (!variants.data) return fail(variants.error ?? t("actions.invalidDurations"));

  const exists = await db.product.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return fail(t("actions.productNotFound"));

  const productData = parsed.data;
  const variantData = variants.data;
  const keptInactive = await db.$transaction(async (tx) => {
    await tx.product.update({ where: { id }, data: productData });
    return saveVariants(tx, id, variantData, durationLabel);
  });
  revalidateAdmin();
  revalidateShop();
  if (keptInactive.length > 0) {
    return done(t("actions.savedWithDeactivated", { durations: keptInactive.join(", ") }));
  }
  return done(t("actions.saved"));
}

export async function toggleProductActive(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("admin");
  const id = str(fd, "id");
  const product = await db.product.findUnique({ where: { id }, select: { active: true } });
  if (!product) return fail(t("actions.productNotFound"));
  const updated = await db.product.update({
    where: { id },
    data: { active: !product.active },
    select: { active: true },
  });
  if (updated.active) {
    await notifyRestocked(id).catch((err) => console.error("[restock]", err));
  }
  revalidateAdmin();
  revalidateShop();
  return done(updated.active ? t("actions.activated") : t("actions.deactivated"));
}

export async function deleteProduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("admin");
  const id = str(fd, "id");
  const product = await db.product.findUnique({
    where: { id },
    select: { id: true, _count: { select: { orderItems: true } } },
  });
  if (!product) return fail(t("actions.productNotFound"));
  if (product._count.orderItems > 0) {
    return fail(t("actions.cannotDeleteSold", { count: product._count.orderItems }));
  }
  // Keys werden per onDelete: Cascade mitgelöscht.
  await db.product.delete({ where: { id } });
  revalidateAdmin();
  revalidateShop();
  redirect("/admin/products?deleted=1");
}

/* ───────────── Lagerbestand (Keys) ───────────── */

export async function addKeys(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("keys");
  const [t, durationLabel] = await Promise.all([getT("admin"), getDurationLabel()]);
  const productId = str(fd, "productId");
  const variantId = str(fd, "variantId");
  const raw = typeof fd.get("keys") === "string" ? (fd.get("keys") as string) : "";

  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) return fail(t("actions.productNotFound"));
  if (!variantId) return fail(t("actions.chooseDuration"));
  const variant = await db.productVariant.findUnique({
    where: { id: variantId },
    select: { productId: true, duration: true },
  });
  if (!variant || variant.productId !== productId) return fail(t("actions.invalidVariant"));

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return fail(t("actions.noKeys"));
  if (lines.length > 5000) return fail(t("actions.tooManyKeys", { max: 5000 }));
  if (lines.some((l) => l.length > 2000)) return fail(t("actions.keyTooLong", { max: 2000 }));

  // Duplikate gegen den gesamten Pool des Produkts über alle Laufzeiten
  // (inkl. bereits gelieferter Keys) prüfen.
  const existing = await db.licenseKey.findMany({
    where: { productId, value: { in: lines } },
    select: { value: true },
  });
  const seen = new Set(existing.map((k) => k.value));
  const fresh: string[] = [];
  let skipped = 0;
  for (const value of lines) {
    if (seen.has(value)) {
      skipped++;
      continue;
    }
    seen.add(value);
    fresh.push(value);
  }

  if (fresh.length > 0) {
    await db.licenseKey.createMany({ data: fresh.map((value) => ({ productId, variantId, value })) });
    // Wieder-auf-Lager-Mails dürfen das Hinzufügen nie scheitern lassen.
    await notifyRestocked(productId, variantId).catch((err) => console.error("[restock]", err));
  }
  revalidateAdmin();
  revalidateShop();

  const addedTxt = t("actions.keysAdded", { count: fresh.length, duration: durationLabel(variant.duration) });
  const skippedTxt = skipped > 0 ? t("actions.duplicatesSkipped", { count: skipped }) : "";
  return { ok: fresh.length > 0, message: `${addedTxt}${skippedTxt}.` };
}

export async function deleteKey(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("keys");
  const t = await getT("admin");
  const id = str(fd, "id");
  // Nur verfügbare (nicht gelieferte) Keys dürfen gelöscht werden.
  const res = await db.licenseKey.deleteMany({ where: { id, orderItemId: null } });
  if (res.count === 0) return fail(t("actions.keyNotFound"));
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.keyDeleted"));
}

/* ───────────── Bestellungen ───────────── */

export async function setOrderStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("orders");
  const t = await getT("admin");
  const id = str(fd, "id");
  const status = str(fd, "status");
  if (status !== "PAID" && status !== "REFUNDED") return fail(t("actions.invalidStatus"));
  const order = await db.order.findUnique({ where: { id }, select: { status: true } });
  if (!order) return fail(t("actions.orderNotFound"));
  if (order.status === status) return done(t("actions.statusUnchanged"));
  await db.order.update({ where: { id }, data: { status } });
  revalidateAdmin();
  revalidatePath("/account", "layout");
  return done(status === "REFUNDED" ? t("actions.markedRefunded") : t("actions.markedPaid"));
}

/**
 * [MIRAGE] Stellt offene Mirage-Keys einer Bestellung manuell (nach-)aus. Nützlich, wenn die
 * Mirage-API beim Kauf vorübergehend nicht erreichbar war. Idempotent (liefert über den
 * stabilen Idempotency-Key dieselben Keys), setzt bereits ausgestellte Keys nicht neu.
 */
export async function reissueMirageKeys(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("orders");
  const t = await getT("admin");
  const orderId = str(fd, "orderId");
  const order = await db.order.findUnique({ where: { id: orderId }, select: { id: true } });
  if (!order) return fail(t("actions.orderNotFound"));

  await ensureMirageKeysIssued(order.id);

  const stillMissing = await db.orderItem.count({ where: { orderId: order.id, key: null } });
  revalidateAdmin();
  revalidatePath("/account", "layout");
  return stillMissing > 0
    ? { ok: false, message: t("actions.mirageStillMissing", { count: stillMissing }) }
    : done(t("actions.mirageIssued"));
}

/* ───────────── Benutzer ───────────── */

export async function setUserRole(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const t = await getT("admin");
  const id = str(fd, "id");
  const role = str(fd, "role");
  if (role !== "USER" && role !== "ADMIN") return fail(t("actions.invalidRole"));
  if (id === admin.id && role !== "ADMIN") {
    return fail(t("actions.cannotDemoteSelf"));
  }
  const user = await db.user.findUnique({ where: { id }, select: { role: true } });
  if (!user) return fail(t("actions.userNotFound"));
  await db.user.update({ where: { id }, data: { role } });
  revalidateAdmin();
  return done(role === "ADMIN" ? t("actions.nowAdmin") : t("actions.adminRevoked"));
}

export async function setUserBanned(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requirePermission("users");
  const t = await getT("admin");
  const id = str(fd, "id");
  const banned = str(fd, "banned") === "true";
  if (id === admin.id && banned) return fail(t("actions.cannotBanSelf"));
  const user = await db.user.findUnique({ where: { id }, select: { id: true } });
  if (!user) return fail(t("actions.userNotFound"));
  await db.user.update({ where: { id }, data: { banned } });
  revalidateAdmin();
  return done(banned ? t("actions.banned") : t("actions.unbanned"));
}

/* ══════════════════════════════════════════════════════════════════════════
   Erweiterte Admin-Bereiche (Namespace "adminx"): Produktmedien, Gutscheine,
   Einstellungen, Rechtstexte, FAQ, Bewertungen, Support, Team & Guthaben.
   ══════════════════════════════════════════════════════════════════════════ */

/** Signierter Euro-Betrag ("-5,00" / "5" / "-3.5") → Cent; null bei Fehler. */
function parseSignedPriceToCents(raw: string): number | null {
  const trimmed = raw.replace(/\s|€/g, "");
  const neg = trimmed.startsWith("-");
  const body = neg ? trimmed.slice(1) : trimmed;
  const cents = parsePriceToCents(body);
  if (cents === null) return null;
  return neg ? -cents : cents;
}

/** Nicht-negative Ganzzahl aus einem Feld; leeres Feld → fallback. */
function intOrNull(raw: string): number | null {
  if (!raw) return null;
  if (!/^\d{1,9}$/.test(raw)) return null;
  return parseInt(raw, 10);
}

/** Dateiname aus einer /api/files/<name>-URL für deletePublicImage. */
function imageNameFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const name = url.split("/").pop();
  return name || null;
}

function getFile(fd: FormData, key: string): File | null {
  const v = fd.get(key);
  return v instanceof File && v.size > 0 ? v : null;
}

/* ───────────── Produktmedien (Bild & Lieferdatei) ───────────── */

export async function uploadProductImage(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const file = getFile(fd, "image");
  if (!file) return fail(t("actions.noFile"));
  const product = await db.product.findUnique({ where: { id }, select: { imageUrl: true } });
  if (!product) return fail(t("actions.productNotFound"));
  let saved;
  try {
    saved = await savePublicImage(file);
  } catch (err) {
    return fail(err instanceof Error ? err.message : t("actions.uploadFailed"));
  }
  const oldName = imageNameFromUrl(product.imageUrl);
  await db.product.update({ where: { id }, data: { imageUrl: saved.url } });
  if (oldName) await deletePublicImage(oldName);
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.imageSaved"));
}

export async function removeProductImage(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const product = await db.product.findUnique({ where: { id }, select: { imageUrl: true } });
  if (!product) return fail(t("actions.productNotFound"));
  const oldName = imageNameFromUrl(product.imageUrl);
  await db.product.update({ where: { id }, data: { imageUrl: null } });
  if (oldName) await deletePublicImage(oldName);
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.imageRemoved"));
}

export async function uploadProductFile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const file = getFile(fd, "file");
  if (!file) return fail(t("actions.noFile"));
  const product = await db.product.findUnique({ where: { id }, select: { id: true } });
  if (!product) return fail(t("actions.productNotFound"));
  let saved;
  try {
    saved = await savePrivateFile(file);
  } catch (err) {
    return fail(err instanceof Error ? err.message : t("actions.uploadFailed"));
  }
  await db.product.update({ where: { id }, data: { deliveryFile: saved.name } });
  revalidateAdmin();
  return done(t("actions.fileSaved"));
}

export async function removeProductFile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const product = await db.product.findUnique({ where: { id }, select: { id: true } });
  if (!product) return fail(t("actions.productNotFound"));
  await db.product.update({ where: { id }, data: { deliveryFile: null } });
  revalidateAdmin();
  return done(t("actions.fileRemoved"));
}

/* ───────────── Produktgalerie (mehrere Bilder & Videos) ───────────── */

async function nextMediaSort(productId: string): Promise<number> {
  const last = await db.productMedia.findFirst({
    where: { productId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  return (last?.sortOrder ?? -1) + 1;
}

/** Ein oder mehrere Bilder/Videos zur Produktgalerie hinzufügen (Feld "media", mehrfach). */
export async function addProductMedia(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const product = await db.product.findUnique({ where: { id }, select: { id: true, imageUrl: true } });
  if (!product) return fail(t("actions.productNotFound"));
  const files = fd.getAll("media").filter((v): v is File => v instanceof File && v.size > 0);
  if (files.length === 0) return fail(t("actions.noFile"));

  let sort = await nextMediaSort(id);
  let firstImageUrl: string | null = null;
  let addedCount = 0;
  for (const file of files) {
    let saved;
    try {
      saved = await savePublicMedia(file);
    } catch (err) {
      // Eine fehlerhafte Datei meldet sich, bereits gespeicherte bleiben erhalten.
      return fail(err instanceof Error ? err.message : t("actions.uploadFailed"));
    }
    await db.productMedia.create({
      data: { productId: id, kind: saved.kind, url: saved.url, sortOrder: sort++ },
    });
    addedCount++;
    if (!firstImageUrl && saved.kind === "IMAGE") firstImageUrl = saved.url;
  }
  // Wenn das Produkt noch kein Karten-Bild hat, das erste neue Bild als Vorschau übernehmen.
  if (!product.imageUrl && firstImageUrl) {
    await db.product.update({ where: { id }, data: { imageUrl: firstImageUrl } });
  }
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.mediaAdded", { count: addedCount }));
}

/** Externes Video (YouTube/Vimeo) als Galerie-Eintrag einbetten (Feld "url"). */
export async function addProductEmbed(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const product = await db.product.findUnique({ where: { id }, select: { id: true } });
  if (!product) return fail(t("actions.productNotFound"));
  const url = normalizeEmbedUrl(str(fd, "url"));
  if (!url) return fail(t("actions.embedInvalid"));
  await db.productMedia.create({
    data: { productId: id, kind: "EMBED", url, sortOrder: await nextMediaSort(id) },
  });
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.embedAdded"));
}

/** Einen Galerie-Eintrag entfernen (Feld "mediaId"). */
export async function removeProductMedia(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("adminx");
  const mediaId = str(fd, "mediaId");
  const media = await db.productMedia.findUnique({ where: { id: mediaId } });
  if (!media) return fail(t("actions.mediaNotFound"));
  await db.productMedia.delete({ where: { id: mediaId } });
  // Hochgeladene Datei (IMAGE/VIDEO) auch vom Datenträger löschen.
  if (media.kind !== "EMBED") await deletePublicFile(media.url);
  // War das der Karten-Vorschau-Link, auf das nächste verbleibende Bild umstellen.
  const product = await db.product.findUnique({ where: { id: media.productId }, select: { imageUrl: true } });
  if (product?.imageUrl === media.url) {
    const nextImage = await db.productMedia.findFirst({
      where: { productId: media.productId, kind: "IMAGE" },
      orderBy: { sortOrder: "asc" },
      select: { url: true },
    });
    await db.product.update({
      where: { id: media.productId },
      data: { imageUrl: nextImage?.url ?? null },
    });
  }
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.mediaRemoved"));
}

/** Galerie-Eintrag um eine Position verschieben (Felder "mediaId", "dir" = "up"|"down"). */
export async function reorderProductMedia(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("products");
  const t = await getT("adminx");
  const mediaId = str(fd, "mediaId");
  const dir = str(fd, "dir");
  if (dir !== "up" && dir !== "down") return fail(t("actions.mediaNotFound"));
  const media = await db.productMedia.findUnique({
    where: { id: mediaId },
    select: { id: true, productId: true, sortOrder: true },
  });
  if (!media) return fail(t("actions.mediaNotFound"));
  // Direkten Nachbarn in Verschieberichtung finden …
  const neighbor = await db.productMedia.findFirst({
    where: {
      productId: media.productId,
      sortOrder: dir === "up" ? { lt: media.sortOrder } : { gt: media.sortOrder },
    },
    orderBy: { sortOrder: dir === "up" ? "desc" : "asc" },
    select: { id: true, sortOrder: true },
  });
  // Schon am Rand – das ist kein Fehler, es passiert nur nichts.
  if (!neighbor) return done(t("actions.mediaReordered"));
  // … und die Sortierwerte atomar tauschen.
  await db.$transaction([
    db.productMedia.update({ where: { id: media.id }, data: { sortOrder: neighbor.sortOrder } }),
    db.productMedia.update({ where: { id: neighbor.id }, data: { sortOrder: media.sortOrder } }),
  ]);
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.mediaReordered"));
}

/* ───────────── Gutscheine ───────────── */

const COUPON_CODE_RE = /^[A-Z0-9-]{2,40}$/;

type CouponInput = {
  code: string;
  percentOff: number | null;
  amountOffCents: number | null;
  minOrderCents: number;
  maxUses: number | null;
  validUntil: Date | null;
  active: boolean;
};

function readCouponInput(fd: FormData, t: AdminxT): { data?: CouponInput; error?: string } {
  const code = str(fd, "code").toUpperCase();
  if (!code) return { error: t("actions.couponCodeMissing") };
  if (!COUPON_CODE_RE.test(code)) return { error: t("actions.couponCodeInvalid") };

  const type = str(fd, "type");
  let percentOff: number | null = null;
  let amountOffCents: number | null = null;
  if (type === "amount") {
    const cents = parsePriceToCents(str(fd, "amountOff"));
    if (cents === null || cents <= 0) return { error: t("actions.couponAmountRange") };
    amountOffCents = cents;
  } else {
    const pRaw = str(fd, "percentOff");
    const p = intOrNull(pRaw);
    if (p === null || p < 1 || p > 100) return { error: t("actions.couponPercentRange") };
    percentOff = p;
  }

  const minCents = parsePriceToCents(str(fd, "minOrder") || "0");
  const minOrderCents = minCents === null ? 0 : minCents;

  const maxUses = intOrNull(str(fd, "maxUses"));

  let validUntil: Date | null = null;
  const validRaw = str(fd, "validUntil");
  if (validRaw) {
    const d = new Date(`${validRaw}T23:59:59`);
    if (Number.isNaN(d.getTime())) return { error: t("actions.invalidDate") };
    validUntil = d;
  }

  return {
    data: { code, percentOff, amountOffCents, minOrderCents, maxUses, validUntil, active: fd.get("active") === "on" },
  };
}

export async function createCoupon(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("coupons");
  const t = await getT("adminx");
  const parsed = readCouponInput(fd, t);
  if (!parsed.data) return fail(parsed.error ?? t("actions.invalidInput"));
  const exists = await db.coupon.findUnique({ where: { code: parsed.data.code }, select: { id: true } });
  if (exists) return fail(t("actions.couponCodeExists", { code: parsed.data.code }));
  await db.coupon.create({ data: parsed.data });
  revalidateAdmin();
  return done(t("actions.couponCreated"));
}

export async function updateCoupon(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("coupons");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const current = await db.coupon.findUnique({ where: { id }, select: { id: true } });
  if (!current) return fail(t("actions.couponNotFound"));
  const parsed = readCouponInput(fd, t);
  if (!parsed.data) return fail(parsed.error ?? t("actions.invalidInput"));
  const clash = await db.coupon.findUnique({ where: { code: parsed.data.code }, select: { id: true } });
  if (clash && clash.id !== id) return fail(t("actions.couponCodeExists", { code: parsed.data.code }));
  await db.coupon.update({ where: { id }, data: parsed.data });
  revalidateAdmin();
  return done(t("actions.couponSaved"));
}

export async function toggleCoupon(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("coupons");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const coupon = await db.coupon.findUnique({ where: { id }, select: { active: true } });
  if (!coupon) return fail(t("actions.couponNotFound"));
  const updated = await db.coupon.update({ where: { id }, data: { active: !coupon.active }, select: { active: true } });
  revalidateAdmin();
  return done(updated.active ? t("actions.couponActivated") : t("actions.couponDeactivated"));
}

export async function deleteCoupon(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("coupons");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const res = await db.coupon.deleteMany({ where: { id } });
  if (res.count === 0) return fail(t("actions.couponNotFound"));
  revalidateAdmin();
  return done(t("actions.couponDeleted"));
}

/* ───────────── Einstellungen ───────────── */

function localizedJson(fd: FormData, prefix: string): string {
  const obj: Record<string, string> = {};
  for (const l of LOCALES) obj[l] = str(fd, `${prefix}_${l}`);
  return JSON.stringify(obj);
}

function eurFieldToCents(raw: string): number {
  const cents = parsePriceToCents(raw || "0");
  return cents === null ? 0 : cents;
}

export async function saveSettings(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("settings");
  const t = await getT("adminx");

  const discordInvite = str(fd, "discordInvite");
  if (discordInvite && !/^https:\/\/\S+$/.test(discordInvite)) return fail(t("actions.invalidInput"));

  const guildId = str(fd, "discordGuildId");
  const roleId = str(fd, "discordVerifyRoleId");
  if (guildId && !/^\d{5,25}$/.test(guildId)) return fail(t("actions.invalidInput"));
  if (roleId && !/^\d{5,25}$/.test(roleId)) return fail(t("actions.invalidInput"));

  const lowStockRaw = str(fd, "lowStockThreshold") || "3";
  if (!/^\d{1,5}$/.test(lowStockRaw)) return fail(t("actions.invalidNumber"));

  // Akzentfarben (Hex). Leeres Feld → Standardfarbe; ungültige Eingabe → Fehler.
  const accent1 = normalizeHex(str(fd, "themeAccent") || "#3b82f6");
  const accent2 = normalizeHex(str(fd, "themeAccent2") || "#22d3ee");
  if (!accent1 || !accent2) return fail(t("actions.invalidInput"));

  // Kundenstufen (parallele Arrays tier_name[], tier_min[], tier_pct[]).
  const names = fd.getAll("tier_name").map((v) => String(v).trim());
  const mins = fd.getAll("tier_min").map((v) => String(v).trim());
  const pcts = fd.getAll("tier_pct").map((v) => String(v).trim());
  const tiers: { name: string; minSpentCents: number; percentOff: number }[] = [];
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    if (!name) continue;
    const minSpentCents = eurFieldToCents(mins[i] ?? "0");
    const pct = intOrNull(pcts[i] ?? "0") ?? 0;
    if (pct < 0 || pct > 100) return fail(t("actions.invalidNumber"));
    tiers.push({ name: name.slice(0, 40), minSpentCents, percentOff: pct });
  }
  tiers.sort((a, b) => a.minSpentCents - b.minSpentCents);

  await Promise.all([
    setSetting(SETTING_KEYS.bannerEnabled, fd.get("bannerEnabled") === "on" ? "1" : "0"),
    setSetting(SETTING_KEYS.bannerText, localizedJson(fd, "bannerText")),
    setSetting(SETTING_KEYS.heroSubtitle, localizedJson(fd, "heroSubtitle")),
    setSetting(SETTING_KEYS.discordInvite, discordInvite),
    setSetting(SETTING_KEYS.discordLoginEnabled, fd.get("discordLoginEnabled") === "on" ? "1" : "0"),
    setSetting(SETTING_KEYS.discordGuildId, guildId),
    setSetting(SETTING_KEYS.discordVerifyRoleId, roleId),
    setSetting(SETTING_KEYS.guestCheckout, fd.get("guestCheckout") === "on" ? "1" : "0"),
    setSetting(SETTING_KEYS.referralRewardCents, String(eurFieldToCents(str(fd, "referralReward")))),
    setSetting(SETTING_KEYS.referralFriendCents, String(eurFieldToCents(str(fd, "referralFriend")))),
    setSetting(SETTING_KEYS.lowStockThreshold, String(parseInt(lowStockRaw, 10))),
    setSetting(SETTING_KEYS.themeAccent, accent1),
    setSetting(SETTING_KEYS.themeAccent2, accent2),
    setSetting(SETTING_KEYS.tierThresholds, JSON.stringify(tiers)),
  ]);

  revalidateAdmin();
  revalidateShop();
  return done(t("actions.settingsSaved"));
}

/* ───────────── Rechtstexte (Pages) ───────────── */

const LEGAL_SLUGS = ["impressum", "datenschutz", "agb", "widerruf"] as const;

export async function savePage(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("pages");
  const t = await getT("adminx");
  const slug = str(fd, "slug");
  const locale = str(fd, "locale");
  if (!(LEGAL_SLUGS as readonly string[]).includes(slug)) return fail(t("actions.invalidSlug"));
  if (!isLocale(locale)) return fail(t("actions.invalidLocale"));
  const title = str(fd, "title");
  if (!title) return fail(t("actions.titleMissing"));
  if (title.length > 200) return fail(t("actions.titleMissing"));
  const content = typeof fd.get("content") === "string" ? (fd.get("content") as string) : "";
  if (content.length > 50000) return fail(t("actions.invalidInput"));

  await db.page.upsert({
    where: { slug_locale: { slug, locale } },
    create: { slug, locale, title, content },
    update: { title, content },
  });
  revalidateAdmin();
  revalidatePath(`/${slug}`, "layout");
  return done(t("actions.pageSaved"));
}

/* ───────────── FAQ ───────────── */

function readFaqInput(fd: FormData, t: AdminxT): { data?: { locale: string; question: string; answer: string; sortOrder: number }; error?: string } {
  const locale = str(fd, "locale");
  if (!isLocale(locale)) return { error: t("actions.invalidLocale") };
  const question = str(fd, "question");
  if (!question) return { error: t("actions.questionMissing") };
  if (question.length > 300) return { error: t("actions.questionMissing") };
  const answer = typeof fd.get("answer") === "string" ? (fd.get("answer") as string).trim() : "";
  if (!answer) return { error: t("actions.answerMissing") };
  if (answer.length > 5000) return { error: t("actions.answerMissing") };
  const sortOrder = intOrNull(str(fd, "sortOrder") || "0") ?? 0;
  return { data: { locale, question, answer, sortOrder } };
}

export async function createFaq(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("pages");
  const t = await getT("adminx");
  const parsed = readFaqInput(fd, t);
  if (!parsed.data) return fail(parsed.error ?? t("actions.invalidInput"));
  await db.faqItem.create({ data: parsed.data });
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.faqAdded"));
}

export async function updateFaq(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("pages");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const current = await db.faqItem.findUnique({ where: { id }, select: { id: true } });
  if (!current) return fail(t("actions.faqNotFound"));
  const parsed = readFaqInput(fd, t);
  if (!parsed.data) return fail(parsed.error ?? t("actions.invalidInput"));
  await db.faqItem.update({ where: { id }, data: parsed.data });
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.faqSaved"));
}

export async function deleteFaq(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("pages");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const res = await db.faqItem.deleteMany({ where: { id } });
  if (res.count === 0) return fail(t("actions.faqNotFound"));
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.faqDeleted"));
}

/* ───────────── Bewertungen ───────────── */

export async function setReviewApproved(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("reviews");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const approved = str(fd, "approved") === "true";
  const review = await db.review.findUnique({ where: { id }, select: { id: true } });
  if (!review) return fail(t("actions.reviewNotFound"));
  await db.review.update({ where: { id }, data: { approved } });
  revalidateAdmin();
  revalidateShop();
  return done(approved ? t("actions.reviewApproved") : t("actions.reviewUnapproved"));
}

export async function deleteReview(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("reviews");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const res = await db.review.deleteMany({ where: { id } });
  if (res.count === 0) return fail(t("actions.reviewNotFound"));
  revalidateAdmin();
  revalidateShop();
  return done(t("actions.reviewDeleted"));
}

/* ───────────── Support-Tickets ───────────── */

const TICKET_REPLY_MAX = 5000;

export async function replyTicket(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const staff = await requirePermission("tickets");
  const t = await getT("adminx");
  const ticketId = str(fd, "ticketId");
  const body = typeof fd.get("body") === "string" ? (fd.get("body") as string).trim() : "";
  if (!body) return fail(t("actions.replyEmpty"));
  if (body.length > TICKET_REPLY_MAX) return fail(t("actions.replyTooLong", { max: TICKET_REPLY_MAX }));
  const ticket = await db.ticket.findUnique({ where: { id: ticketId }, select: { id: true } });
  if (!ticket) return fail(t("actions.ticketNotFound"));
  await db.$transaction([
    db.ticketMessage.create({ data: { ticketId, authorId: staff.id, isStaff: true, body } }),
    db.ticket.update({ where: { id: ticketId }, data: { status: "ANSWERED" } }),
  ]);
  revalidateAdmin();
  revalidatePath("/account", "layout");
  return done(t("actions.replySent"));
}

export async function setTicketStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("tickets");
  const t = await getT("adminx");
  const id = str(fd, "ticketId");
  const status = str(fd, "status");
  if (status !== "OPEN" && status !== "CLOSED") return fail(t("actions.invalidInput"));
  const ticket = await db.ticket.findUnique({ where: { id }, select: { id: true } });
  if (!ticket) return fail(t("actions.ticketNotFound"));
  await db.ticket.update({ where: { id }, data: { status } });
  revalidateAdmin();
  revalidatePath("/account", "layout");
  return done(status === "CLOSED" ? t("actions.ticketClosed") : t("actions.ticketReopened"));
}

/* ───────────── Team & Rechte ───────────── */

export async function setStaffAccess(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const t = await getT("adminx");
  const id = str(fd, "id");
  const role = str(fd, "role");
  if (role !== "USER" && role !== "STAFF" && role !== "ADMIN") return fail(t("actions.invalidRole"));
  if (id === admin.id) return fail(t("actions.cannotChangeSelf"));
  const user = await db.user.findUnique({ where: { id }, select: { id: true } });
  if (!user) return fail(t("actions.userNotFound"));

  // Rechte nur für STAFF relevant; bei USER/ADMIN auf leeres Array setzen.
  let permissions = "[]";
  if (role === "STAFF") {
    const chosen = fd.getAll("perm").map((v) => String(v)).filter((p): p is Permission => (PERMISSIONS as readonly string[]).includes(p));
    permissions = serializePermissions(chosen);
  }
  await db.user.update({ where: { id }, data: { role, permissions } });
  revalidateAdmin();
  return done(t("actions.roleSaved"));
}

/* ───────────── Guthaben ───────────── */

export async function adjustUserBalance(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePermission("users");
  const t = await getT("adminx");
  const id = str(fd, "id");
  const amountCents = parseSignedPriceToCents(str(fd, "amount"));
  if (amountCents === null) return fail(t("actions.invalidAmount"));
  if (amountCents === 0) return fail(t("actions.amountZero"));
  const note = str(fd, "note").slice(0, 300) || null;
  const user = await db.user.findUnique({ where: { id }, select: { id: true } });
  if (!user) return fail(t("actions.userNotFound"));
  await db.$transaction([
    db.balanceTransaction.create({ data: { userId: id, amountCents, type: "ADMIN", note } }),
    db.user.update({ where: { id }, data: { balanceCents: { increment: amountCents } } }),
  ]);
  revalidateAdmin();
  revalidatePath("/account", "layout");
  return done(t("actions.balanceAdjusted"));
}
