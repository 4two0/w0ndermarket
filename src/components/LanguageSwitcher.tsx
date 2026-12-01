"use client";

import { useFormStatus } from "react-dom";
import { setLocaleAction } from "@/lib/locale-actions";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";
import { useLocale, useT } from "@/lib/i18n/client";

// Kompakte Sprachauswahl (DE / EN / FR). Ein Formular mit drei Submit-Buttons:
// funktioniert per Tastatur und auch ohne JavaScript; die aktuelle Sprache ist mit
// aria-pressed markiert.

function Options({ current }: { current: Locale }) {
  const { pending } = useFormStatus();
  const t = useT("common");
  return (
    <>
      {LOCALES.map((code) => {
        const active = code === current;
        return (
          <button
            key={code}
            type="submit"
            name="locale"
            value={code}
            className="lang-opt"
            aria-pressed={active}
            aria-label={t("language.switchTo", { name: LOCALE_NAMES[code] })}
            title={LOCALE_NAMES[code]}
            lang={code}
            disabled={pending}
          >
            {code.toUpperCase()}
          </button>
        );
      })}
    </>
  );
}

export default function LanguageSwitcher({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const t = useT("common");
  return (
    <form action={setLocaleAction} className={`lang-switch${className ? ` ${className}` : ""}`}>
      <div role="group" aria-label={t("language.label")} className="lang-group">
        <Options current={locale} />
      </div>
    </form>
  );
}
