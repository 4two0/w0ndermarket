import "server-only";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { User } from "@prisma/client";
import { db } from "./db";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession, type Role } from "./session";
import { roleHasPermission, type Permission } from "./permissions";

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

function toRole(role: string): Role {
  return role === "ADMIN" ? "ADMIN" : role === "STAFF" ? "STAFF" : "USER";
}

export async function startSession(user: Pick<User, "id" | "role" | "email">): Promise<void> {
  const token = await signSession({ sub: user.id, role: toRole(user.role), email: user.email });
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

/** Zugang zum Admin-Bereich: ADMIN oder STAFF (einzelne Rechte prüft requirePermission). */
export async function requireStaff(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "ADMIN" && user.role !== "STAFF") redirect("/account");
  return user;
}

/** Nur echte Admins (z. B. für Rollen-/Rechtevergabe). */
export async function requireAdmin(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "ADMIN") redirect("/account");
  return user;
}

export function hasPermission(user: Pick<User, "role" | "permissions">, perm: Permission): boolean {
  return roleHasPermission(user.role, user.permissions, perm);
}

/** Für Admin-Seiten: verlangt Staff-Zugang UND eine konkrete Permission. */
export async function requirePermission(perm: Permission): Promise<User> {
  const user = await requireStaff();
  if (!hasPermission(user, perm)) redirect("/admin");
  return user;
}

/** Für Route Handler: null statt Redirect, damit die Route 401/403 antworten kann. */
export async function getAdminOrNull(): Promise<User | null> {
  const user = await getCurrentUser();
  return user && user.role === "ADMIN" ? user : null;
}

/** Für Route Handler: Staff mit optional geforderter Permission, sonst null. */
export async function getStaffOrNull(perm?: Permission): Promise<User | null> {
  const user = await getCurrentUser();
  if (!user || (user.role !== "ADMIN" && user.role !== "STAFF")) return null;
  if (perm && !hasPermission(user, perm)) return null;
  return user;
}
