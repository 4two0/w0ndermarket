// Produktkatalog = Single Source of Truth fuer Preise.
// Der Server berechnet Betraege IMMER aus dieser Datei, nie aus Client-Daten.
// Preise in Cent (EUR), um Rundungsfehler zu vermeiden.

export type Category = "Gaming-Accounts" | "Mod-Menüs";

export interface Product {
  id: string;
  cat: Category;
  title: string;
  sub: string;
  priceCents: number;
  color: string;
  badge?: string;
  features: string[];
}

export const PRODUCTS: Product[] = [
  {
    id: "mc-full",
    cat: "Gaming-Accounts",
    title: "Minecraft Java – Full Access",
    sub: "Umbenennbar, Original-E-Mail",
    priceCents: 2490,
    color: "#1f8a4c",
    badge: "Bestseller",
    features: [
      "Vollzugriff inkl. Original-E-Mail",
      "Name alle 30 Tage änderbar",
      "Java + Bedrock gekoppelt",
      "Sofortlieferung per Dashboard",
    ],
  },
  {
    id: "val-full",
    cat: "Gaming-Accounts",
    title: "Valorant – Voll-Account",
    sub: "Viele Skins & Agenten, EU",
    priceCents: 5900,
    color: "#c23850",
    badge: "Premium",
    features: [
      "Zahlreiche Skins im Inventar",
      "Alle Agenten freigeschaltet",
      "Original-E-Mail inklusive",
      "Region EU",
    ],
  },
  {
    id: "ft-og",
    cat: "Gaming-Accounts",
    title: "Fortnite – OG-Account",
    sub: "Seltene Skins, rare Items",
    priceCents: 7900,
    color: "#5b4bd6",
    badge: "Selten",
    features: [
      "Seltene OG-Skins",
      "Hoher Account-Level",
      "E-Mail änderbar",
      "Vollständige Übergabe",
    ],
  },
  {
    id: "steam-bundle",
    cat: "Gaming-Accounts",
    title: "Steam – Games-Bundle",
    sub: "10+ Titel, hohes Level",
    priceCents: 4900,
    color: "#24507a",
    features: [
      "Über 10 Spiele enthalten",
      "Profil-Level 20+",
      "Vollzugriff mit Original-Mail",
      "Inkl. Wiederherstellungsdaten",
    ],
  },
  {
    id: "mm-gta",
    cat: "Mod-Menüs",
    title: "GTA V – Mod Menü (Lifetime)",
    sub: "PC, Solo & Online",
    priceCents: 2990,
    color: "#0f766e",
    badge: "Top",
    features: [
      "Lifetime-Lizenz an deine HWID",
      "Regelmäßige Updates",
      "Sofort-Freischaltung per Key",
      "Discord-Support",
    ],
  },
  {
    id: "mm-rust",
    cat: "Mod-Menüs",
    title: "Rust – Tool (30 Tage)",
    sub: "PC, monatliche Lizenz",
    priceCents: 1750,
    color: "#9a3412",
    features: [
      "30-Tage-Lizenz",
      "HWID-gebunden",
      "Key-Sofortlieferung",
      "Update-Garantie im Zeitraum",
    ],
  },
  {
    id: "mm-wz",
    cat: "Mod-Menüs",
    title: "Warzone – Menü (7 Tage)",
    sub: "PC, Testlizenz",
    priceCents: 990,
    color: "#1e40af",
    badge: "Einsteiger",
    features: [
      "7-Tage-Testlizenz",
      "Sofort-Key per Dashboard",
      "HWID-gebunden",
      "Einfache Einrichtung",
    ],
  },
  {
    id: "mm-fivem",
    cat: "Mod-Menüs",
    title: "FiveM – Menü (Lifetime)",
    sub: "PC, Singleplayer-Tools",
    priceCents: 3400,
    color: "#6d28d9",
    features: [
      "Lifetime-Lizenz",
      "HWID-gebunden",
      "Key-Sofortlieferung",
      "Regelmäßige Updates",
    ],
  },
];

export function getProduct(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}

export function formatEUR(cents: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}
