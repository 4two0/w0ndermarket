// Gemeinsame Formatierungs-Helfer für Shop, Kundenkonto und Admin-Panel.
// Sprachabhängig (Zahlen-/Datumsformat), Währung bleibt immer EUR. Datum/Uhrzeit immer in
// Europe/Berlin, damit Server-Rendering und Browser dasselbe anzeigen.

import { DEFAULT_LOCALE, INTL_TAGS, type Locale } from "./i18n/config";

const TIME_ZONE = "Europe/Berlin";

export function formatEUR(cents: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(INTL_TAGS[locale], { style: "currency", currency: "EUR" }).format(cents / 100);
}

export function formatNumber(n: number, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(INTL_TAGS[locale]).format(n);
}

export function formatDate(d: Date | string, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(INTL_TAGS[locale], { dateStyle: "medium", timeZone: TIME_ZONE }).format(new Date(d));
}

export function formatDateTime(d: Date | string, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(INTL_TAGS[locale], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  }).format(new Date(d));
}

export interface Formatters {
  locale: Locale;
  eur: (cents: number) => string;
  number: (n: number) => string;
  date: (d: Date | string) => string;
  dateTime: (d: Date | string) => string;
}

/** An eine Sprache gebundene Formatierer (Server: getFormat(), Client: useFormat()). */
export function createFormatters(locale: Locale): Formatters {
  const eur = new Intl.NumberFormat(INTL_TAGS[locale], { style: "currency", currency: "EUR" });
  const num = new Intl.NumberFormat(INTL_TAGS[locale]);
  const date = new Intl.DateTimeFormat(INTL_TAGS[locale], { dateStyle: "medium", timeZone: TIME_ZONE });
  const dateTime = new Intl.DateTimeFormat(INTL_TAGS[locale], {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  });
  return {
    locale,
    eur: (cents) => eur.format(cents / 100),
    number: (n) => num.format(n),
    date: (d) => date.format(new Date(d)),
    dateTime: (d) => dateTime.format(new Date(d)),
  };
}

/** Product.features ist in der DB ein JSON-Array-String. */
export function parseFeatures(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}
