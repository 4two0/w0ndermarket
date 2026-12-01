import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser, startSession } from "@/lib/auth";
import {
  DISCORD_STATE_COOKIE,
  assignGuildRole,
  exchangeDiscordCode,
  fetchDiscordUser,
  isDiscordLoginEnabled,
} from "@/lib/discord";
import { generateReferralCode } from "@/lib/auth-actions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function baseUrl(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || process.env.APP_URL || "https://w0nder.eu").replace(/\/$/, "");
}

function fail(): NextResponse {
  const res = NextResponse.redirect(new URL("/login?error=discord", baseUrl()));
  // State-Cookie in jedem Fall aufräumen.
  res.cookies.delete(DISCORD_STATE_COOKIE);
  return res;
}

// [DISCORD] Verarbeitet den OAuth-Callback: Code gegen Token tauschen, Discord-Profil laden,
// Konto verknüpfen oder anlegen, Session starten und (best-effort) eine Discord-Rolle vergeben.
export async function GET(req: NextRequest) {
  if (!(await isDiscordLoginEnabled())) {
    return fail();
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  // [SECURITY] CSRF-Schutz: State aus der URL muss exakt dem State-Cookie entsprechen.
  const cookieState = req.cookies.get(DISCORD_STATE_COOKIE)?.value;
  if (!code || !state || !cookieState || state !== cookieState) {
    return fail();
  }

  let discordUser;
  let accessToken: string;
  try {
    const tokens = await exchangeDiscordCode(code);
    accessToken = tokens.access_token;
    discordUser = await fetchDiscordUser(accessToken);
  } catch (err) {
    console.warn("[discord] Callback fehlgeschlagen:", err);
    return fail();
  }

  const discordId = discordUser.id;
  const discordUsername = discordUser.global_name || discordUser.username || null;
  const discordAvatar = discordUser.avatar || null;
  const email = discordUser.email?.trim().toLowerCase() || null;
  const now = new Date();

  try {
    // 1) Existiert bereits ein Konto mit dieser Discord-ID → einloggen (Daten auffrischen).
    let user = await db.user.findUnique({ where: { discordId } });

    if (!user) {
      // 2) Ist jemand eingeloggt → Discord an dieses Konto hängen.
      const current = await getCurrentUser();
      if (current) {
        user = await db.user.update({
          where: { id: current.id },
          data: { discordId, discordUsername, discordAvatar, discordVerifiedAt: now },
        });
      }
    }

    if (!user && email) {
      // 3) Existiert ein Konto mit dieser E-Mail → verknüpfen.
      const byEmail = await db.user.findUnique({ where: { email } });
      if (byEmail) {
        user = await db.user.update({
          where: { id: byEmail.id },
          data: { discordId, discordUsername, discordAvatar, discordVerifiedAt: now },
        });
      }
    }

    if (!user) {
      // 4) Neues Konto anlegen. Discord hat die E-Mail verifiziert → emailVerifiedAt = jetzt.
      // Ohne E-Mail von Discord nutzen wir eine stabile Platzhalter-Adresse.
      const effectiveEmail = email ?? `discord_${discordId}@users.w0nder.eu`;
      user = await db.user.create({
        data: {
          email: effectiveEmail,
          name: discordUsername,
          passwordHash: null, // reines Discord-Konto
          role: "USER",
          emailVerifiedAt: email ? now : null, // nur echte, verifizierte Discord-Mail gilt als bestätigt
          discordId,
          discordUsername,
          discordAvatar,
          discordVerifiedAt: now,
          referralCode: await generateReferralCode(),
        },
      });
    } else {
      // Bestehendes Konto: Profilfelder aktualisieren.
      user = await db.user.update({
        where: { id: user.id },
        data: { discordUsername, discordAvatar, discordVerifiedAt: now },
      });
    }

    if (user.banned) {
      return fail();
    }

    // [DISCORD] Rolle auf dem Server vergeben – best-effort, blockiert den Login nie.
    await assignGuildRole(discordId, accessToken);

    await startSession(user);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      // Z. B. Discord-ID oder E-Mail bereits anderweitig vergeben.
      console.warn("[discord] Verknüpfung kollidiert:", err.meta);
    } else {
      console.error("[discord] Callback-Verarbeitung fehlgeschlagen:", err);
    }
    return fail();
  }

  const res = NextResponse.redirect(new URL("/account", baseUrl()));
  res.cookies.delete(DISCORD_STATE_COOKIE);
  return res;
}
