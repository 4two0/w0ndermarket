import type { Metadata } from "next";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n/client";
import { messages } from "@/lib/i18n/messages";
import { getLocale, getT } from "@/lib/i18n/server";
import PromoBanner from "@/components/PromoBanner";
import Footer from "@/components/Footer";
import VerifyBanner from "@/components/auth/VerifyBanner";
import PwaRegister from "@/components/PwaRegister";
import CookieConsent from "@/components/CookieConsent";
import SpaceBackground from "@/components/SpaceBackground";
import { getThemeVars } from "@/lib/settings";

// Verhindert ein Aufblitzen des falschen Themes: setzt data-theme VOR dem ersten Paint
// aus dem gespeicherten Wert (localStorage "wm-theme"), sonst Systempräferenz.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("wm-theme");if(!t){t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}document.documentElement.setAttribute("data-theme",t);}catch(e){}})();`;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("common");
  return {
    title: t("meta.title"),
    description: t("meta.description"),
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  // [THEME] Im Admin gewählte Akzentfarben als CSS-Variablen aufs <html> legen
  // (leer = Standardfarben aus globals.css, inkl. Light-Mode).
  const themeVars = await getThemeVars();

  return (
    <html lang={locale} suppressHydrationWarning style={themeVars as React.CSSProperties}>
      <head>
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="icon" href="/logo.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content="#2563eb" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Orbitron:wght@600;700;800&display=swap"
        />
      </head>
      <body>
        <I18nProvider locale={locale} messages={messages[locale]}>
          {/* [LOOK] Globaler Weltraum-Hintergrund (Nebel + Sterne) hinter allem. */}
          <SpaceBackground />
          <PwaRegister />
          {/* Globales Aktionsbanner (nur wenn im Admin aktiviert) ganz oben. */}
          <PromoBanner />
          {/* Hinweis auf noch nicht bestätigte E-Mail – direkt über dem Inhalt. */}
          <VerifyBanner />
          <div className="app-shell">{children}</div>
          <Footer />
          {/* Cookie-/Datenschutz-Hinweis (DSGVO) – einmalig, speichert die Wahl lokal. */}
          <CookieConsent />
        </I18nProvider>
      </body>
    </html>
  );
}
