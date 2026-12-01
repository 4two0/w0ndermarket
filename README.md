# w0nder.Market

Shop für Gaming-Accounts & Mod-Menüs mit Stripe-Zahlung und automatischer
Key-/Account-Lieferung. Gebaut mit **Next.js 14** (App Router, TypeScript).

## Funktionen

- Produktkatalog mit Kategorien und Filter (Chrome-/Blau-Design, Logo)
- Warenkorb (im Browser gespeichert)
- **Stripe Checkout** (gehostete Bezahlseite von Stripe – keine Kartendaten auf dem eigenen Server)
- **Automatische Lieferung**: nach bezahlter Zahlung werden Lizenz-Keys/Zugangsdaten
  aus einem Pool zugewiesen, auf der Erfolgsseite angezeigt und optional per E-Mail verschickt
- Idempotente Lieferung (Webhook + Erfolgsseite liefern nie doppelt aus)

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
cp .env.example .env.local   # Werte eintragen (siehe unten)
npm run dev                  # http://localhost:3000
```

Ohne Stripe-Keys läuft die Seite, nur der Checkout ist deaktiviert.

## Umgebungsvariablen (.env.local)

| Variable | Zweck |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe Secret Key (`sk_test_…`, später `sk_live_…`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe Publishable Key |
| `STRIPE_WEBHOOK_SECRET` | Webhook-Secret (`whsec_…`) für `/api/webhook` |
| `NEXT_PUBLIC_BASE_URL` | z. B. `https://w0nder.eu` (für Redirects) |
| `SMTP_*` | optional, für Mail-Versand der Lieferung |

## Stripe einrichten

1. Konto auf https://dashboard.stripe.com anlegen, mit **Test-Keys** starten.
2. Keys unter *Developers → API keys* kopieren → in `.env.local`.
3. Webhook unter *Developers → Webhooks* anlegen:
   - Endpoint: `https://w0nder.eu/api/webhook`
   - Event: `checkout.session.completed`
   - Signing secret (`whsec_…`) → in `.env.local`.
4. Lokal testen mit der Stripe-CLI:
   ```bash
   stripe listen --forward-to localhost:3000/api/webhook
   ```

## Lieferdaten pflegen

`data/keys.json` ist der Pool auszuliefernder Keys/Zugangsdaten pro Produkt-ID
(siehe `src/lib/products.ts`). Beispiel:

```json
{ "mm-gta": ["ECHTER-KEY-1", "ECHTER-KEY-2"] }
```

Ausgelieferte Bestellungen werden in `data/orders.json` protokolliert (nicht im Git).
Für mehrere Serverinstanzen oder hohe Last später auf eine echte Datenbank umstellen.

## Deployment auf deinem Rootserver (w0nder.eu)

Annahme: Linux-Rootserver mit Root-Zugang. Node 20+ erforderlich.

```bash
# 1. Node installieren (falls noch nicht vorhanden), z. B.:
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 2. Projekt auf den Server bringen (git clone oder scp), dann:
cd wonder-market
npm ci
cp .env.example .env.local   # Live-Werte eintragen
npm run build

# 3. Dauerhaft laufen lassen mit pm2:
sudo npm i -g pm2
pm2 start "npm run start" --name wonder-market
pm2 save && pm2 startup
```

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
src/app/            Seiten + API-Routen (checkout, webhook, success)
src/components/      Shop (Client), ClearCart
src/lib/             products (Preise), stripe, fulfillment
data/keys.json       Pool der Lieferdaten
public/logo.png      Logo
```
