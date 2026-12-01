// Sprach-Konfiguration – bewusst ohne "server-only" und ohne Node-APIs:
// wird von Server, Client und Middleware (Edge) genutzt.

/** Unterstützte Sprachen. Die erste ist NICHT automatisch der Standard – siehe DEFAULT_LOCALE. */
export const LOCALES = ["de", "en", "fr"] as const;

export type Locale = (typeof LOCALES)[number];

/** Standard- und Fallback-Sprache (Quelle aller Texte). */
export const DEFAULT_LOCALE: Locale = "de";

/** Cookie, in dem die gewählte Sprache gespeichert wird (1 Jahr). */
export const LOCALE_COOKIE = "wm_locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Anzeigenamen jeweils in der eigenen Sprache. */
export const LOCALE_NAMES: Record<Locale, string> = {
  de: "Deutsch",
  en: "English",
  fr: "Français",
};

/** BCP-47-Tags für Intl (Zahlen, Datum, Währung). */
export const INTL_TAGS: Record<Locale, string> = {
  de: "de-DE",
  en: "en-GB",
  fr: "fr-FR",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * Wählt die beste unterstützte Sprache aus einem Accept-Language-Header,
 * z. B. "fr-CH,fr;q=0.9,en;q=0.8" → "fr". Gibt null zurück, wenn nichts passt.
 */
export function matchAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const qParam = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const q = qParam ? Number(qParam.slice(2)) : 1;
      return { lang: tag.trim().toLowerCase().split("-")[0], q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((e) => e.lang && e.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const { lang } of ranked) {
    if (isLocale(lang)) return lang;
  }
  return null;
}

/** Reihenfolge: Cookie → Accept-Language → Standard ("de"). */
export function resolveLocale(cookieValue: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(cookieValue)) return cookieValue;
  return matchAcceptLanguage(acceptLanguage) ?? DEFAULT_LOCALE;
}
