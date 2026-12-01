import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { INTL_TAGS, LOCALE_COOKIE, resolveLocale, type Locale } from "./config";
import { durationLabelFor, translatorFor } from "./index";
import type { Messages, Namespace } from "./messages";
import type { Translator } from "./translate";
import { createFormatters, type Formatters } from "../format";

// Sprache und Übersetzungen für Server Components, Server Actions und Route Handler.
// Reihenfolge: Cookie "wm_locale" → Accept-Language → "de".

export const getLocale = cache(async (): Promise<Locale> => {
  return resolveLocale(cookies().get(LOCALE_COOKIE)?.value, headers().get("accept-language"));
});

export async function getT(): Promise<Translator<Messages>>;
export async function getT<N extends Namespace>(namespace: N): Promise<Translator<Messages[N]>>;
export async function getT(namespace?: Namespace) {
  const locale = await getLocale();
  return namespace ? translatorFor(locale, namespace) : translatorFor(locale);
}

/** Formatierer (EUR, Datum, Zahl) für die aktuelle Sprache. */
export async function getFormat(): Promise<Formatters> {
  return createFormatters(await getLocale());
}

/** Laufzeit-Anzeigename in der aktuellen Sprache. */
export async function getDurationLabel(): Promise<(code: string | null | undefined) => string> {
  const locale = await getLocale();
  return (code) => durationLabelFor(locale, code);
}

/** Intl-Tag der aktuellen Sprache, z. B. für localeCompare. */
export async function getIntlTag(): Promise<string> {
  return INTL_TAGS[await getLocale()];
}
