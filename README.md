# w0nder.Market

Shop für Gaming-Accounts & Mod-Menüs mit Stripe-Zahlung, automatischer
Key-/Account-Lieferung, Kundenkonto und Admin-Panel. Gebaut mit **Next.js 14**
(App Router, TypeScript), **Prisma** und **SQLite**.

## Funktionen

### Shop
- Produktkatalog aus der Datenbank, mit Kategorien und Filter (Chrome-/Blau-Design, Logo)
- **Laufzeiten** (3 Tage, 1 Woche, 1 Monat, Lifetime) mit eigenem Preis und eigenem Key-Pool je
  Laufzeit – Karte zeigt „ab {günstigster Preis}“, im Detail wählt man die Laufzeit (siehe unten)
- Live-Bestand je Laufzeit aus dem Key-Pool: „nur N übrig“ bei 1–3 freien Keys, „Ausverkauft“ bei 0
  (Laufzeit-Button gesperrt, Checkout lehnt zu große Mengen ab)
- Warenkorb im Browser, eine Zeile pro Produkt + Laufzeit (bereinigt sich selbst, wenn Produkte
  bzw. Laufzeiten deaktiviert oder ausverkauft sind)
- Kopfzeile mit Warenkorb sowie „Login“/„Registrieren“ bzw. „Mein Konto“ (und „Admin“ für Admins)
- Startseite zeigt die Anzahl der **Customer** live aus der Datenbank
- **Stripe Checkout** (gehostete Bezahlseite – keine Kartendaten auf dem eigenen Server),
  Preise kommen immer aus der Datenbank, nie vom Browser
- **Automatische Lieferung**: nach bezahlter Zahlung wird pro gekaufter Einheit ein
  Lizenz-Key/Zugangsdatensatz aus dem Pool zugewiesen, auf der Erfolgsseite angezeigt
  und optional per E-Mail verschickt
- Idempotente Lieferung in einer Datenbank-Transaktion (Webhook + Erfolgsseite liefern nie doppelt aus)

### Kundenkonto (`/account`)
- Registrierung (`/register`), Login (`/login`), Logout (`/logout`)
- Übersicht mit Customer-Status, Bestellhistorie (`/account/orders`) inkl. Keys jeder Bestellung
- Einstellungen: Profil (Name/E-Mail) und Passwort ändern
- Bestellungen erscheinen im Konto, wenn beim Kauf eingeloggt eingekauft wurde.
  Gastbestellungen werden aus Sicherheitsgründen **nicht** nachträglich per E-Mail-Adresse
  verknüpft (E-Mail-Adressen sind nicht verifiziert – sonst könnte jemand mit einer
  fremden Adresse fremde Keys sehen).

### Admin-Panel (`/admin`, nur Rolle ADMIN)
- Kennzahlen: Umsatz heute / 30 Tage / gesamt, Bestellungen, Benutzer, Customer
- Produkte anlegen, bearbeiten, aktivieren/deaktivieren, sortieren – inkl. Laufzeiten mit Preisen
- Key-Pool pro Produkt und Laufzeit pflegen (Keys/Zugangsdaten hinzufügen, freie Keys löschen, Bestand sehen)
- Dashboard warnt bei jeder aktiven Laufzeit mit weniger als 3 freien Keys („Produkt · Laufzeit“)
- Bestellungen ansehen, als erstattet bzw. wieder als bezahlt markieren
- Benutzer verwalten: sperren/entsperren, Admin-Rechte vergeben/entziehen

### Laufzeiten (Varianten)

Jedes Produkt wird in einer oder mehreren **Laufzeiten** verkauft. Jede Laufzeit ist ein
eigener Datensatz (`ProductVariant`) mit **eigenem Preis** und **eigenem Key-Pool** – ein
3-Tage-Key ist also ein anderer Key als ein Lifetime-Key.

| Code | Deutsch | English | Français |
|---|---|---|---|
| `3D` | 3 Tage | 3 days | 3 jours |
| `1W` | 1 Woche | 1 week | 1 semaine |
| `1M` | 1 Monat | 1 month | 1 mois |
| `LIFETIME` | Lifetime | Lifetime | À vie |

Codes und Reihenfolge stehen zentral in `src/lib/durations.ts`, die Anzeigenamen je Sprache in
`src/lib/i18n/messages/common.ts` (Abschnitt `durations`).

- **Welche Laufzeiten ein Produkt hat**, legst du im Admin-Panel unter *Produkte → Bearbeiten*
  im Abschnitt „Laufzeiten & Preise“ fest: pro Laufzeit „angeboten“, Preis (`12,99` oder `12.99`,
  mindestens 0,50 €) und „aktiv“. Neue Produkte der Kategorie „Mod-Menüs“ starten mit allen vier
  Laufzeiten, alle anderen nur mit Lifetime.
- Entfernst du eine Laufzeit, die schon Keys oder Bestellungen hat, wird sie **deaktiviert statt
  gelöscht** (Bestellhistorie und Keys bleiben erhalten). Inaktive Laufzeiten sind im Shop unsichtbar.
- Der Shop zeigt auf der Karte „ab {günstigster aktiver Preis}“ (bei nur einer Laufzeit den Preis
  direkt); ein Produkt ohne freie Keys in allen aktiven Laufzeiten ist „Ausverkauft“. Produkte ganz
  ohne aktive Laufzeit erscheinen nicht im Shop.
- Checkout und Lieferung arbeiten pro Laufzeit: Preis kommt aus der Variante in der DB, die
  Stripe-Position heißt z. B. „GTA V – Mod Menü · 1 Monat“ (Laufzeit in der Sprache des Käufers), der Key kommt aus dem Pool genau dieser
  Laufzeit, und die Bestellung speichert die Laufzeit (Erfolgsseite, Mail, Kundenkonto, Admin).

### Die „Customer“-Regel
Jeder registrierte Benutzer ist zunächst normaler **User**. Sobald eine Bestellung
bezahlt und ausgeliefert wird, die diesem Konto gehört (Kauf im eingeloggten Zustand),
wird beim Konto einmalig `customerSince` auf den Zeitpunkt des ersten Kaufs gesetzt –
ab dann ist er **Customer**. Der Status bleibt auch nach einer Erstattung bestehen.
Die Customer-Zahl auf der Startseite zählt alle Konten mit gesetztem `customerSince`.

### Sprachen (Deutsch, English, Français)

Die ganze Seite – Shop, Warenkorb, Erfolgsseite, Login/Registrierung, Kundenkonto, Admin-Panel,
Meldungen der Server Actions, Checkout-Fehler, Liefer-E-Mail und Seitentitel – gibt es auf
**Deutsch (Standard)**, **Englisch** und **Französisch**. Ohne zusätzliche Pakete und ohne
Sprach-Präfix in der URL:

- **Auswahl:** Sprachumschalter *DE / EN / FR* in der Shop-Kopfzeile, im Kundenkonto, auf
  Login/Registrierung und in der Admin-Seitenleiste. Die Wahl landet im Cookie `wm_locale`
  (1 Jahr) – der Umschalter ist ein normales Formular und funktioniert auch ohne JavaScript.
- **Erkennung:** Cookie `wm_locale` → `Accept-Language` des Browsers → Deutsch.
- **Zahlen und Datum** werden je Sprache formatiert (`de-DE`, `en-GB`, `fr-FR`), die Währung bleibt
  immer EUR, Uhrzeiten immer in Europe/Berlin.
- **Checkout:** Stripe-Positionen (Laufzeit) und die Stripe-Bezahlseite erscheinen in der Sprache
  des Käufers; die Sprache wird als `locale` in den Session-Metadaten gespeichert, damit die
  Liefer-E-Mail sie verwendet (ältere Sessions ohne `locale`: Deutsch).
- **Nicht übersetzt (bewusst):** Produktnamen, Untertitel, Features, Kategorien und Badges – sie
  erscheinen so, wie sie im Admin-Panel eingetragen wurden. Der Begriff **Customer** bleibt in allen
  Sprachen gleich. Server-Logs und die (nur für Stripe bestimmten) Antworten von `/api/webhook`
  bleiben deutsch.

**Aufbau** (`src/lib/i18n/`):

| Datei | Zweck |
|---|---|
| `config.ts` | Sprachen, Standard, Cookie-Name, Anzeigenamen, Intl-Tags, Accept-Language-Auswertung |
| `messages/{common,shop,auth,account,admin}.ts` | Wörterbücher je Bereich, jeweils `{ de, en, fr }` |
| `translate.ts` | `{name}`-Platzhalter, Plural (`{ one, other }` über `Intl.PluralRules`), Rich-Text (`<link>…</link>`) |
| `server.ts` | `getLocale()`, `getT(namespace?)`, `getFormat()`, `getDurationLabel()` – für Server Components, Actions, Route Handler |
| `client.tsx` | `I18nProvider`, `useT(namespace?)`, `useLocale()`, `useFormat()`, `useDurationLabel()` |
| `index.ts` | `translatorFor(locale)` / `durationLabelFor(locale, code)` mit fester Sprache (z. B. E-Mail) |

Deutsch ist die Quelle: `en` und `fr` sind als `typeof de` typisiert, d. h. `npx tsc --noEmit`
meldet fehlende oder überzählige Schlüssel, und `t("…")` akzeptiert nur existierende Pfade.

```tsx
// Server Component / Server Action
const t = await getT("shop");
t("catalog.offers", { count: 3 }); // "3 Angebote" / "3 items" / "3 offres"

// Client Component
const t = useT("shop");
const fmt = useFormat();
t("price.from", { price: fmt.eur(499) }); // "ab 4,99 €" / "from €4.99" / "à partir de 4,99 €"
```

**Neue Sprache hinzufügen** (Beispiel Spanisch `es`):

1. In `src/lib/i18n/config.ts` `"es"` zu `LOCALES` hinzufügen und bei `LOCALE_NAMES`
   (`"Español"`) sowie `INTL_TAGS` (`"es-ES"`) ergänzen.
2. In jeder Datei unter `src/lib/i18n/messages/` ein `const es: typeof de = { … }` mit allen
   Texten anlegen und im Export ergänzen: `{ de, en, fr, es }`.
3. In `src/lib/i18n/messages/index.ts` `es: build("es")` zu `messages` hinzufügen.
4. `npx tsc --noEmit` ausführen – der Compiler zeigt jede fehlende Stelle an. Der Umschalter
   zeigt die neue Sprache automatisch (`ES`). Für die Stripe-Bezahlseite muss der Code ein von
   Stripe unterstützter `locale`-Wert sein (`es` ist es).

## ⚠️ Wichtig: Stripe und diese Produktkategorie

Stripe verbietet in den [Restricted Businesses](https://stripe.com/de/legal/restricted-businesses)
unter anderem den Verkauf von **Spiele-Accounts** und von **Cheats / Hacking-Tools / Mod-Menüs**.
Wird das erkannt, sperrt Stripe das Konto in der Regel und friert Guthaben ein.
Diese Software täuscht Stripe **nicht** – Produkte werden mit ihrem echten Namen
übergeben. Kläre die Zulässigkeit vor dem Live-Betrieb mit Stripe ab bzw. nutze für
diese Kategorie einen auf digitale Güter spezialisierten Anbieter (z. B. Sellix/SellAuth)
oder Krypto. Der Stripe-Teil hier funktioniert technisch sofort, sobald du gültige Keys einträgst.

## Lokal starten

```bash
npm install
cp .env.example .env         # Werte eintragen (siehe unten), v. a. AUTH_SECRET
npx prisma db push           # Datenbank-Tabellen anlegen/aktualisieren
npm run db:seed              # Start-Produkte, Laufzeiten, Demo-Keys und Admin-User anlegen
npm run dev                  # http://localhost:3000
```

Ohne Stripe-Keys läuft die Seite inkl. Konto und Admin-Panel, nur der Checkout ist deaktiviert.

### Entwicklungs-Datenbank neu aufsetzen

Das Projekt nutzt `prisma db push` (kein Migrations-Ordner). Enthält die lokale Datenbank nur
Demo-Daten, setzt man sie nach Schema-Änderungen am einfachsten komplett neu auf:

```bash
npx prisma db push --force-reset   # LÖSCHT alle Daten und legt die Tabellen neu an
npm run db:seed                    # Produkte, Laufzeiten, Demo-Keys, Admin
```

Der Seed ist idempotent – ein zweiter Lauf legt nichts doppelt an.

> ⚠️ **Bestehende Live-Datenbank und die Laufzeiten:** Mit Einführung der Laufzeiten ist
> `Product.priceCents` entfallen und jeder Key braucht eine Laufzeit (`LicenseKey.variantId`).
> `npx prisma db push` kann eine Datenbank mit vorhandenen Keys deshalb nicht ohne Datenverlust
> umstellen (Prisma bricht mit einer Warnung ab). Auf einem Server mit echten Bestellungen/Keys:
> vorher sichern und die Daten gezielt überführen (Varianten anlegen, Keys einer Variante zuordnen),
> statt `--force-reset` zu verwenden.

> Prisma liest die `DATABASE_URL` aus `.env`. Next.js liest zusätzlich `.env.local`;
> am einfachsten alle Werte in `.env` pflegen.

## Umgebungsvariablen (.env)

| Variable | Zweck |
|---|---|
| `DATABASE_URL` | SQLite-Datei, Standard `file:./data/app.db` (Pfad relativ zu `prisma/` → Datei liegt in `prisma/data/app.db`) |
| `AUTH_SECRET` | Geheimer Schlüssel für Login-Sessions, mind. 32 Zeichen. Erzeugen: `openssl rand -base64 48` |
| `ADMIN_EMAIL` | Diese E-Mail wird bei Registrierung bzw. per Seed automatisch Admin |
| `ADMIN_PASSWORD` | Passwort für den Admin aus dem Seed (mind. 8 Zeichen; leer = kein Admin per Seed) |
| `STRIPE_SECRET_KEY` | Stripe Secret Key (`sk_test_…`, später `sk_live_…`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe Publishable Key |
| `STRIPE_WEBHOOK_SECRET` | Webhook-Secret (`whsec_…`) für `/api/webhook` |
| `NEXT_PUBLIC_BASE_URL` | z. B. `https://w0nder.eu` (für Redirects nach der Zahlung) |
| `SMTP_*` | optional, für Mail-Versand der Lieferung (zusätzlich `npm i nodemailer`) |
| `MIRAGE_RESELLER_KEY` | **Server-Secret** für die Mirage-Reseller-API (automatische Key-Ausstellung). Niemals committen/loggen. Leer = Mirage-Lieferung aus |
| `MIRAGE_API_BASE` | optional, Base-URL der Mirage-API (Standard `https://mirageprivate.club/auth/api/v1`) |

## Mirage-Lizenzen (automatische Key-Ausstellung)

Produkte können statt aus dem lokalen Key-Pool über die **Mirage-Reseller-API** geliefert werden.
Dann wird nach bezahltem Kauf pro Einheit automatisch ein Lizenz-Key ausgestellt, gespeichert,
auf der Erfolgsseite angezeigt und per Branded-Mail verschickt – identisch zum Pool-Fulfillment.

Einrichten:

1. **Reseller-Key als Server-Secret setzen** (NICHT im Repo): `MIRAGE_RESELLER_KEY=rsk_…` in der
   Server-Umgebung (z. B. pm2-Env oder `.env` auf dem Server). Der Key wird ausschließlich aus
   dieser Variable gelesen und nie geloggt.
2. Im Admin beim Produkt unter **„Mirage-Lizenzen"** den `product_ref` eintragen (aus dem
   Mirage-Katalog `/products`) und pro angebotener Laufzeit das passende **Tier** wählen
   (`day`, `days3`, `week`, `month`, `lifetime`). Laufzeiten ohne Tier liefern weiter aus dem Pool.
3. Mirage-gebundene Varianten brauchen keinen Key-Pool und gelten im Shop immer als „auf Lager".

Die Ausstellung nutzt pro Bestellposition einen stabilen **Idempotency-Key** (`w0nder:<itemId>`):
Wiederholungen (Webhook + Erfolgsseite) liefern denselben Key, ohne doppelt abzurechnen. War die
API beim Kauf kurz nicht erreichbar, bleibt die Position „ohne Key" und kann im Admin unter der
Bestellung über **„Mirage-Keys nachstellen"** erneut ausgestellt werden.

## Seed (`npm run db:seed`)

Das Skript `prisma/seed.mjs` ist idempotent und darf beliebig oft laufen:

- legt die 8 Start-Produkte an bzw. aktualisiert Titel, Texte usw. (der Aktiv-Status
  bleibt beim Aktualisieren unangetastet),
- legt die **Laufzeit-Varianten** an bzw. aktualisiert deren Preise (Aktiv-Status bleibt unangetastet):
  - Gaming-Accounts: nur Lifetime zum bisherigen Preis,
  - Mod-Menüs: alle vier Laufzeiten; Lifetime = bisheriger Preis, 1 Monat ≈ 45 %, 1 Woche ≈ 25 %,
    3 Tage ≈ 15 %, jeweils auf x,49 bzw. x,99 gerundet
    (z. B. GTA V: 4,49 € / 7,49 € / 13,49 € / 29,90 €),
- legt **Demo-Keys** nur für Laufzeiten an, die noch gar keine Keys haben (Accounts: im
  Lifetime-Pool; Mod-Menüs: 2 Keys je Laufzeit mit Laufzeit-Suffix, z. B. `DEMO-A-0001-1M`),
- legt den Admin aus `ADMIN_EMAIL`/`ADMIN_PASSWORD` an bzw. setzt dessen Passwort und
  Admin-Rolle neu (wird übersprungen, wenn `ADMIN_PASSWORD` leer oder kürzer als 8 Zeichen ist).

**Vor dem Live-Betrieb die Demo-Keys (`…-DEMO-…`) im Admin-Panel löschen und echte Keys eintragen.**

## Stripe einrichten

1. Konto auf https://dashboard.stripe.com anlegen, mit **Test-Keys** starten.
2. Keys unter *Developers → API keys* kopieren → in `.env`.
3. Webhook unter *Developers → Webhooks* anlegen:
   - Endpoint: `https://w0nder.eu/api/webhook`
   - Events:
     - `checkout.session.completed` – Lieferung, sobald die Zahlung bezahlt ist
     - `checkout.session.async_payment_succeeded` – Lieferung bei verzögerten Zahlarten (z. B. SEPA)
     - `charge.refunded` – Bestellung wird bei vollständiger Erstattung als „erstattet“ markiert
   - Signing secret (`whsec_…`) → in `.env`.
4. Lokal testen mit der Stripe-CLI:
   ```bash
   stripe listen --forward-to localhost:3000/api/webhook
   ```

Ist ein Kunde beim Kauf eingeloggt, wird seine E-Mail im Stripe-Checkout vorausgefüllt
und die Bestellung seinem Konto zugeordnet.

## Lieferdaten pflegen

Keys/Zugangsdaten liegen in der Datenbank (Tabelle `LicenseKey`) und gehören immer zu
**einer Laufzeit** eines Produkts. Gepflegt werden sie im Admin-Panel unter **Keys**:

1. Produkt öffnen – oben steht der Bestand je Laufzeit.
2. Im Formular „Keys hinzufügen“ die **Laufzeit wählen** (Pflichtfeld; nur die Laufzeiten dieses
   Produkts), Keys einfügen (ein Key bzw. Zugang pro Zeile) und speichern.
3. Die Keys landen im Pool dieser Laufzeit und werden nur bei deren Kauf ausgeliefert.
   Duplikate werden über alle Laufzeiten des Produkts hinweg übersprungen.

Jeder Eintrag wird genau einmal ausgeliefert (älteste zuerst). Ist eine Laufzeit während des Bezahlvorgangs ausverkauft, wird die
Bestellung trotzdem angelegt, der fehlende Key im Server-Log deutlich markiert
(`[fulfillment] AUSVERKAUFT …`) und muss manuell nachgeliefert werden.

## Deployment auf deinem Rootserver (w0nder.eu)

### Schnell-Deploy mit dem Upload-Skript (empfohlen)

Zwei Skripte unter `scripts/` erledigen Einrichtung und Upload:

**Einmalig auf dem Server** (Debian/Ubuntu, als root; der DNS-A-Record von w0nder.eu muss schon auf den Server zeigen):

```bash
scp scripts/server-setup.sh root@w0nder.eu:/root/
ssh root@w0nder.eu "bash /root/server-setup.sh w0nder.eu deine@mail.de"
```

Das installiert Node.js 20, pm2, nginx und ein kostenloses HTTPS-Zertifikat. Danach auf dem
Server die Datei `/var/www/w0nder-market/.env` anlegen (Inhalt wie `.env.example`, mit Live-Werten).

**Bei dir lokal, einmalig:** `cp scripts/deploy.env.example scripts/deploy.env` und Host/Benutzer eintragen.
Am besten mit SSH-Schlüssel statt Passwort (`ssh-copy-id root@w0nder.eu`).

**Jedes Update hochladen:**

```bash
bash scripts/deploy.sh
```

Das Skript lädt den Code per SSH hoch, sichert vorher die Datenbank nach `backups/`
(die letzten 10 bleiben), führt `npm ci`, `prisma db push` und `npm run build` aus und startet
den Shop mit pm2 neu. `.env`, Datenbank, `node_modules` und `.git` werden nie hochgeladen.
Beim allerersten Deploy danach einmal auf dem Server `cd /var/www/w0nder-market && npm run db:seed`
ausführen, damit dein Admin-Konto angelegt wird.

Unter Windows das Skript in **Git Bash** oder **WSL** ausführen (beide bringen `ssh` und `tar` mit).

### Manuelle Einrichtung

Annahme: Linux-Rootserver mit Root-Zugang. Node 20+ erforderlich. Die App läuft als
**ein** Prozess (SQLite) – pm2 also nicht im Cluster-Modus starten.

```bash
# 1. Node installieren (falls noch nicht vorhanden), z. B.:
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 2. Projekt auf den Server bringen (git clone oder scp), dann:
cd wonder-market
npm ci
cp .env.example .env          # Live-Werte eintragen (AUTH_SECRET, ADMIN_*, Stripe …)

# 3. Datenbank anlegen/aktualisieren und Startdaten einspielen
npx prisma db push
npm run db:seed

# 4. Bauen
npm run build

# 5. Dauerhaft laufen lassen mit pm2:
sudo npm i -g pm2
pm2 start "npm run start" --name wonder-market
pm2 save && pm2 startup
```

### Updates einspielen

```bash
cd wonder-market
cp prisma/data/app.db ~/backup-app-$(date +%F-%H%M).db   # vorher sichern!
git pull                      # bzw. neue Dateien hochladen
npm ci
npx prisma db push            # Schema-Änderungen übernehmen
npm run db:seed               # optional, idempotent
npm run build
pm2 restart wonder-market
```

### Backups

Die gesamte Datenbank (Benutzer, Bestellungen, Keys) steckt in **einer Datei**:
`prisma/data/app.db`. Regelmäßig sichern, z. B. täglich per Cron:

```bash
# crontab -e
0 4 * * * sqlite3 /pfad/zu/wonder-market/prisma/data/app.db ".backup '/root/backups/app-$(date +\%F).db'"
```

(`sqlite3 .backup` erstellt auch während des laufenden Betriebs eine konsistente Kopie;
`sudo apt-get install -y sqlite3`.) Die Datei nie ins Git einchecken.

### nginx als Reverse-Proxy + HTTPS

```nginx
server {
    server_name w0nder.eu www.w0nder.eu;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d w0nder.eu -d www.w0nder.eu
```

DNS: A-Record von `w0nder.eu` auf die IP deines Rootservers zeigen lassen.

## Projektstruktur

```
prisma/schema.prisma   Datenmodell (User, Product, ProductVariant, LicenseKey, Order, OrderItem)
prisma/seed.mjs        Startdaten (Produkte, Laufzeiten, Demo-Keys, Admin)
src/app/               Shop-Startseite, Erfolgsseite, Login/Registrierung,
                       /account (Kundenkonto), /admin (Admin-Panel)
src/app/api/           checkout (Stripe-Session), webhook (Lieferung/Erstattung)
src/components/        Shop, SiteHeader, ClearCart, Konto- und Admin-Komponenten
src/lib/               db, auth/session, products, durations, fulfillment, stripe, format,
                       locale-actions (Sprachwahl)
src/lib/i18n/          Sprachen: Konfiguration, Wörterbücher (de/en/fr), Server-/Client-Helfer
public/logo.png        Logo
```
