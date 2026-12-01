import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import {
  DISCORD_STATE_COOKIE,
  DISCORD_STATE_MAX_AGE,
  discordAuthorizeUrl,
  isDiscordLoginEnabled,
} from "@/lib/discord";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// [DISCORD] Startet den OAuth2-Flow: setzt einen zufälligen CSRF-State im httpOnly-Cookie
// und leitet zu Discord weiter. Ist der Login deaktiviert oder fehlt die Client-ID,
// geht es mit einem Fehler zurück zur Anmeldung – nie ein Absturz.
export async function GET() {
  if (!(await isDiscordLoginEnabled())) {
    return NextResponse.redirect(new URL("/login?error=discord", baseUrl()));
  }

  // [SECURITY] Zufälliger State gegen CSRF; wird im Callback gegen das Cookie geprüft.
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(discordAuthorizeUrl(state));
  res.cookies.set(DISCORD_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DISCORD_STATE_MAX_AGE,
  });
  return res;
}

function baseUrl(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || process.env.APP_URL || "https://w0nder.eu").replace(/\/$/, "");
}
