// w0nder.Market – Seed-Skript (idempotent, beliebig oft ausführbar).
//   npm run db:seed
//
// 1. Legt die Start-Produkte an bzw. aktualisiert sie (IDs bleiben stabil).
// 2. Legt Demo-Keys an – aber nur für Produkte, die noch GAR KEINE Keys haben.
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

const PRODUCTS = [
  {
    id: "mc-full",
    category: "Gaming-Accounts",
    title: "Minecraft Java – Full Access",
    subtitle: "Umbenennbar, Original-E-Mail",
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
    category: "Gaming-Accounts",
    title: "Valorant – Voll-Account",
    subtitle: "Viele Skins & Agenten, EU",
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
    category: "Gaming-Accounts",
    title: "Fortnite – OG-Account",
    subtitle: "Seltene Skins, rare Items",
    priceCents: 7900,
    color: "#5b4bd6",
    badge: "Selten",
    features: ["Seltene OG-Skins", "Hoher Account-Level", "E-Mail änderbar", "Vollständige Übergabe"],
  },
  {
    id: "steam-bundle",
    category: "Gaming-Accounts",
    title: "Steam – Games-Bundle",
    subtitle: "10+ Titel, hohes Level",
    priceCents: 4900,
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
    id: "mm-gta",
    category: "Mod-Menüs",
    title: "GTA V – Mod Menü (Lifetime)",
    subtitle: "PC, Solo & Online",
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
    category: "Mod-Menüs",
    title: "Rust – Tool (30 Tage)",
    subtitle: "PC, monatliche Lizenz",
    priceCents: 1750,
    color: "#9a3412",
    badge: null,
    features: ["30-Tage-Lizenz", "HWID-gebunden", "Key-Sofortlieferung", "Update-Garantie im Zeitraum"],
  },
  {
    id: "mm-wz",
    category: "Mod-Menüs",
    title: "Warzone – Menü (7 Tage)",
    subtitle: "PC, Testlizenz",
    priceCents: 990,
    color: "#1e40af",
    badge: "Einsteiger",
    features: ["7-Tage-Testlizenz", "Sofort-Key per Dashboard", "HWID-gebunden", "Einfache Einrichtung"],
  },
  {
    id: "mm-fivem",
    category: "Mod-Menüs",
    title: "FiveM – Menü (Lifetime)",
    subtitle: "PC, Singleplayer-Tools",
    priceCents: 3400,
    color: "#6d28d9",
    badge: null,
    features: ["Lifetime-Lizenz", "HWID-gebunden", "Key-Sofortlieferung", "Regelmäßige Updates"],
  },
];

// Demo-Keys (ehemals data/keys.json). Nur zum Testen – vor dem Live-Betrieb im
// Admin-Panel löschen und durch echte Keys/Zugangsdaten ersetzen.
const DEMO_KEYS = {
  "mc-full": ["MC-DEMO-AAAA-1111", "MC-DEMO-BBBB-2222"],
  "val-full": ["VAL-DEMO-CCCC-3333"],
  "ft-og": ["FT-DEMO-DDDD-4444"],
  "steam-bundle": ["STEAM-DEMO-EEEE-5555"],
  "mm-gta": ["GTA-DEMO-FFFF-6666", "GTA-DEMO-GGGG-7777", "GTA-DEMO-HHHH-8888"],
  "mm-rust": ["RUST-DEMO-IIII-9999"],
  "mm-wz": ["WZ-DEMO-JJJJ-0000"],
  "mm-fivem": ["FIVEM-DEMO-KKKK-1212"],
};

async function seedProducts() {
  for (const [index, p] of PRODUCTS.entries()) {
    const data = {
      category: p.category,
      title: p.title,
      subtitle: p.subtitle,
      priceCents: p.priceCents,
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
  }
  console.log(`[seed] Produkte: ${PRODUCTS.length} angelegt/aktualisiert.`);
}

async function seedKeys() {
  let inserted = 0;
  for (const [productId, values] of Object.entries(DEMO_KEYS)) {
    const existing = await db.licenseKey.count({ where: { productId } });
    if (existing > 0) {
      console.log(`[seed] Keys: ${productId} hat bereits ${existing} Key(s) – übersprungen.`);
      continue;
    }
    await db.licenseKey.createMany({ data: values.map((value) => ({ productId, value })) });
    inserted += values.length;
    console.log(`[seed] Keys: ${values.length} Demo-Key(s) für ${productId} angelegt.`);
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
