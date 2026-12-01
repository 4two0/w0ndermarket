# w0nder.Market

Shop für Gaming-Accounts & Mod-Menüs mit Stripe-Zahlung, automatischer
Key-/Account-Lieferung, Kundenkonto und Admin-Panel. Gebaut mit **Next.js 14**
(App Router, TypeScript), **Prisma** und **SQLite**.

## Funktionen

### Shop
- Produktkatalog aus der Datenbank, mit Kategorien und Filter (Chrome-/Blau-Design, Logo)
- Live-Bestand aus dem Key-Pool: „nur N übrig“ bei 1–3 freien Keys, „Ausverkauft“ bei 0
  (Button gesperrt, Checkout lehnt zu große Mengen ab)
- Warenkorb im Browser (bereinigt sich selbst, wenn Produkte deaktiviert oder ausverkauft sind)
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
- Produkte anlegen, bearbeiten, aktivieren/deaktivieren, sortieren
- Key-Pool pro Produkt pflegen (Keys/Zugangsdaten hinzufügen, freie Keys löschen, Bestand sehen)
- Bestellungen ansehen, als erstattet bzw. wieder als bezahlt markieren
- Benutzer verwalten: sperren/entsperren, Admin-Rechte vergeben/entziehen

### Die „Customer“-Regel
Jeder registrierte Benutzer ist zunächst normaler **User**. Sobald eine Bestellung
bezahlt und ausgeliefert wird, die diesem Konto gehört (Kauf im eingeloggten Zustand),
wird beim Konto einmalig `customerSince` auf den Zeitpunkt des ersten Kaufs gesetzt –
ab dann ist er **Customer**. Der Status bleibt auch nach einer Erstattung bestehen.
Die Customer-Zahl auf der Startseite zählt alle Konten mit gesetztem `customerSince`.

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
npm run db:seed              # Start-Produkte, Demo-Keys und Admin-User anlegen
npm run dev                  # http://localhost:3000
```

Ohne Stripe-Keys läuft die Seite inkl. Konto und Admin-Panel, nur der Checkout ist deaktiviert.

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

## Seed (`npm run db:seed`)

Das Skript `prisma/seed.mjs` ist idempotent und darf beliebig oft laufen:

- legt die 8 Start-Produkte an bzw. aktualisiert Titel, Preise usw. (der Aktiv-Status
  bleibt beim Aktualisieren unangetastet),
- legt **Demo-Keys** nur für Produkte an, die noch gar keine Keys haben,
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

Keys/Zugangsdaten liegen in der Datenbank (Tabelle `LicenseKey`) und werden im
Admin-Panel unter **Keys** pro Produkt gepflegt. Jeder Eintrag wird genau einmal
ausgeliefert. Ist ein Produkt während des Bezahlvorgangs ausverkauft, wird die
Bestellung trotzdem angelegt, der fehlende Key im Server-Log deutlich markiert
(`[fulfillment] AUSVERKAUFT …`) und muss manuell nachgeliefert werden.

## Deployment auf deinem Rootserver (w0nder.eu)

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
prisma/schema.prisma   Datenmodell (User, Product, LicenseKey, Order, OrderItem)
prisma/seed.mjs        Startdaten (Produkte, Demo-Keys, Admin)
src/app/               Shop-Startseite, Erfolgsseite, Login/Registrierung,
                       /account (Kundenkonto), /admin (Admin-Panel)
src/app/api/           checkout (Stripe-Session), webhook (Lieferung/Erstattung)
src/components/        Shop, SiteHeader, ClearCart, Konto- und Admin-Komponenten
src/lib/               db, auth/session, products, fulfillment, stripe, format
public/logo.png        Logo
```
