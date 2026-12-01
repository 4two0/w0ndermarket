import "server-only";
import { getBool, getSetting, SETTING_KEYS } from "./settings";

// [DISCORD] OAuth2-Helfer für "Mit Discord anmelden" und die Server-Verifizierung.
// Alle Zugangsdaten kommen aus der Umgebung (DISCORD_CLIENT_ID/SECRET/BOT_TOKEN), nie aus dem Chat.

const DISCORD_API = "https://discord.com/api/v10";
const OAUTH_AUTHORIZE = "https://discord.com/api/oauth2/authorize";
const OAUTH_TOKEN = "https://discord.com/api/oauth2/token";

// Scopes: identify + email für Login, guilds.join nur für optionale Rollen-Vergabe per Bot.
export const DISCORD_SCOPES = "identify email guilds.join";

// Cookie für den CSRF-State-Parameter (nur kurz gültig, httpOnly).
export const DISCORD_STATE_COOKIE = "wm_discord_state";
export const DISCORD_STATE_MAX_AGE = 10 * 60; // 10 Minuten

export function discordClientId(): string {
  return process.env.DISCORD_CLIENT_ID?.trim() || "";
}

function discordClientSecret(): string {
  return process.env.DISCORD_CLIENT_SECRET?.trim() || "";
}

function baseUrl(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || process.env.APP_URL || "https://w0nder.eu").replace(/\/$/, "");
}

/** Redirect-URI, die auch im Discord Developer Portal eingetragen sein muss. */
export function discordRedirectUri(): string {
  return `${baseUrl()}/api/auth/discord/callback`;
}

/**
 * Discord-Login ist nur aktiv, wenn das Setting eingeschaltet ist UND eine Client-ID vorliegt.
 * Ohne beides werden Buttons ausgeblendet und die Routen antworten mit einem Fehler-Redirect.
 */
export async function isDiscordLoginEnabled(): Promise<boolean> {
  if (!discordClientId() || !discordClientSecret()) return false;
  return getBool(SETTING_KEYS.discordLoginEnabled);
}

/** Baut die Authorize-URL mit CSRF-State. */
export function discordAuthorizeUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: discordClientId(),
    redirect_uri: discordRedirectUri(),
    response_type: "code",
    scope: DISCORD_SCOPES,
    state,
    prompt: "consent",
  });
  return `${OAUTH_AUTHORIZE}?${params.toString()}`;
}

export interface DiscordTokens {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
}

export interface DiscordUser {
  id: string;
  username: string;
  global_name?: string | null;
  email?: string | null;
  verified?: boolean;
  avatar?: string | null;
}

/** Tauscht den OAuth-Code gegen Access-Tokens. Wirft bei Fehlern (vom Aufrufer gefangen). */
export async function exchangeDiscordCode(code: string): Promise<DiscordTokens> {
  const body = new URLSearchParams({
    client_id: discordClientId(),
    client_secret: discordClientSecret(),
    grant_type: "authorization_code",
    code,
    redirect_uri: discordRedirectUri(),
  });
  const res = await fetch(OAUTH_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Discord-Token-Austausch fehlgeschlagen: ${res.status}`);
  }
  return (await res.json()) as DiscordTokens;
}

/** Liest das Discord-Profil des angemeldeten Nutzers. */
export async function fetchDiscordUser(accessToken: string): Promise<DiscordUser> {
  const res = await fetch(`${DISCORD_API}/users/@me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Discord-Profil konnte nicht geladen werden: ${res.status}`);
  }
  return (await res.json()) as DiscordUser;
}

/**
 * [DISCORD] Best-Effort: fügt den Nutzer dem Server hinzu bzw. vergibt ihm eine Rolle,
 * sofern Bot-Token + Guild-/Rollen-ID konfiguriert sind. Blockiert den Login NIE und
 * wirft nie – Fehler werden nur geloggt.
 */
export async function assignGuildRole(discordUserId: string, accessToken: string): Promise<void> {
  const botToken = process.env.DISCORD_BOT_TOKEN?.trim();
  const [guildId, roleId] = await Promise.all([
    getSetting(SETTING_KEYS.discordGuildId),
    getSetting(SETTING_KEYS.discordVerifyRoleId),
  ]);
  if (!botToken || !guildId || !roleId) return;

  try {
    // PUT /guilds/{guild}/members/{user} fügt den Nutzer hinzu (oder aktualisiert ihn) und
    // setzt direkt die Rolle. Benötigt den OAuth2-Scope guilds.join.
    const res = await fetch(`${DISCORD_API}/guilds/${guildId}/members/${discordUserId}`, {
      method: "PUT",
      headers: {
        Authorization: `Bot ${botToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ access_token: accessToken, roles: [roleId] }),
      cache: "no-store",
    });
    // 201 = hinzugefügt, 204 = war bereits Mitglied.
    if (res.status === 204) {
      // Bereits Mitglied → Rolle separat vergeben.
      await fetch(`${DISCORD_API}/guilds/${guildId}/members/${discordUserId}/roles/${roleId}`, {
        method: "PUT",
        headers: { Authorization: `Bot ${botToken}` },
        cache: "no-store",
      });
    } else if (!res.ok && res.status !== 201) {
      console.warn(`[discord] Rollen-Vergabe fehlgeschlagen: ${res.status}`);
    }
  } catch (err) {
    console.warn("[discord] Rollen-Vergabe übersprungen:", err);
  }
}
