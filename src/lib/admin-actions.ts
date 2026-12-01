"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { DURATIONS, durationLabel, type DurationCode } from "@/lib/durations";

// Server Actions des Admin-Panels. Jede Action prüft zuerst requireAdmin().

export type ActionState = { ok: boolean; message: string } | null;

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

function readProductInput(fd: FormData): { data?: ProductInput; error?: string } {
  const category = str(fd, "category");
  const title = str(fd, "title");
  const subtitle = str(fd, "subtitle");
  const color = str(fd, "color") || "#3b82f6";
  const badge = str(fd, "badge");
  const featuresRaw = typeof fd.get("features") === "string" ? (fd.get("features") as string) : "";
  const sortRaw = str(fd, "sortOrder") || "0";

  if (!category) return { error: "Bitte eine Kategorie angeben." };
  if (category.length > 60) return { error: "Die Kategorie darf höchstens 60 Zeichen lang sein." };
  if (!title) return { error: "Bitte einen Titel angeben." };
  if (title.length > 120) return { error: "Der Titel darf höchstens 120 Zeichen lang sein." };
  if (subtitle.length > 240) return { error: "Der Untertitel darf höchstens 240 Zeichen lang sein." };

  if (!HEX_RE.test(color)) return { error: "Ungültige Farbe. Erwartet wird z. B. #3b82f6." };
  if (badge.length > 30) return { error: "Das Badge darf höchstens 30 Zeichen lang sein." };

  if (!/^-?\d{1,6}$/.test(sortRaw)) return { error: "Die Sortierung muss eine ganze Zahl sein." };
  const sortOrder = parseInt(sortRaw, 10);

  const features = featuresRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (features.length > 30) return { error: "Höchstens 30 Features erlaubt." };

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
function readVariantInput(fd: FormData): { data?: VariantInput[]; error?: string } {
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
    if (priceCents === null) return { error: `Ungültiger Preis für „${label}“. Beispiel: 12,99` };
    if (priceCents < 50) {
      return { error: `Der Preis für „${label}“ muss mindestens 0,50 € betragen (Stripe-Minimum).` };
    }
    out.push({ duration, offered, priceCents, active });
  }
  if (!out.some((v) => v.offered)) return { error: "Bitte mindestens eine Laufzeit anbieten." };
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
  inputs: VariantInput[]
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
  const id = str(fd, "id").toLowerCase();
  if (!id) return fail("Bitte eine ID (Slug) angeben.");
  if (id.length > 60 || !SLUG_RE.test(id)) {
    return fail("Ungültige ID. Erlaubt sind Kleinbuchstaben, Ziffern und Bindestriche (z. B. mc-full).");
  }
  const parsed = readProductInput(fd);
  if (!parsed.data) return fail(parsed.error ?? "Ungültige Eingabe.");
  const variants = readVariantInput(fd);
  if (!variants.data) return fail(variants.error ?? "Ungültige Laufzeiten.");

  const exists = await db.product.findUnique({ where: { id }, select: { id: true } });
  if (exists) return fail(`Ein Produkt mit der ID „${id}“ existiert bereits.`);

  const productData = parsed.data;
  const variantData = variants.data;
  await db.$transaction(async (tx) => {
    await tx.product.create({ data: { id, ...productData } });
    await saveVariants(tx, id, variantData);
  });
  revalidateAdmin();
  revalidateShop();
  redirect(`/admin/products/${encodeURIComponent(id)}?created=1`);
}

export async function updateProduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = str(fd, "id");
  const parsed = readProductInput(fd);
  if (!parsed.data) return fail(parsed.error ?? "Ungültige Eingabe.");
  const variants = readVariantInput(fd);
  if (!variants.data) return fail(variants.error ?? "Ungültige Laufzeiten.");

  const exists = await db.product.findUnique({ where: { id }, select: { id: true } });
  if (!exists) return fail("Produkt nicht gefunden.");

  const productData = parsed.data;
  const variantData = variants.data;
  const keptInactive = await db.$transaction(async (tx) => {
    await tx.product.update({ where: { id }, data: productData });
    return saveVariants(tx, id, variantData);
  });
  revalidateAdmin();
  revalidateShop();
  if (keptInactive.length > 0) {
    return done(
      `Änderungen gespeichert. ${keptInactive.join(", ")}: nicht gelöscht, sondern deaktiviert, ` +
        "weil bereits Keys oder Bestellungen zu dieser Laufzeit existieren."
    );
  }
  return done("Änderungen gespeichert.");
}

export async function toggleProductActive(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = str(fd, "id");
  const product = await db.product.findUnique({ where: { id }, select: { active: true } });
  if (!product) return fail("Produkt nicht gefunden.");
  const updated = await db.product.update({
    where: { id },
    data: { active: !product.active },
    select: { active: true },
  });
  revalidateAdmin();
  revalidateShop();
  return done(updated.active ? "Aktiviert." : "Deaktiviert.");
}

export async function deleteProduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = str(fd, "id");
  const product = await db.product.findUnique({
    where: { id },
    select: { id: true, _count: { select: { orderItems: true } } },
  });
  if (!product) return fail("Produkt nicht gefunden.");
  if (product._count.orderItems > 0) {
    return fail(
      `Löschen nicht möglich: Das Produkt wurde bereits ${product._count.orderItems}× verkauft. ` +
        "Deaktiviere es stattdessen, dann verschwindet es aus dem Shop."
    );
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
  const productId = str(fd, "productId");
  const variantId = str(fd, "variantId");
  const raw = typeof fd.get("keys") === "string" ? (fd.get("keys") as string) : "";

  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) return fail("Produkt nicht gefunden.");
  if (!variantId) return fail("Bitte eine Laufzeit auswählen.");
  const variant = await db.productVariant.findUnique({
    where: { id: variantId },
    select: { productId: true, duration: true },
  });
  if (!variant || variant.productId !== productId) return fail("Ungültige Laufzeit für dieses Produkt.");

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return fail("Bitte mindestens einen Key eingeben (ein Key pro Zeile).");
  if (lines.length > 5000) return fail("Höchstens 5000 Keys pro Durchgang.");
  if (lines.some((l) => l.length > 2000)) return fail("Ein Key darf höchstens 2000 Zeichen lang sein.");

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

  const addedTxt = `${fresh.length} ${fresh.length === 1 ? "Key" : "Keys"} für „${durationLabel(variant.duration)}“ hinzugefügt`;
  const skippedTxt = skipped > 0 ? `, ${skipped} ${skipped === 1 ? "Duplikat" : "Duplikate"} übersprungen` : "";
  return { ok: fresh.length > 0, message: `${addedTxt}${skippedTxt}.` };
}

export async function deleteKey(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = str(fd, "id");
  // Nur verfügbare (nicht gelieferte) Keys dürfen gelöscht werden.
  const res = await db.licenseKey.deleteMany({ where: { id, orderItemId: null } });
  if (res.count === 0) return fail("Key nicht gefunden oder bereits ausgeliefert.");
  revalidateAdmin();
  revalidateShop();
  return done("Key gelöscht.");
}

/* ───────────── Bestellungen ───────────── */

export async function setOrderStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = str(fd, "id");
  const status = str(fd, "status");
  if (status !== "PAID" && status !== "REFUNDED") return fail("Ungültiger Status.");
  const order = await db.order.findUnique({ where: { id }, select: { status: true } });
  if (!order) return fail("Bestellung nicht gefunden.");
  if (order.status === status) return done("Status ist bereits gesetzt.");
  await db.order.update({ where: { id }, data: { status } });
  revalidateAdmin();
  revalidatePath("/account", "layout");
  return done(status === "REFUNDED" ? "Bestellung als erstattet markiert." : "Bestellung wieder als bezahlt markiert.");
}

/* ───────────── Benutzer ───────────── */

export async function setUserRole(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const role = str(fd, "role");
  if (role !== "USER" && role !== "ADMIN") return fail("Ungültige Rolle.");
  if (id === admin.id && role !== "ADMIN") {
    return fail("Du kannst dir die Admin-Rolle nicht selbst entziehen.");
  }
  const user = await db.user.findUnique({ where: { id }, select: { role: true } });
  if (!user) return fail("Benutzer nicht gefunden.");
  await db.user.update({ where: { id }, data: { role } });
  revalidateAdmin();
  return done(role === "ADMIN" ? "Benutzer ist jetzt Admin." : "Admin-Rolle entzogen.");
}

export async function setUserBanned(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const banned = str(fd, "banned") === "true";
  if (id === admin.id && banned) return fail("Du kannst dich nicht selbst sperren.");
  const user = await db.user.findUnique({ where: { id }, select: { id: true } });
  if (!user) return fail("Benutzer nicht gefunden.");
  await db.user.update({ where: { id }, data: { banned } });
  revalidateAdmin();
  return done(banned ? "Benutzer gesperrt." : "Sperre aufgehoben.");
}
