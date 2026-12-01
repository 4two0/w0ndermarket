"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

// „Zuletzt verkauft"-Hinweise: blendet nacheinander dezente Toasts mit echten Verkäufen ein.
// Die Daten kommen serverseitig (nur Produkttitel, keine Käuferdaten).

export default function SocialProof({ sales }: { sales: { title: string }[] }) {
  const t = useT("home");
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (sales.length === 0) return;
    let i = 0;
    const cycle = () => {
      setIndex(i % sales.length);
      setShown(true);
      i++;
      hideTimer = setTimeout(() => setShown(false), 5000);
    };
    let hideTimer: ReturnType<typeof setTimeout>;
    const first = setTimeout(cycle, 4000);
    const interval = setInterval(cycle, 12000);
    return () => {
      clearTimeout(first);
      clearTimeout(hideTimer);
      clearInterval(interval);
    };
  }, [sales.length]);

  if (sales.length === 0) return null;
  const sale = sales[index];

  return (
    <div className={`social-proof${shown ? " show" : ""}`} aria-hidden={!shown}>
      <span className="social-proof-dot" aria-hidden="true" />
      <span className="social-proof-text">
        <strong>{sale.title}</strong> {t("social.justSold")}
      </span>
    </div>
  );
}
