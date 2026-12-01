import Link from "next/link";
import { getSetting, SETTING_KEYS } from "@/lib/settings";
import { getT } from "@/lib/i18n/server";

// Globaler Footer (im Root-Layout eingebunden). Links zu Katalog, Konto, FAQ,
// Rechtstexten und – falls hinterlegt – zum Discord. Server Component.

export default async function Footer() {
  const [t, discord] = await Promise.all([getT("home"), getSetting(SETTING_KEYS.discordInvite)]);
  const year = String(new Date().getFullYear());
  const discordUrl = discord.trim();

  return (
    <footer className="site-footer">
      <div className="wrap inner">
        <div className="foot-grid">
          <div className="foot-brand">
            <span className="chrome foot-logo">w0nder.Market</span>
            <p>{t("footer.tagline")}</p>
          </div>

          <nav className="foot-col" aria-label={t("footer.shopHeading")}>
            <h3>{t("footer.shopHeading")}</h3>
            <Link href="/#katalog">{t("footer.catalog")}</Link>
            <Link href="/account">{t("footer.account")}</Link>
          </nav>

          <nav className="foot-col" aria-label={t("footer.legalHeading")}>
            <h3>{t("footer.legalHeading")}</h3>
            <Link href="/legal/impressum">{t("footer.impressum")}</Link>
            <Link href="/legal/datenschutz">{t("footer.datenschutz")}</Link>
            <Link href="/legal/agb">{t("footer.agb")}</Link>
            <Link href="/legal/widerruf">{t("footer.widerruf")}</Link>
          </nav>

          <nav className="foot-col" aria-label={t("footer.helpHeading")}>
            <h3>{t("footer.helpHeading")}</h3>
            <Link href="/faq">{t("footer.faq")}</Link>
            {discordUrl && (
              <a href={discordUrl} target="_blank" rel="noopener noreferrer">
                {t("footer.discord")}
              </a>
            )}
          </nav>
        </div>
        <div className="foot-base">{t("footer.rights", { year })}</div>
      </div>
    </footer>
  );
}
