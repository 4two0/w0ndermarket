import { getT } from "@/lib/i18n/server";

// Startseiten-Sektion "Warum w0nder.Market" – vier Vertrauens-/Nutzen-Punkte.
// Server Component (nur Übersetzungen). Icons als schlichte Inline-SVGs in Markenblau.

function Icon({ name }: { name: string }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true } as const;
  const stroke = { stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  switch (name) {
    case "bolt":
      return (
        <svg {...common}>
          <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" {...stroke} />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 3 5 6v5c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9V6l-7-3Z" {...stroke} />
          <path d="m9 12 2 2 4-4" {...stroke} />
        </svg>
      );
    case "lock":
      return (
        <svg {...common}>
          <rect x="4.5" y="10.5" width="15" height="10" rx="2.2" {...stroke} />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" {...stroke} />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8.5" r="3.5" {...stroke} />
          <path d="M5 20c0-3.5 3.1-5.5 7-5.5s7 2 7 5.5" {...stroke} />
        </svg>
      );
    default:
      return null;
  }
}

export default async function FeatureHighlights() {
  const t = await getT("home");
  const features = [
    { icon: "bolt", title: t("features.f1Title"), text: t("features.f1Text") },
    { icon: "shield", title: t("features.f2Title"), text: t("features.f2Text") },
    { icon: "lock", title: t("features.f3Title"), text: t("features.f3Text") },
    { icon: "user", title: t("features.f4Title"), text: t("features.f4Text") },
  ];

  return (
    <section className="section alt" id="warum">
      <div className="wrap inner">
        <div className="sec-head center">
          <h2 className="chrome">{t("features.title")}</h2>
          <p>{t("features.subtitle")}</p>
        </div>
        <div className="feature-grid">
          {features.map((f) => (
            <article className="feature" key={f.title}>
              <span className="feature-ic" aria-hidden="true">
                <Icon name={f.icon} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
