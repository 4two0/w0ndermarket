"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { isDurationCode } from "../durations";
import { createFormatters, type Formatters } from "../format";
import { DEFAULT_LOCALE, type Locale } from "./config";
import type { Messages, Namespace } from "./messages";
import { createTranslator, type Translator } from "./translate";

// Übersetzungen in Client Components. Das Root-Layout reicht die Texte der aktuellen
// Sprache an den Provider weiter – es landen also nie alle Sprachen im Browser.

type I18nValue = { locale: Locale; messages: Messages };

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: Messages;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ locale, messages }), [locale, messages]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useT/useLocale müssen innerhalb von <I18nProvider> verwendet werden.");
  return ctx;
}

export function useLocale(): Locale {
  return useContext(I18nContext)?.locale ?? DEFAULT_LOCALE;
}

export function useT(): Translator<Messages>;
export function useT<N extends Namespace>(namespace: N): Translator<Messages[N]>;
export function useT(namespace?: Namespace) {
  const { locale, messages } = useI18n();
  return useMemo(
    () => (namespace ? createTranslator(locale, messages[namespace]) : createTranslator(locale, messages)),
    [locale, messages, namespace]
  );
}

/** Formatierer (EUR, Datum, Zahl) für die aktuelle Sprache. */
export function useFormat(): Formatters {
  const locale = useLocale();
  return useMemo(() => createFormatters(locale), [locale]);
}

/** Laufzeit-Code → Anzeigename in der aktuellen Sprache (unbekannte Codes unverändert). */
export function useDurationLabel(): (code: string | null | undefined) => string {
  const { messages } = useI18n();
  return useMemo(
    () => (code: string | null | undefined) => {
      if (!code) return "";
      return isDurationCode(code) ? messages.common.durations[code] : code;
    },
    [messages]
  );
}
