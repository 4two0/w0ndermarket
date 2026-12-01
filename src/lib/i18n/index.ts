// Server- und Edge-taugliche Helfer mit expliziter Sprache (ohne Cookies/Header), z. B. für
// die Liefer-E-Mail (Sprache der Bestellung) oder die Middleware. Lädt alle Wörterbücher –
// daher nicht in Client Components importieren (dort useT()/useDurationLabel() nutzen).

import { isDurationCode } from "../durations";
import type { Locale } from "./config";
import { messages, type Messages, type Namespace } from "./messages";
import { createTranslator, type Translator } from "./translate";

export function translatorFor(locale: Locale): Translator<Messages>;
export function translatorFor<N extends Namespace>(locale: Locale, namespace: N): Translator<Messages[N]>;
export function translatorFor(locale: Locale, namespace?: Namespace) {
  const dict = messages[locale];
  return namespace ? createTranslator(locale, dict[namespace]) : createTranslator(locale, dict);
}

/** Anzeigename einer Laufzeit in der gegebenen Sprache; unbekannte Codes bleiben unverändert. */
export function durationLabelFor(locale: Locale, code: string | null | undefined): string {
  if (!code) return "";
  return isDurationCode(code) ? messages[locale].common.durations[code] : code;
}
