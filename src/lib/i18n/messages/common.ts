// Gemeinsame Texte (Shop, Konto, Admin). Deutsch ist die Quelle; en/fr müssen exakt
// dieselben Schlüssel haben (durch den Typ `typeof de` vom Compiler geprüft).

const de = {
  meta: {
    title: "w0nder.Market",
    description: "Gaming-Accounts & Mod-Menüs – geprüft, sofort geliefert.",
  },
  brand: {
    logoAlt: "w0nder.Market",
    home: "w0nder.Market – Startseite",
  },
  language: {
    label: "Sprache",
    switchTo: "Sprache wechseln: {name}",
  },
  /** Anzeigenamen der Laufzeit-Codes aus src/lib/durations.ts. */
  durations: {
    "3D": "3 Tage",
    "1W": "1 Woche",
    "1M": "1 Monat",
    LIFETIME: "Lifetime",
  },
  orderStatus: {
    PAID: "Bezahlt",
    REFUNDED: "Erstattet",
  },
  /** Markenbegriff für Käufer – bewusst in allen Sprachen gleich. */
  customer: "Customer",
  admin: "Admin",
  backToShop: "Zurück zum Shop",
  toShop: "Zum Shop",
  total: "Gesamt",
  pageTitle: "{title} – w0nder.Market",
  errors: {
    forbidden: "Nicht berechtigt.",
  },
};

const en: typeof de = {
  meta: {
    title: "w0nder.Market",
    description: "Gaming accounts & mod menus – verified and delivered instantly.",
  },
  brand: {
    logoAlt: "w0nder.Market",
    home: "w0nder.Market – home",
  },
  language: {
    label: "Language",
    switchTo: "Switch language: {name}",
  },
  durations: {
    "3D": "3 days",
    "1W": "1 week",
    "1M": "1 month",
    LIFETIME: "Lifetime",
  },
  orderStatus: {
    PAID: "Paid",
    REFUNDED: "Refunded",
  },
  customer: "Customer",
  admin: "Admin",
  backToShop: "Back to the shop",
  toShop: "Go to the shop",
  total: "Total",
  pageTitle: "{title} – w0nder.Market",
  errors: {
    forbidden: "Not authorised.",
  },
};

const fr: typeof de = {
  meta: {
    title: "w0nder.Market",
    description: "Comptes gaming et mod menus – vérifiés, livrés instantanément.",
  },
  brand: {
    logoAlt: "w0nder.Market",
    home: "w0nder.Market – accueil",
  },
  language: {
    label: "Langue",
    switchTo: "Changer de langue : {name}",
  },
  durations: {
    "3D": "3 jours",
    "1W": "1 semaine",
    "1M": "1 mois",
    LIFETIME: "À vie",
  },
  orderStatus: {
    PAID: "Payée",
    REFUNDED: "Remboursée",
  },
  customer: "Customer",
  admin: "Admin",
  backToShop: "Retour à la boutique",
  toShop: "Aller à la boutique",
  total: "Total",
  pageTitle: "{title} – w0nder.Market",
  errors: {
    forbidden: "Accès non autorisé.",
  },
};

const common = { de, en, fr };
export default common;
