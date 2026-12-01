import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getLocale, getT } from "@/lib/i18n/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Benachrichtigung anfordern, wenn ein (ausverkauftes) Produkt wieder verfügbar ist:
//   POST { productId, variantId?, email }
// Legt eine RestockSubscription an. Die Benachrichtigung selbst versendet lib/restock.ts,
// sobald wieder Keys vorhanden sind (vom Admin beim Nachfüllen ausgelöst).
// Leichtes Rate-Limit pro IP, damit niemand die Tabelle/den Mailversand missbraucht.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const RATE_MAX = 10;
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 Minuten
const globalForRate = globalThis as unknown as {
  __wmRestockRate?: Map<string, { count: number; resetAt: number }>;
};
const rate: Map<string, { count: number; resetAt: number }> =
  globalForRate.__wmRestockRate ?? (globalForRate.__wmRestockRate = new Map());

function allow(ip: string): boolean {
  const now = Date.now();
  const entry = rate.get(ip);
  if (!entry || entry.resetAt < now) {
    rate.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX) return false;
  entry.count += 1;
  return true;
}

export async function POST(req: NextRequest) {
  const [user, locale, t] = await Promise.all([getCurrentUser(), getLocale(), getT("shop")]);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allow(ip)) {
    return NextResponse.json({ error: t("checkout.failed") }, { status: 429 });
  }

  let productId = "";
  let variantId: string | null = null;
  let email = "";
  try {
    const body = await req.json();
    productId = String(body?.productId ?? "").trim();
    const v = String(body?.variantId ?? "").trim();
    variantId = v || null;
    email = String(body?.email ?? "").trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: t("checkout.invalidRequest") }, { status: 400 });
  }

  // Eingeloggte Nutzer dürfen ihre Konto-E-Mail nehmen, falls keine angegeben wurde.
  if (!email && user) email = user.email.toLowerCase();
  if (!productId || !email || email.length > 254 || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: t("checkout.invalidRequest") }, { status: 400 });
  }

  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) {
    return NextResponse.json({ error: t("checkout.unavailable") }, { status: 404 });
  }
  if (variantId) {
    const variant = await db.productVariant.findFirst({
      where: { id: variantId, productId },
      select: { id: true },
    });
    if (!variant) {
      return NextResponse.json({ error: t("checkout.unavailable") }, { status: 404 });
    }
  }

  // Doppelte, noch offene Abos für dieselbe E-Mail/Produkt/Variante vermeiden.
  const existing = await db.restockSubscription.findFirst({
    where: { email, productId, variantId, notifiedAt: null },
    select: { id: true },
  });
  if (!existing) {
    await db.restockSubscription.create({
      data: { email, productId, variantId, userId: user?.id ?? null, locale },
    });
  }

  return NextResponse.json({ ok: true });
}
