import { requirePermission } from "@/lib/auth";
import { getAllSettings, getTiers, SETTING_KEYS } from "@/lib/settings";
import { getT } from "@/lib/i18n/server";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { centsToInput } from "@/components/admin/utils";
import SettingsForm, { type SettingsValues, type TierRow } from "@/components/admin/SettingsForm";

type LangMap = Record<Locale, string>;

/** JSON {de,en,fr} robust parsen; fehlende Sprachen → "". */
function parseLangMap(raw: string): LangMap {
  const out: LangMap = { de: "", en: "", fr: "" };
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === "object") {
      for (const l of LOCALES) out[l] = typeof obj[l] === "string" ? obj[l] : "";
    }
  } catch {
    /* ignore */
  }
  return out;
}

function centsSettingToEuro(raw: string): string {
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? centsToInput(n) : "";
}

export default async function AdminSettings() {
  await requirePermission("settings");
  const [tx, all, tiersRaw] = await Promise.all([getT("adminx"), getAllSettings(), getTiers()]);

  const tiers: TierRow[] = tiersRaw.map((t) => ({
    name: t.name,
    minSpent: t.minSpentCents > 0 ? centsToInput(t.minSpentCents) : "",
    percentOff: String(t.percentOff),
  }));

  const initial: SettingsValues = {
    bannerEnabled: all[SETTING_KEYS.bannerEnabled] === "1",
    bannerText: parseLangMap(all[SETTING_KEYS.bannerText]),
    heroSubtitle: parseLangMap(all[SETTING_KEYS.heroSubtitle]),
    discordInvite: all[SETTING_KEYS.discordInvite] ?? "",
    discordLogin: all[SETTING_KEYS.discordLoginEnabled] === "1",
    discordGuildId: all[SETTING_KEYS.discordGuildId] ?? "",
    discordVerifyRoleId: all[SETTING_KEYS.discordVerifyRoleId] ?? "",
    guestCheckout: all[SETTING_KEYS.guestCheckout] === "1",
    referralReward: centsSettingToEuro(all[SETTING_KEYS.referralRewardCents] ?? "0"),
    referralFriend: centsSettingToEuro(all[SETTING_KEYS.referralFriendCents] ?? "0"),
    lowStockThreshold: all[SETTING_KEYS.lowStockThreshold] ?? "3",
    themeAccent: all[SETTING_KEYS.themeAccent] ?? "#3b82f6",
    themeAccent2: all[SETTING_KEYS.themeAccent2] ?? "#22d3ee",
    tiers,
  };

  return (
    <div className="a-page">
      <header className="a-head">
        <div>
          <h1 className="a-title">{tx("settings.title")}</h1>
          <p className="a-sub">{tx("settings.sub")}</p>
        </div>
      </header>
      <SettingsForm initial={initial} />
    </div>
  );
}
