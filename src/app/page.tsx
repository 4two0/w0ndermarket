import Shop from "@/components/Shop";
import HowItWorks from "@/components/HowItWorks";
import FeatureHighlights from "@/components/FeatureHighlights";
import FaqTeaser from "@/components/FaqTeaser";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getActiveProducts, getBestsellerIds, getRecentSales } from "@/lib/products";
import { wishlistProductIds } from "@/lib/wishlist";
import { getFormat, getLocale, getT } from "@/lib/i18n/server";
import { getBool, getLocalized, getSetting, SETTING_KEYS } from "@/lib/settings";
import JsonLd from "@/components/JsonLd";
import { siteJsonLd } from "@/lib/seo";
import SocialProof from "@/components/SocialProof";

export const dynamic = "force-dynamic";

/** Vertrauens-Badges im Hero. */
function BadgeIcon({ name }: { name: string }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true } as const;
  const stroke = { stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  if (name === "bolt") return <svg {...common}><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" {...stroke} /></svg>;
  if (name === "lock")
    return (
      <svg {...common}>
        <rect x="4.5" y="10.5" width="15" height="10" rx="2.2" {...stroke} />
        <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" {...stroke} />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M12 3 5 6v5c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9V6l-7-3Z" {...stroke} />
      <path d="m9 12 2 2 4-4" {...stroke} />
    </svg>
  );
}

export default async function Home() {
  const [products, user, customerCount, t, tc, fmt, locale] = await Promise.all([
    getActiveProducts(),
    getCurrentUser(),
    db.user.count({ where: { customerSince: { not: null } } }),
    getT("home"),
    getT("common"),
    getFormat(),
    getLocale(),
  ]);

  // Untertitel aus den Einstellungen (mehrsprachig) hat Vorrang vor dem Standardtext.
  const [subtitleOverride, discordInvite, bestsellerIds, socialProofOn] = await Promise.all([
    getLocalized(SETTING_KEYS.heroSubtitle, locale),
    getSetting(SETTING_KEYS.discordInvite),
    getBestsellerIds(3),
    getBool(SETTING_KEYS.socialProofEnabled),
  ]);
  const subtitle = subtitleOverride.trim() || t("hero.subtitle");

  // Merkliste (Herz-Status) und „Zuletzt verkauft"-Hinweise.
  const wishlisted = user ? await wishlistProductIds(user.id) : new Set<string>();
  const recentSales = socialProofOn ? await getRecentSales(8) : [];

  const badges = [
    { icon: "bolt", title: t("hero.badges.delivery"), hint: t("hero.badges.deliveryHint") },
    { icon: "lock", title: t("hero.badges.secure"), hint: t("hero.badges.secureHint") },
    { icon: "shield", title: t("hero.badges.keys"), hint: t("hero.badges.keysHint") },
  ];

  // Dekorative Partikel (Funken) im Hero – deterministisch, damit kein Hydration-Mismatch
  // entsteht. Reine Deko (aria-hidden), rein CSS-animiert → GPU-schonend.
  const sparks = [
    { l: 6, d: 0, dur: 15, s: 2, x: 14 },
    { l: 14, d: 4, dur: 19, s: 3, x: -18 },
    { l: 22, d: 8, dur: 13, s: 2, x: 10 },
    { l: 31, d: 2, dur: 21, s: 2, x: -8 },
    { l: 39, d: 11, dur: 16, s: 3, x: 20 },
    { l: 47, d: 6, dur: 24, s: 2, x: -14 },
    { l: 54, d: 1, dur: 14, s: 2, x: 12 },
    { l: 61, d: 9, dur: 18, s: 3, x: -22 },
    { l: 68, d: 5, dur: 22, s: 2, x: 8 },
    { l: 75, d: 13, dur: 15, s: 2, x: -10 },
    { l: 82, d: 3, dur: 20, s: 3, x: 18 },
    { l: 89, d: 7, dur: 17, s: 2, x: -16 },
    { l: 95, d: 10, dur: 23, s: 2, x: 6 },
    { l: 10, d: 12, dur: 26, s: 2, x: -12 },
    { l: 44, d: 14, dur: 25, s: 3, x: 16 },
    { l: 78, d: 2, dur: 27, s: 2, x: -6 },
  ];

  const hero = (
    <section className="hero" id="start">
      {/* [PROTECTION-irrelevant] Lebendiger, auffälliger Hintergrund: rotierender Lichtstrahl,
          Markenblau-/Chrome-Glows, dezentes Raster, wandernder Lichtschein, aufsteigende Funken
          und feines Rauschen. Komplett CSS-animiert und GPU-schonend; respektiert
          prefers-reduced-motion. */}
      <div className="hero-bg" aria-hidden="true">
        <span className="hero-beam" />
        <span className="hero-glow g1" />
        <span className="hero-glow g2" />
        <span className="hero-glow g3" />
        <span className="hero-grid" />
        <span className="hero-scan" />
        <span className="hero-sparks">
          {sparks.map((p, i) => (
            <i
              key={i}
              style={{
                left: `${p.l}%`,
                width: `${p.s}px`,
                height: `${p.s}px`,
                animationDelay: `${p.d}s`,
                animationDuration: `${p.dur}s`,
                ["--x" as string]: `${p.x}px`,
              }}
            />
          ))}
        </span>
        <span className="hero-noise" />
      </div>
      <div className="wrap inner">
        {/* [HERO] Markenlogo mit Glow-Sockel und sanftem Schweben – prefers-reduced-motion sicher. */}
        <div className="hero-logo-wrap">
          <span className="hero-logo-glow" aria-hidden="true" />
          <img className="hero-logo" src="/logo.png" alt="w0nder.Market" width={520} height={180} />
        </div>
        <span className="eyebrow">
          <span className="eyebrow-dot" aria-hidden="true" />
          {t("hero.eyebrow")}
        </span>
        <h1 className="hero-title">
          <span className="chrome">{t("hero.title")}</span>{" "}
          <span className="hero-accent">{t("hero.titleAccent")}</span>
        </h1>
        <p className="hero-sub">{subtitle}</p>
        <div className="hero-cta">
          <a className="cta" href="#katalog">
            {t("hero.ctaPrimary")} <span aria-hidden="true">→</span>
          </a>
          <a className="btn-outline" href="#so-gehts">
            {t("hero.ctaSecondary")}
          </a>
        </div>

        <ul className="trust-row">
          {badges.map((b) => (
            <li className="trust" key={b.title}>
              <span className="trust-ic" aria-hidden="true">
                <BadgeIcon name={b.icon} />
              </span>
              <span className="trust-text">
                <b>{b.title}</b>
                <small>{b.hint}</small>
              </span>
            </li>
          ))}
        </ul>

        <div className="stats">
          <div className="stat">
            <b className="chrome">{fmt.number(customerCount)}</b>
            <span>{tc("customer")}</span>
          </div>
          <div className="stat">
            <b className="chrome">24/7</b>
            <span>{t("hero.stats.support")}</span>
          </div>
          <div className="stat">
            <b className="chrome">{t("hero.stats.deliveryValue")}</b>
            <span>{t("hero.stats.delivery")}</span>
          </div>
        </div>
      </div>
    </section>
  );

  const sections = (
    <>
      <HowItWorks />
      <FeatureHighlights />
      <FaqTeaser />
    </>
  );

  return (
    <>
      <JsonLd data={siteJsonLd()} />
      <SocialProof sales={recentSales.map((s) => ({ title: s.title }))} />
      <Shop
        products={products}
        user={user ? { role: user.role } : null}
        balanceCents={user?.balanceCents ?? 0}
        wishlisted={[...wishlisted]}
        bestsellerIds={bestsellerIds}
        hero={hero}
        sections={sections}
        discordInvite={discordInvite}
        paypalClientId={process.env.PAYPAL_CLIENT_ID || ""}
        cryptoEnabled={!!process.env.NOWPAYMENTS_API_KEY}
      />
    </>
  );
}
