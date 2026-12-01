import { getBool, getLocalized, SETTING_KEYS } from "@/lib/settings";
import { getLocale } from "@/lib/i18n/server";

// Globales Aktions-/Hinweisbanner ganz oben. Wird nur gezeigt, wenn im Admin aktiviert
// (bannerEnabled) und für die aktuelle Sprache ein Text hinterlegt ist (bannerText).
// Server Component: liest die Einstellungen direkt aus der DB.

export default async function PromoBanner() {
  const [enabled, locale] = await Promise.all([getBool(SETTING_KEYS.bannerEnabled), getLocale()]);
  if (!enabled) return null;

  const text = (await getLocalized(SETTING_KEYS.bannerText, locale)).trim();
  if (!text) return null;

  return (
    <div className="promo-banner" role="region" aria-label="Aktion">
      <div className="wrap inner">
        <span className="promo-dot" aria-hidden="true" />
        <span className="promo-text">{text}</span>
      </div>
    </div>
  );
}
