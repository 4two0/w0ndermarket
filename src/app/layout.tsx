import type { Metadata } from "next";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n/client";
import { messages } from "@/lib/i18n/messages";
import { getLocale, getT } from "@/lib/i18n/server";
import PromoBanner from "@/components/PromoBanner";
import Footer from "@/components/Footer";
import VerifyBanner from "@/components/auth/VerifyBanner";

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

  return (
    <html lang={locale}>
      <head>
        <link rel="icon" href="/logo.png" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Orbitron:wght@600;700;800&display=swap"
        />
      </head>
      <body>
        <I18nProvider locale={locale} messages={messages[locale]}>
          {/* Globales Aktionsbanner (nur wenn im Admin aktiviert) ganz oben. */}
          <PromoBanner />
          {/* Hinweis auf noch nicht bestätigte E-Mail – direkt über dem Inhalt. */}
          <VerifyBanner />
          <div className="app-shell">{children}</div>
          <Footer />
        </I18nProvider>
      </body>
    </html>
  );
}
