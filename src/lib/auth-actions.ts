"use server";

import { cookies } from "next/headers";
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
import { recordReferralSignup } from "./referral";
import { getLocale, getT } from "./i18n/server";
import { appUrl, brandedEmail, sendMail } from "./mailer";
import { createAuthToken, consumeAuthToken } from "./auth-tokens";
import { randomBytes } from "node:crypto";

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
  const t = await getT("auth");

  if (!email || !password) {
    return { error: t("errors.missingCredentials") };
  }

  if (!registerAttempt(email)) {
    return { error: t("errors.tooManyAttempts") };
  }

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    await verifyPassword(password, await getDummyHash());
    return { error: t("errors.invalidCredentials") };
  }

  // [DISCORD] Reine Discord-Konten haben (noch) kein Passwort → kein Passwort-Login möglich.
  if (!user.passwordHash) {
    return { error: t("errors.invalidCredentials") };
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return { error: t("errors.invalidCredentials") };
  }

  if (user.banned) {
    return { error: t("errors.banned") };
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
  const t = await getT("auth");

  if (!email || !EMAIL_RE.test(email) || email.length > 254) {
    return { error: t("errors.invalidEmail") };
  }
  if (password.length < MIN_PASSWORD) {
    return { error: t("errors.passwordTooShort", { min: MIN_PASSWORD }) };
  }
  if (password.length > MAX_PASSWORD) {
    return { error: t("errors.passwordTooLong", { max: MAX_PASSWORD }) };
  }
  if (password !== confirm) {
    return { error: t("errors.passwordMismatch") };
  }

  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return { error: t("errors.emailTaken") };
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
      return { error: t("errors.emailTaken") };
    }
    console.error("[register] Fehler:", err);
    return { error: t("errors.registerFailed") };
  }

  // Bestätigungs-Mail verschicken – nicht blockierend: unbestätigte User dürfen sich einloggen,
  // der VerifyBanner erinnert sie an die Bestätigung.
  await sendVerificationEmail(user.id, user.email);

  // Empfehlung: Code aus dem Formular (?ref= auf /register) oder aus dem Cookie "wm_ref".
  const refCode = (str(formData, "ref") || cookies().get("wm_ref")?.value || "").trim().slice(0, 32);
  if (refCode) {
    try {
      await recordReferralSignup(user.id, refCode);
    } catch (err) {
      console.error("[register] Empfehlung konnte nicht gespeichert werden:", err);
    }
    cookies().delete("wm_ref");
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

  const t = await getT("account");
  const name = str(formData, "name").trim();
  if (name.length > 60) {
    return { error: t("messages.nameTooLong", { max: 60 }) };
  }

  await db.user.update({ where: { id: user.id }, data: { name: name || null } });
  revalidatePath("/account", "layout");
  return { ok: true, message: t("messages.nameSaved") };
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Fsettings");

  const current = str(formData, "current");
  const password = str(formData, "password");
  const confirm = str(formData, "confirm");
  const t = await getT("account");

  if (!current) {
    return { error: t("messages.currentMissing") };
  }
  if (!user.passwordHash || !(await verifyPassword(current, user.passwordHash))) {
    return { error: t("messages.currentWrong") };
  }
  if (password.length < MIN_PASSWORD) {
    return { error: t("messages.newTooShort", { min: MIN_PASSWORD }) };
  }
  if (password.length > MAX_PASSWORD) {
    return { error: t("messages.newTooLong", { max: MAX_PASSWORD }) };
  }
  if (password !== confirm) {
    return { error: t("messages.newMismatch") };
  }
  if (password === current) {
    return { error: t("messages.newSame") };
  }

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(password) },
  });
  return { ok: true, message: t("messages.passwordChanged") };
}

// ---------- Erweiterung: Discord, E-Mail-Bestätigung, Passwort-Reset ----------

/** Erzeugt einen eindeutigen 8-stelligen Empfehlungscode (A–Z, 2–9, ohne verwechselbare Zeichen). */
export async function generateReferralCode(): Promise<string> {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // ohne 0/O/1/I
  for (let attempt = 0; attempt < 10; attempt++) {
    const bytes = randomBytes(8);
    let code = "";
    for (let i = 0; i < 8; i++) code += alphabet[bytes[i] % alphabet.length];
    const exists = await db.user.findUnique({ where: { referralCode: code }, select: { id: true } });
    if (!exists) return code;
  }
  // Extrem unwahrscheinlicher Fallback.
  return randomBytes(6).toString("hex").slice(0, 8).toUpperCase();
}

/** Baut eine absolute App-URL aus einem Pfad. */
function fullUrl(path: string): string {
  return `${appUrl()}${path}`;
}

/** Verschickt eine Bestätigungs-Mail mit Einmal-Link an /verify. Schlägt nie durch (best-effort). */
async function sendVerificationEmail(userId: string, email: string): Promise<void> {
  try {
    const [t, locale] = await Promise.all([getT("social"), getLocale()]);
    const raw = await createAuthToken(userId, "VERIFY_EMAIL");
    const link = fullUrl(`/verify?token=${raw}`);
    const html = brandedEmail({
      heading: t("mail.verify.heading"),
      bodyHtml: `<p>${t("mail.verify.intro")}</p>
        <p style="margin:24px 0"><a href="${link}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${t("mail.verify.button")}</a></p>
        <p style="font-size:13px;color:#7a8aa8">${t("mail.verify.fallback")}<br><a href="${link}" style="color:#60a5fa">${link}</a></p>
        <p style="font-size:13px;color:#7a8aa8">${t("mail.verify.expiry")}</p>`,
      locale,
    });
    await sendMail({ to: email, subject: t("mail.verify.subject"), html });
  } catch (err) {
    console.warn("[verify] Bestätigungs-Mail konnte nicht gesendet werden:", err);
  }
}

// In-Memory-Rate-Limit für Reset-Anfragen (gleiches Muster wie beim Login):
// max. 5 Anfragen pro E-Mail in 15 Minuten, damit niemand das Mail-Versenden missbraucht.
const RESET_LIMIT_MAX = 5;
const RESET_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const globalForReset = globalThis as unknown as { __wmResetAttempts?: Map<string, Attempt> };
const resetAttempts: Map<string, Attempt> =
  globalForReset.__wmResetAttempts ?? (globalForReset.__wmResetAttempts = new Map());

// [SECURITY] Begrenzt Reset-Mails pro E-Mail, verrät aber nichts über die Existenz des Kontos.
function registerResetAttempt(email: string): boolean {
  const now = Date.now();
  if (resetAttempts.size > 5000) {
    resetAttempts.forEach((v, k) => {
      if (v.resetAt <= now) resetAttempts.delete(k);
    });
  }
  const entry = resetAttempts.get(email);
  if (!entry || entry.resetAt <= now) {
    resetAttempts.set(email, { count: 1, resetAt: now + RESET_LIMIT_WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= RESET_LIMIT_MAX;
}

/**
 * /forgot: Fordert einen Passwort-Reset an.
 * [SECURITY] Antwortet IMMER mit Erfolg (keine User-Enumeration). Eine Mail geht nur raus,
 * wenn das Konto existiert; auch reine Discord-Konten können so ein Passwort setzen.
 */
export async function requestPasswordResetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = normalizeEmail(str(formData, "email"));
  const t = await getT("social");

  if (!email || !EMAIL_RE.test(email)) {
    return { error: t("forgot.invalidEmail") };
  }

  // Rate-Limit greift auch bei nicht existierenden Adressen (gleiche Antwort, kein Leak).
  if (!registerResetAttempt(email)) {
    return { ok: true, message: t("forgot.success") };
  }

  const user = await db.user.findUnique({ where: { email }, select: { id: true, banned: true } });
  if (user && !user.banned) {
    try {
      const locale = await getLocale();
      const raw = await createAuthToken(user.id, "RESET_PASSWORD");
      const link = fullUrl(`/reset?token=${raw}`);
      const html = brandedEmail({
        heading: t("mail.reset.heading"),
        bodyHtml: `<p>${t("mail.reset.intro")}</p>
          <p style="margin:24px 0"><a href="${link}" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${t("mail.reset.button")}</a></p>
          <p style="font-size:13px;color:#7a8aa8">${t("mail.reset.fallback")}<br><a href="${link}" style="color:#60a5fa">${link}</a></p>
          <p style="font-size:13px;color:#7a8aa8">${t("mail.reset.expiry")}</p>
          <p style="font-size:13px;color:#7a8aa8">${t("mail.reset.ignore")}</p>`,
        locale,
      });
      await sendMail({ to: email, subject: t("mail.reset.subject"), html });
    } catch (err) {
      console.warn("[reset] Reset-Mail konnte nicht gesendet werden:", err);
    }
  }

  // Immer dieselbe Erfolgsmeldung.
  return { ok: true, message: t("forgot.success") };
}

/**
 * /reset: Setzt ein neues Passwort anhand des Tokens.
 * [SECURITY] Der Token wird atomar verbraucht (Single-Use); danach ist er ungültig.
 */
export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = str(formData, "token");
  const password = str(formData, "password");
  const confirm = str(formData, "confirm");
  const t = await getT("social");

  if (password.length < MIN_PASSWORD) {
    return { error: t("reset.tooShort", { min: MIN_PASSWORD }) };
  }
  if (password.length > MAX_PASSWORD) {
    return { error: t("reset.tooLong", { max: MAX_PASSWORD }) };
  }
  if (password !== confirm) {
    return { error: t("reset.mismatch") };
  }

  const userId = await consumeAuthToken(token, "RESET_PASSWORD");
  if (!userId) {
    return { error: t("reset.invalidToken") };
  }

  await db.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(password) },
  });

  return { ok: true, message: t("reset.success") };
}

/**
 * /verify: Bestätigt die E-Mail-Adresse anhand des Tokens (Single-Use).
 * Gibt einen Status zurück, den die Verify-Seite anzeigt.
 */
export type VerifyResult = "ok" | "invalid" | "already";

export async function consumeVerifyToken(token: string): Promise<VerifyResult> {
  if (!token) return "invalid";
  const userId = await consumeAuthToken(token, "VERIFY_EMAIL");
  if (!userId) return "invalid";
  const user = await db.user.findUnique({ where: { id: userId }, select: { emailVerifiedAt: true } });
  if (user?.emailVerifiedAt) return "already";
  await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  return "ok";
}

/** Konto-Einstellungen: Bestätigungs-Mail erneut senden. */
export async function resendVerificationAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Fsettings");
  const t = await getT("social");

  if (user.emailVerifiedAt) {
    return { ok: true, message: t("account.alreadyVerified") };
  }
  await sendVerificationEmail(user.id, user.email);
  return { ok: true, message: t("account.verifySent") };
}

/**
 * Konto-Einstellungen: Passwort für ein (reines Discord-)Konto neu setzen – ohne altes Passwort.
 * Nur erlaubt, wenn noch KEIN passwordHash existiert (sonst changePasswordAction nutzen).
 */
export async function setPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Fsettings");
  const t = await getT("social");

  // [SECURITY] Nur für Konten ohne Passwort – verhindert Umgehung der Passwort-Änderung.
  if (user.passwordHash) {
    return { error: t("setPassword.alreadySet") };
  }

  const password = str(formData, "password");
  const confirm = str(formData, "confirm");
  if (password.length < MIN_PASSWORD) {
    return { error: t("setPassword.tooShort", { min: MIN_PASSWORD }) };
  }
  if (password.length > MAX_PASSWORD) {
    return { error: t("setPassword.tooLong", { max: MAX_PASSWORD }) };
  }
  if (password !== confirm) {
    return { error: t("setPassword.mismatch") };
  }

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(password) },
  });
  revalidatePath("/account/settings");
  return { ok: true, message: t("setPassword.success") };
}

/**
 * Konto-Einstellungen: Discord-Verknüpfung aufheben.
 * [SECURITY] Nur möglich, wenn der Nutzer auch ein Passwort hat – sonst würde er sich aussperren.
 */
export async function unlinkDiscordAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=%2Faccount%2Fsettings");
  const t = await getT("social");

  if (!user.discordId) {
    return { error: t("discord.notLinked") };
  }
  if (!user.passwordHash) {
    return { error: t("discord.unlinkNeedsPassword") };
  }

  await db.user.update({
    where: { id: user.id },
    data: { discordId: null, discordUsername: null, discordAvatar: null, discordVerifiedAt: null },
  });
  revalidatePath("/account/settings");
  return { ok: true, message: t("discord.unlinked") };
}
