"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { DURATIONS, type DurationCode } from "@/lib/durations";
import { getDurationLabel, getT } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translate";
import type { Messages } from "@/lib/i18n/messages";

// Server Actions des Admin-Panels. Jede Action prüft zuerst requireAdmin().

export type ActionState = { ok: boolean; message: string } | null;

type AdminT = Translator<Messages["admin"]>;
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
  active: boolean;
  sortOrder: number;
};

function readProductInput(fd: FormData, t: AdminT): { data?: ProductInput; error?: string } {
  const category = str(fd, "category");
  const title = str(fd, "title");
  const subtitle = str(fd, "subtitle");
  const color = str(fd, "color") || "#3b82f6";
  const badge = str(fd, "badge");
  const featuresRaw = typeof fd.get("features") === "string" ? (fd.get("features") as string) : "";
  const sortRaw = str(fd, "sortOrder") || "0";

  if (!category) return { error: t("actions.categoryMissing") };
  if (category.length > 60) return { error: t("actions.categoryTooLong", { max: 60 }) };
  if (!title) return { error: t("actions.titleMissing") };
  if (title.length > 120) return { error: t("actions.titleTooLong", { max: 120 }) };
  if (subtitle.length > 240) return { error: t("actions.subtitleTooLong", { max: 240 }) };

  if (!HEX_RE.test(color)) return { error: t("actions.invalidColor") };
  if (badge.length > 30) return { error: t("actions.badgeTooLong", { max: 30 }) };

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
      out.push({ duration, offered, priceCents: 0, active: false });
      continue;
    }
    const label = durationLabel(duration);
    const priceCents = parsePriceToCents(str(fd, `variant_${duration}_price`));
    if (priceCents === null) return { error: t("actions.invalidPrice", { duration: label }) };
    if (priceCents < 50) {
      return { error: t("actions.priceTooLow", { duration: label }) };
    }
    out.push({ duration, offered, priceCents, active });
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
        create: { productId, duration: input.duration, priceCents: input.priceCents, active: input.active },
        update: { priceCents: input.priceCents, active: input.active },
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
  await requireAdmin();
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
  await requireAdmin();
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
  await requireAdmin();
  const t = await getT("admin");
  const id = str(fd, "id");
  const product = await db.product.findUnique({ where: { id }, select: { active: true } });
  if (!product) return fail(t("actions.productNotFound"));
  const updated = await db.product.update({
    where: { id },
    data: { active: !product.active },
    select: { active: true },
  });
  revalidateAdmin();
  revalidateShop();
  return done(updated.active ? t("actions.activated") : t("actions.deactivated"));
}

export async function deleteProduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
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
  await requireAdmin();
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
  }
  revalidateAdmin();
  revalidateShop();

  const addedTxt = t("actions.keysAdded", { count: fresh.length, duration: durationLabel(variant.duration) });
  const skippedTxt = skipped > 0 ? t("actions.duplicatesSkipped", { count: skipped }) : "";
  return { ok: fresh.length > 0, message: `${addedTxt}${skippedTxt}.` };
}

export async function deleteKey(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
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
  await requireAdmin();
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
  const admin = await requireAdmin();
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
