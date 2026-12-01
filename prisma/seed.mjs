// w0nder.Market – Seed-Skript (idempotent, beliebig oft ausführbar).
//   npm run db:seed
//
// 1. Legt die Start-Produkte und ihre Laufzeit-Varianten an bzw. aktualisiert sie (IDs bleiben stabil).
// 2. Legt Demo-Keys an – aber nur für Varianten (Laufzeiten), die noch GAR KEINE Keys haben.
// 3. Legt den Admin-User aus ADMIN_EMAIL / ADMIN_PASSWORD an bzw. aktualisiert ihn.

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// .env / .env.local einlesen, falls die Variablen nicht schon gesetzt sind
// (Node lädt .env nicht von selbst; bereits gesetzte Werte haben Vorrang).
function loadEnvFile(file) {
  const full = path.join(ROOT, file);
  if (!existsSync(full)) return;
  for (const line of readFileSync(full, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const [, name, rawValue] = m;
    if (process.env[name] !== undefined) continue;
    let value = rawValue.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "");
    }
    process.env[name] = value;
  }
}
loadEnvFile(".env.local");
loadEnvFile(".env");

const db = new PrismaClient();

// Laufzeiten – muss zu src/lib/durations.ts passen (Seed läuft als reines Node-Skript ohne TS).
const DURATIONS = ["3D", "1W", "1M", "LIFETIME"];
const MOD_MENU_CATEGORY = "Mod-Menüs";

// Preisstaffel für Mod-Menüs, abgeleitet vom Lifetime-Preis (= bisheriger Produktpreis).
const PRICE_LADDER = { "3D": 0.15, "1W": 0.25, "1M": 0.45, LIFETIME: 1 };

/** Rundet einen Cent-Betrag auf den nächstgelegenen Preis mit Endung ,49 oder ,99 (mind. 0,99 €). */
function roundToPricePoint(cents) {
  const euros = Math.floor(cents / 100);
  const candidates = [(euros - 1) * 100 + 99, euros * 100 + 49, euros * 100 + 99].filter((c) => c >= 99);
  if (candidates.length === 0) return 99;
  return candidates.reduce((best, c) => (Math.abs(c - cents) < Math.abs(best - cents) ? c : best));
}

/** Varianten eines Produkts: Mod-Menüs alle vier Laufzeiten, Accounts nur Lifetime. */
function variantsFor(p) {
  if (p.category !== MOD_MENU_CATEGORY) return [{ duration: "LIFETIME", priceCents: p.lifetimeCents }];
  return DURATIONS.map((duration) => ({
    duration,
    priceCents:
      duration === "LIFETIME" ? p.lifetimeCents : roundToPricePoint(p.lifetimeCents * PRICE_LADDER[duration]),
  }));
}

const PRODUCTS = [
  {
    id: "mc-full",
    category: "Gaming-Accounts",
    title: "Minecraft Java – Full Access",
    subtitle: "Umbenennbar, Original-E-Mail",
    lifetimeCents: 2490,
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
    category: "Gaming-Accounts",
    title: "Valorant – Voll-Account",
    subtitle: "Viele Skins & Agenten, EU",
    lifetimeCents: 5900,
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
    category: "Gaming-Accounts",
    title: "Fortnite – OG-Account",
    subtitle: "Seltene Skins, rare Items",
    lifetimeCents: 7900,
    color: "#5b4bd6",
    badge: "Selten",
    features: ["Seltene OG-Skins", "Hoher Account-Level", "E-Mail änderbar", "Vollständige Übergabe"],
  },
  {
    id: "steam-bundle",
    category: "Gaming-Accounts",
    title: "Steam – Games-Bundle",
    subtitle: "10+ Titel, hohes Level",
    lifetimeCents: 4900,
    color: "#24507a",
    badge: null,
    features: [
      "Über 10 Spiele enthalten",
      "Profil-Level 20+",
      "Vollzugriff mit Original-Mail",
      "Inkl. Wiederherstellungsdaten",
    ],
  },
  {
    id: "demo-lizenz-a",
    category: "Mod-Menüs",
    title: "Beispiel-Lizenz A",
    subtitle: "Platzhalter – im Admin-Panel ersetzen",
    lifetimeCents: 2990,
    color: "#0f766e",
    badge: "Demo",
    features: ["Laufzeit wählbar: 3 Tage bis Lifetime", "Sofort-Freischaltung per Key", "Platzhaltertext"],
  },
  {
    id: "demo-lizenz-b",
    category: "Mod-Menüs",
    title: "Beispiel-Lizenz B",
    subtitle: "Platzhalter – im Admin-Panel ersetzen",
    lifetimeCents: 1750,
    color: "#9a3412",
    badge: null,
    features: ["Laufzeit wählbar: 3 Tage bis Lifetime", "Key-Sofortlieferung", "Platzhaltertext"],
  },
  {
    id: "demo-lizenz-c",
    category: "Mod-Menüs",
    title: "Beispiel-Lizenz C",
    subtitle: "Platzhalter – im Admin-Panel ersetzen",
    lifetimeCents: 990,
    color: "#1e40af",
    badge: null,
    features: ["Laufzeit wählbar: 3 Tage bis Lifetime", "Key-Sofortlieferung", "Platzhaltertext"],
  },
  {
    id: "demo-lizenz-d",
    category: "Mod-Menüs",
    title: "Beispiel-Lizenz D",
    subtitle: "Platzhalter – im Admin-Panel ersetzen",
    lifetimeCents: 3400,
    color: "#6d28d9",
    badge: null,
    features: ["Laufzeit wählbar: 3 Tage bis Lifetime", "Key-Sofortlieferung", "Platzhaltertext"],
  },
];

// Demo-Keys. Nur zum Testen – vor dem Live-Betrieb im Admin-Panel löschen und durch
// echte Keys/Zugangsdaten ersetzen.
// - Accounts: Keys landen im Lifetime-Pool.
// - Mod-Menüs: je Laufzeit 2 Keys, Basis-Key + Laufzeit-Suffix (z. B. DEMO-A-0001-1M).
const DEMO_ACCOUNT_KEYS = {
  "mc-full": ["MC-DEMO-AAAA-1111", "MC-DEMO-BBBB-2222"],
  "val-full": ["VAL-DEMO-CCCC-3333"],
  "ft-og": ["FT-DEMO-DDDD-4444"],
  "steam-bundle": ["STEAM-DEMO-EEEE-5555"],
};
const DEMO_MOD_MENU_BASE_KEYS = {
  "demo-lizenz-a": ["DEMO-A-0001", "DEMO-A-0002"],
  "demo-lizenz-b": ["DEMO-B-0001", "DEMO-B-0002"],
  "demo-lizenz-c": ["DEMO-C-0001", "DEMO-C-0002"],
  "demo-lizenz-d": ["DEMO-D-0001", "DEMO-D-0002"],
};

function demoKeysFor(productId, duration) {
  if (DEMO_ACCOUNT_KEYS[productId]) return duration === "LIFETIME" ? DEMO_ACCOUNT_KEYS[productId] : [];
  return (DEMO_MOD_MENU_BASE_KEYS[productId] ?? []).map((base) => `${base}-${duration}`);
}

async function seedProducts() {
  let variantCount = 0;
  for (const [index, p] of PRODUCTS.entries()) {
    const data = {
      category: p.category,
      title: p.title,
      subtitle: p.subtitle,
      color: p.color,
      badge: p.badge,
      features: JSON.stringify(p.features),
      sortOrder: index,
    };
    // Beim Update bleibt "active" unangetastet, damit im Admin-Panel deaktivierte
    // Produkte durch einen erneuten Seed nicht wieder sichtbar werden.
    await db.product.upsert({
      where: { id: p.id },
      create: { id: p.id, active: true, ...data },
      update: data,
    });

    // Varianten: Preis wird aktualisiert, "active" bleibt beim Update unangetastet.
    for (const v of variantsFor(p)) {
      await db.productVariant.upsert({
        where: { productId_duration: { productId: p.id, duration: v.duration } },
        create: { productId: p.id, duration: v.duration, priceCents: v.priceCents, active: true },
        update: { priceCents: v.priceCents },
      });
      variantCount++;
    }
  }
  console.log(`[seed] Produkte: ${PRODUCTS.length} angelegt/aktualisiert, ${variantCount} Laufzeit-Varianten.`);
}

async function seedKeys() {
  let inserted = 0;
  const variants = await db.productVariant.findMany({
    where: { productId: { in: PRODUCTS.map((p) => p.id) } },
    select: { id: true, productId: true, duration: true },
  });
  for (const v of variants) {
    const values = demoKeysFor(v.productId, v.duration);
    if (values.length === 0) continue;
    const existing = await db.licenseKey.count({ where: { variantId: v.id } });
    if (existing > 0) {
      console.log(`[seed] Keys: ${v.productId} · ${v.duration} hat bereits ${existing} Key(s) – übersprungen.`);
      continue;
    }
    await db.licenseKey.createMany({
      data: values.map((value) => ({ productId: v.productId, variantId: v.id, value })),
    });
    inserted += values.length;
    console.log(`[seed] Keys: ${values.length} Demo-Key(s) für ${v.productId} · ${v.duration} angelegt.`);
  }
  console.log(`[seed] Keys: ${inserted} Demo-Key(s) insgesamt neu angelegt.`);
}

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email) {
    console.log("[seed] Admin: ADMIN_EMAIL ist leer – Admin-User wird nicht angelegt.");
    return;
  }
  if (password.length < 8) {
    console.log(
      "[seed] Admin: ADMIN_PASSWORD fehlt oder ist kürzer als 8 Zeichen – Admin-User wird nicht angelegt."
    );
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await db.user.upsert({
    where: { email },
    create: { email, name: "Admin", passwordHash, role: "ADMIN" },
    update: { passwordHash, role: "ADMIN", banned: false },
  });
  console.log(`[seed] Admin: ${user.email} angelegt/aktualisiert (Rolle ADMIN).`);
}

async function main() {
  await seedProducts();
  await seedKeys();
  await seedAdmin();
  console.log("[seed] Fertig.");
}

main()
  .catch((err) => {
    console.error("[seed] Fehlgeschlagen:", err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
