import Link from "next/link";
import { getT } from "@/lib/i18n/server";

// Startseiten-Sektion: kurzer FAQ-Anreißer mit Link zur vollständigen FAQ-Seite.
// Server Component (nur Übersetzungen).

export default async function FaqTeaser() {
  const t = await getT("home");
  return (
    <section className="section" id="faq-teaser">
      <div className="wrap inner">
        <div className="faq-teaser">
          <div>
            <h2 className="chrome">{t("faqTeaser.title")}</h2>
            <p>{t("faqTeaser.subtitle")}</p>
          </div>
          <Link className="btn-outline" href="/faq">
            {t("faqTeaser.cta")}
          </Link>
        </div>
      </div>
    </section>
  );
}
