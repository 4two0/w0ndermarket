import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "w0nder.Market",
  description: "Gaming-Accounts & Mod-Menüs – geprüft, sofort geliefert.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="de">
      <head>
        <link rel="icon" href="/logo.png" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Orbitron:wght@600;700;800&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
