import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSetting, SETTING_KEYS } from "@/lib/settings";
import { getLocale, getT } from "@/lib/i18n/server";
import SiteHeader from "@/components/SiteHeader";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [t, tc] = await Promise.all([getT("shop"), getT("common")]);
  return { title: tc("pageTitle", { title: t("faqPage.title") }) };
}

export default async function FaqPage() {
  const [locale, t, user, discordInvite] = await Promise.all([
    getLocale(),
    getT("shop"),
    getCurrentUser(),
    getSetting(SETTING_KEYS.discordInvite),
  ]);

  const rows = await db.faqItem.findMany({
    where: { locale },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  // Fallback: ein kleiner Standardsatz aus den Übersetzungen, wenn im Admin nichts gepflegt ist.
  const items =
    rows.length > 0
      ? rows.map((r) => ({ id: r.id, question: r.question, answer: r.answer }))
      : [
          { id: "d1", question: t("faqPage.q1"), answer: t("faqPage.a1") },
          { id: "d2", question: t("faqPage.q2"), answer: t("faqPage.a2") },
          { id: "d3", question: t("faqPage.q3"), answer: t("faqPage.a3") },
          { id: "d4", question: t("faqPage.q4"), answer: t("faqPage.a4") },
        ];

  return (
    <>
      <SiteHeader user={user ? { role: user.role } : null} discordInvite={discordInvite} />

      <main className="content-page">
        <div className="wrap inner">
          <div className="sec-head">
            <h1 className="chrome">{t("faqPage.title")}</h1>
            <p>{t("faqPage.subtitle")}</p>
          </div>

          <div className="faq-list">
            {items.map((it) => (
              <details className="faq-item" key={it.id}>
                <summary>
                  <span>{it.question}</span>
                  <span className="faq-chevron" aria-hidden="true">
                    ⌄
                  </span>
                </summary>
                <div className="faq-answer">{it.answer}</div>
              </details>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
