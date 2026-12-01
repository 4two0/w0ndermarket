import { getT } from "@/lib/i18n/server";

// Startseiten-Sektion "So funktioniert's" – drei Schritte vom Kauf bis zur Lieferung.
// Server Component (nur Übersetzungen).

export default async function HowItWorks() {
  const t = await getT("home");
  const steps = [
    { n: "1", title: t("howItWorks.step1Title"), text: t("howItWorks.step1Text") },
    { n: "2", title: t("howItWorks.step2Title"), text: t("howItWorks.step2Text") },
    { n: "3", title: t("howItWorks.step3Title"), text: t("howItWorks.step3Text") },
  ];

  return (
    <section className="section" id="so-gehts">
      <div className="wrap inner">
        <div className="sec-head center">
          <h2 className="chrome">{t("howItWorks.title")}</h2>
          <p>{t("howItWorks.subtitle")}</p>
        </div>
        <ol className="steps">
          {steps.map((s) => (
            <li className="step" key={s.n}>
              <span className="step-n" aria-hidden="true">
                {s.n}
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
