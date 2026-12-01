import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSetting, SETTING_KEYS } from "@/lib/settings";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";
import { getLocale, getT } from "@/lib/i18n/server";
import SiteHeader from "@/components/SiteHeader";

export const dynamic = "force-dynamic";

// Gültige Rechtstext-Slugs. Andere Slugs → 404.
const SLUGS = ["impressum", "datenschutz", "agb", "widerruf"] as const;
type Slug = (typeof SLUGS)[number];

function isSlug(v: string): v is Slug {
  return (SLUGS as readonly string[]).includes(v);
}

/** Rechtstext in aktueller Sprache, sonst Fallback auf Deutsch (Quellsprache). */
async function loadPage(slug: Slug, locale: string) {
  const row = await db.page.findUnique({ where: { slug_locale: { slug, locale } } });
  if (row) return row;
  if (locale !== DEFAULT_LOCALE) {
    return db.page.findUnique({ where: { slug_locale: { slug, locale: DEFAULT_LOCALE } } });
  }
  return null;
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  if (!isSlug(params.slug)) return {};
  const [locale, tc] = await Promise.all([getLocale(), getT("common")]);
  const page = await loadPage(params.slug, locale);
  if (!page) return {};
  return { title: tc("pageTitle", { title: page.title }) };
}

export default async function LegalPage({ params }: { params: { slug: string } }) {
  if (!isSlug(params.slug)) notFound();

  const [locale, user, discordInvite] = await Promise.all([
    getLocale(),
    getCurrentUser(),
    getSetting(SETTING_KEYS.discordInvite),
  ]);

  const page = await loadPage(params.slug, locale);
  if (!page) notFound();

  // Klartext-Inhalt: Absätze an Leerzeilen trennen, einzelne Zeilenumbrüche erhalten.
  const paragraphs = page.content.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  return (
    <>
      <SiteHeader user={user ? { role: user.role } : null} discordInvite={discordInvite} />

      <main className="content-page legal">
        <div className="wrap inner">
          <article className="prose">
            <h1 className="chrome">{page.title}</h1>
            {paragraphs.map((p, i) => (
              <p key={i} className="legal-p">
                {p}
              </p>
            ))}
          </article>
        </div>
      </main>
    </>
  );
}
