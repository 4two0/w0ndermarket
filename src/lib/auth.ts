import "server-only";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@prisma/client";
import { db } from "./db";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession } from "./session";

// Server-seitige Auth-Helfer für Server Components, Server Actions und Route Handler.

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** E-Mail aus ADMIN_EMAIL bekommt bei Registrierung automatisch die Admin-Rolle. */
export function isBootstrapAdmin(email: string): boolean {
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return !!admin && admin === email.trim().toLowerCase();
}

export async function startSession(user: Pick<User, "id" | "role" | "email">): Promise<void> {
  const token = await signSession({
    sub: user.id,
    role: user.role === "ADMIN" ? "ADMIN" : "USER",
    email: user.email,
  });
  cookies().set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export function endSession(): void {
  cookies().delete(SESSION_COOKIE);
}

/** Aktueller User aus der DB (Rolle/Sperre immer frisch aus der DB, nicht nur aus dem Token). */
export async function getCurrentUser(): Promise<User | null> {
  const session = await verifySession(cookies().get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.sub } });
  if (!user || user.banned) return null;
  return user;
}

export async function requireUser(nextPath = "/account"): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "ADMIN") redirect("/account");
  return user;
}

/** Für Route Handler: null statt Redirect, damit die Route 401/403 antworten kann. */
export async function getAdminOrNull(): Promise<User | null> {
  const user = await getCurrentUser();
  return user && user.role === "ADMIN" ? user : null;
}
