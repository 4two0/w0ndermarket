import { SignJWT, jwtVerify } from "jose";

// Edge-taugliche Session-Helfer (ohne Node-APIs), damit auch die Middleware sie nutzen kann.

export const SESSION_COOKIE = "wm_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 Tage

export type Role = "USER" | "STAFF" | "ADMIN";

export interface SessionPayload {
  sub: string; // User-ID
  role: Role;
  email: string;
}

function normalizeRole(value: unknown): Role {
  return value === "ADMIN" ? "ADMIN" : value === "STAFF" ? "STAFF" : "USER";
}

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET fehlt oder ist kürzer als 32 Zeichen.");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ role: payload.role, email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    return { sub: payload.sub, role: normalizeRole(payload.role), email: String(payload.email ?? "") };
  } catch {
    return null;
  }
}
