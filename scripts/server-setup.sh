#!/usr/bin/env bash
# w0nder.Market – einmalige Einrichtung des Rootservers (Debian/Ubuntu).
# Auf dem SERVER als root ausführen:
#   bash server-setup.sh w0nder.eu deine@mail.de
#
# Installiert Node.js 20, pm2, nginx und ein HTTPS-Zertifikat (Let's Encrypt) und
# richtet nginx als Reverse-Proxy auf den Shop (Port 3000) ein.
# Voraussetzung: Der DNS-A-Record der Domain zeigt bereits auf diesen Server.

set -euo pipefail

DOMAIN="${1:?Domain fehlt, z. B. w0nder.eu}"
EMAIL="${2:?E-Mail für das HTTPS-Zertifikat fehlt}"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Bitte als root ausführen." >&2
  exit 1
fi

echo "==> Pakete installieren …"
apt-get update -y
apt-get install -y curl ca-certificates nginx certbot python3-certbot-nginx

if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
  echo "==> Node.js 20 installieren …"
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

echo "==> pm2 installieren …"
npm install -g pm2
pm2 startup systemd -u root --hp /root >/dev/null

echo "==> nginx konfigurieren …"
cat > "/etc/nginx/sites-available/w0nder-market" <<NGINX
server {
    listen 80;
    server_name ${DOMAIN} www.${DOMAIN};
    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
NGINX
ln -sf /etc/nginx/sites-available/w0nder-market /etc/nginx/sites-enabled/w0nder-market
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "==> HTTPS-Zertifikat holen …"
certbot --nginx --non-interactive --agree-tos -m "$EMAIL" -d "$DOMAIN" -d "www.$DOMAIN" --redirect

mkdir -p /var/www/w0nder-market
echo "==> Server bereit. Jetzt /var/www/w0nder-market/.env anlegen und lokal 'bash scripts/deploy.sh' ausführen."
