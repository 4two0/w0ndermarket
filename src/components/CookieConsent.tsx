"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";

// DSGVO-Hinweis: einmalig einblenden, Wahl in localStorage merken. Es werden ohnehin nur
// technisch notwendige Cookies gesetzt, daher reicht ein Hinweis mit „Verstanden".

const KEY = "wm-cookie-consent";

export default function CookieConsent() {
  const t = useT("home");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setVisible(true);
    } catch {
      /* ignore */
    }
  }, []);

  if (!visible) return null;

  function accept() {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* ignore */
    }
    setVisible(false);
  }

  return (
    <div className="cookie-bar" role="dialog" aria-live="polite">
      <p className="cookie-text">
        {t("cookie.text")}{" "}
        <Link href="/legal/datenschutz" className="cookie-link">
          {t("cookie.privacy")}
        </Link>
      </p>
      <button type="button" className="btn-primary cookie-accept" onClick={accept}>
        {t("cookie.accept")}
      </button>
    </div>
  );
}
