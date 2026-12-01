"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import {
  endSession,
  getCurrentUser,
  hashPassword,
  isBootstrapAdmin,
  startSession,
  verifyPassword,
} from "./auth";

// Server Actions für Login, Registrierung, Logout und Kontoeinstellungen.
// Alle Formulare nutzen useFormState: (prevState, formData) => neuer State.

export type FormState = {
  ok?: boolean;
  error?: string;
  message?: string;
};

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 72; // bcrypt wertet nur die ersten 72 Bytes aus
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Hilfsfunktionen (nicht exportiert) ----------

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Nur relative Pfade innerhalb der Seite erlauben (Schutz vor Open Redirects). */
function safeNext(raw: string): string {
  const next = raw.trim();
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/account";
  if (next.startsWith("/login") || next.startsWith("/register") || next.startsWith("/logout")) {
    return "/account";
  }
  return next;
}

// Einfaches In-Memory-Rate-Limit: max. 10 Login-Versuche pro E-Mail in 15 Minuten.
// Liegt auf globalThis, damit es Hot-Reloads im Dev-Modus übersteht.
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
type Attempt = { count: number; resetAt: number };
const globalForRate = globalThis as unknown as { __wmLoginAttempts?: Map<string, Attempt> };
const loginAttempts: Map<string, Attempt> =
  globalForRate.__wmLoginAttempts ?? (globalForRate.__wmLoginAttempts = new Map());

function registerAttempt(email: string): boolean {
  const now = Date.now();
  // Abgelaufene Einträge gelegentlich aufräumen, damit die Map nicht wächst.
  if (loginAttempts.size > 5000) {
    loginAttempts.forEach((v, k) => {
      if (v.resetAt <= now) loginAttempts.delete(k);
    });
  }
  const entry = loginAttempts.get(email);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(email, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= RATE_LIMIT_MAX;
}

// Dummy-Hash, damit unbekannte E-Mails ähnlich lange dauern wie falsche Passwörter.
let dummyHash: Promise<string> | null = null;
function getDummyHash(): Promise<string> {
  if (!dummyHash) dummyHash = hashPassword("wm-dummy-password-for-timing");
  return dummyHash;
}

// ---------- Actions ----------

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = normalizeEmail(str(formData, "email"));
  const password = str(formData, "password");
  const next = safeNext(str(formData, "next"));

  if (!email || !password) {
    return { error: "Bitte E-Mail und Passwort eingeben." };
  }

  if (!registerAttempt(email)) {
    return { error: "Zu viele Anmeldeversuche. Bitte versuche es in 15 Minuten erneut." };
  }

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    await verifyPassword(password, await getDummyHash());
    return { error: "E-Mail oder Passwort falsch." };
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return { error: "E-Mail oder Passwort falsch." };
  }

  if (user.banned) {
    return { error: "Dieses Konto ist gesperrt." };
  }

  loginAttempts.delete(email);
  await startSession(user);
  redirect(next);
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = normalizeEmail(str(formData, "email"));
  const name = str(formData, "name").trim().slice(0, 60);
  const password = str(formData, "password");
  const confirm = str(formData, "confirm");
  const next = safeNext(str(formData, "next"));

  if (!email || !EMAIL_RE.test(email) || email.length > 254) {
    return { error: "Bitte gib eine gültige E-Mail-Adresse ein." };
  }
  if (password.length < MIN_PASSWORD) {
    return { error: `Das Passwort muss mindestens ${MIN_PASSWORD} Zeichen lang sein.` };
  }
  if (password.length > MAX_PASSWORD) {
    return { error: `Das Passwort darf höchstens ${MAX_PASSWORD} Zeichen lang sein.` };
  }
  if (password !== confirm) {
    return { error: "Die Passwörter stimmen nicht überein." };
  }

  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return { error: "Zu dieser E-Mail-Adresse existiert bereits ein Konto. Bitte melde dich an." };
  }

  let user;
  try {
    user = await db.user.create({
      data: {
        email,
        name: name || null,
        passwordHash: await hashPassword(password),
        role: isBootstrapAdmin(email) ? "ADMIN" : "USER",
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "Zu dieser E-Mail-Adresse existiert bereits ein Konto. Bitte melde dich an." };
    }
    console.error("[register] Fehler:", err);
    return { error: "Registrierung fehlgeschlagen. Bitte versuche es später erneut." };
  }

  await startSession(user);
  redirect(next);
}

export async function logoutAction(): Promise<void> {
  endSession();
  redirect("/");
}

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Fsettings");

  const name = str(formData, "name").trim();
  if (name.length > 60) {
    return { error: "Der Anzeigename darf höchstens 60 Zeichen lang sein." };
  }

  await db.user.update({ where: { id: user.id }, data: { name: name || null } });
  revalidatePath("/account", "layout");
  return { ok: true, message: "Anzeigename gespeichert." };
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Fsettings");

  const current = str(formData, "current");
  const password = str(formData, "password");
  const confirm = str(formData, "confirm");

  if (!current) {
    return { error: "Bitte gib dein aktuelles Passwort ein." };
  }
  if (!(await verifyPassword(current, user.passwordHash))) {
    return { error: "Das aktuelle Passwort ist falsch." };
  }
  if (password.length < MIN_PASSWORD) {
    return { error: `Das neue Passwort muss mindestens ${MIN_PASSWORD} Zeichen lang sein.` };
  }
  if (password.length > MAX_PASSWORD) {
    return { error: `Das neue Passwort darf höchstens ${MAX_PASSWORD} Zeichen lang sein.` };
  }
  if (password !== confirm) {
    return { error: "Die neuen Passwörter stimmen nicht überein." };
  }
  if (password === current) {
    return { error: "Das neue Passwort muss sich vom aktuellen unterscheiden." };
  }

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(password) },
  });
  return { ok: true, message: "Passwort geändert." };
}
