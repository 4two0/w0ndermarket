import "server-only";
import { db } from "./db";

// Freie Shop-Einstellungen als key/value (Model Setting). Zentrale Defaults hier,
// damit alle Module (Storefront, Checkout, Admin) dieselben Schlüssel benutzen.

export const SETTING_KEYS = {
  bannerEnabled: "banner.enabled", // "1" | "0"
  bannerText: "banner.text", // JSON {de,en,fr}
  heroSubtitle: "hero.subtitle", // JSON {de,en,fr}
  discordInvite: "discord.invite", // Einladungs-URL
  discordLoginEnabled: "discord.login_enabled", // "1" | "0"
  discordGuildId: "discord.guild_id", // optional, für Rollen-Vergabe per Bot
  discordVerifyRoleId: "discord.verify_role_id", // optional
  guestCheckout: "checkout.guest_enabled", // "1" | "0"
  referralRewardCents: "referral.reward_cents", // Prämie für Werber (Cent)
  referralFriendCents: "referral.friend_cents", // Rabatt/Guthaben für Geworbene (Cent)
  lowStockThreshold: "stock.low_threshold", // Anzahl, ab der gewarnt wird
  tierThresholds: "tiers.thresholds", // JSON [{name,minSpentCents,percentOff}]
  socialProofEnabled: "socialproof.enabled", // "1" | "0" – „Zuletzt verkauft"-Hinweise
  themeAccent: "theme.accent", // Primär-Akzent als Hex (#rrggbb)
  themeAccent2: "theme.accent2", // Sekundär-Akzent als Hex (#rrggbb)
} as const;

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

const DEFAULTS: Record<string, string> = {
  [SETTING_KEYS.bannerEnabled]: "0",
  [SETTING_KEYS.bannerText]: JSON.stringify({ de: "", en: "", fr: "" }),
  [SETTING_KEYS.heroSubtitle]: JSON.stringify({ de: "", en: "", fr: "" }),
  [SETTING_KEYS.discordInvite]: "",
  [SETTING_KEYS.discordLoginEnabled]: "1",
  [SETTING_KEYS.discordGuildId]: "",
  [SETTING_KEYS.discordVerifyRoleId]: "",
  [SETTING_KEYS.guestCheckout]: "1",
  [SETTING_KEYS.referralRewardCents]: "0",
  [SETTING_KEYS.referralFriendCents]: "0",
  [SETTING_KEYS.lowStockThreshold]: "3",
  [SETTING_KEYS.socialProofEnabled]: "1",
  [SETTING_KEYS.themeAccent]: "#3b82f6",
  [SETTING_KEYS.themeAccent2]: "#22d3ee",
  [SETTING_KEYS.tierThresholds]: JSON.stringify([
    { name: "Bronze", minSpentCents: 0, percentOff: 0 },
    { name: "Silber", minSpentCents: 5000, percentOff: 5 },
    { name: "Gold", minSpentCents: 20000, percentOff: 10 },
  ]),
};

export async function getSetting(key: string): Promise<string> {
  const row = await db.setting.findUnique({ where: { key } });
  return row?.value ?? DEFAULTS[key] ?? "";
}

export async function getSettings(keys: string[]): Promise<Record<string, string>> {
  const rows = await db.setting.findMany({ where: { key: { in: keys } } });
  const found = new Map(rows.map((r) => [r.key, r.value]));
  const out: Record<string, string> = {};
  for (const k of keys) out[k] = found.get(k) ?? DEFAULTS[k] ?? "";
  return out;
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await db.setting.findMany();
  const found = new Map(rows.map((r) => [r.key, r.value]));
  const out: Record<string, string> = { ...DEFAULTS };
  for (const [k, v] of found) out[k] = v;
  return out;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
}

export async function getBool(key: string): Promise<boolean> {
  return (await getSetting(key)) === "1";
}

export async function getInt(key: string, fallback = 0): Promise<number> {
  const n = parseInt(await getSetting(key), 10);
  return Number.isFinite(n) ? n : fallback;
}

/** Mehrsprachiges Setting (JSON {de,en,fr}) lesen; fehlende Sprache fällt auf de zurück. */
export async function getLocalized(key: string, locale: string): Promise<string> {
  try {
    const obj = JSON.parse(await getSetting(key));
    if (obj && typeof obj === "object") return String(obj[locale] ?? obj.de ?? "");
  } catch {
    /* ignore */
  }
  return "";
}

/** Hex (#rgb / #rrggbb) zu „r,g,b"-Kanälen; null bei ungültiger Eingabe. */
function hexToRgbChannels(hex: string): string | null {
  const m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

/** Normalisiertes #rrggbb oder null. */
export function normalizeHex(hex: string): string | null {
  const ch = hexToRgbChannels(hex);
  if (!ch) return null;
  const [r, g, b] = ch.split(",").map((n) => Number(n).toString(16).padStart(2, "0"));
  return `#${r}${g}${b}`;
}

/**
 * CSS-Custom-Properties für die im Admin gewählten Akzentfarben. Wird als Inline-Style
 * aufs <html>-Element gesetzt (gewinnt zuverlässig gegen die Stylesheet-Defaults, ohne
 * Reihenfolge-Probleme). Gibt {} zurück, wenn beide Farben den Standards entsprechen –
 * dann bleiben die reinen CSS-Defaults (inkl. Light-Mode-Akzente) aktiv.
 */
export async function getThemeVars(): Promise<Record<string, string>> {
  const [a1, a2] = await Promise.all([
    getSetting(SETTING_KEYS.themeAccent),
    getSetting(SETTING_KEYS.themeAccent2),
  ]);
  const def1 = DEFAULTS[SETTING_KEYS.themeAccent];
  const def2 = DEFAULTS[SETTING_KEYS.themeAccent2];
  if (a1 === def1 && a2 === def2) return {};

  const vars: Record<string, string> = {};
  const hex1 = normalizeHex(a1);
  const ch1 = hexToRgbChannels(a1);
  if (hex1 && ch1) {
    vars["--accent"] = hex1;
    vars["--accent-rgb"] = ch1;
  }
  const hex2 = normalizeHex(a2);
  const ch2 = hexToRgbChannels(a2);
  if (hex2 && ch2) {
    vars["--accent-2"] = hex2;
    vars["--accent2-rgb"] = ch2;
  }
  return vars;
}

export interface Tier {
  name: string;
  minSpentCents: number;
  percentOff: number;
}

export async function getTiers(): Promise<Tier[]> {
  try {
    const arr = JSON.parse(await getSetting(SETTING_KEYS.tierThresholds));
    if (Array.isArray(arr)) {
      return arr
        .map((t) => ({
          name: String(t?.name ?? ""),
          minSpentCents: Number(t?.minSpentCents) || 0,
          percentOff: Number(t?.percentOff) || 0,
        }))
        .filter((t) => t.name)
        .sort((a, b) => a.minSpentCents - b.minSpentCents);
    }
  } catch {
    /* ignore */
  }
  return [];
}

/** Höchste Stufe, deren Schwelle der Umsatz erreicht. */
export function tierForSpent(tiers: Tier[], spentCents: number): Tier | null {
  let match: Tier | null = null;
  for (const t of tiers) if (spentCents >= t.minSpentCents) match = t;
  return match;
}
