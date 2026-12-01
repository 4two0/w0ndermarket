#!/usr/bin/env bash
# w0nder.Market – Upload & Deployment auf den eigenen Rootserver.
#
# Lädt den aktuellen Code per SSH hoch (tar über ssh, kein rsync/FTP nötig),
# sichert die Datenbank, installiert Abhängigkeiten, aktualisiert das DB-Schema,
# baut die Seite und startet sie mit pm2 neu.
#
# Nutzung:
#   cp scripts/deploy.env.example scripts/deploy.env   # einmalig, Werte eintragen
#   bash scripts/deploy.sh                             # jedes Update
#
# Nie hochgeladen werden: node_modules, .next, .git, .env, die Datenbank (prisma/data).
# Die .env und die Datenbank leben nur auf dem Server und bleiben bei jedem Deploy erhalten.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CONFIG="$SCRIPT_DIR/deploy.env"

if [[ ! -f "$CONFIG" ]]; then
  echo "Fehlt: scripts/deploy.env – bitte aus scripts/deploy.env.example anlegen." >&2
  exit 1
fi
# shellcheck disable=SC1090
source "$CONFIG"

: "${DEPLOY_HOST:?DEPLOY_HOST fehlt in scripts/deploy.env}"
DEPLOY_USER="${DEPLOY_USER:-root}"
DEPLOY_PORT="${DEPLOY_PORT:-22}"
DEPLOY_PATH="${DEPLOY_PATH:-/var/www/w0nder-market}"
PM2_NAME="${PM2_NAME:-wonder-market}"

TARGET="$DEPLOY_USER@$DEPLOY_HOST"
SSH=(ssh -p "$DEPLOY_PORT" -o ServerAliveInterval=30 "$TARGET")

echo "==> Ziel: $TARGET:$DEPLOY_PATH (Port $DEPLOY_PORT)"

echo "==> Prüfe SSH-Verbindung …"
"${SSH[@]}" "echo ok" >/dev/null

echo "==> Lade Code hoch …"
"${SSH[@]}" "mkdir -p '$DEPLOY_PATH'"
tar -C "$PROJECT_DIR" -czf - \
  --exclude=./node_modules \
  --exclude=./.next \
  --exclude=./.git \
  --exclude=./.env \
  --exclude=./.env.local \
  --exclude=./prisma/data \
  --exclude=./scripts/deploy.env \
  --exclude='*.db' \
  --exclude='*.db-journal' \
  --exclude=./tsconfig.tsbuildinfo \
  . | "${SSH[@]}" "tar -C '$DEPLOY_PATH' -xzf -"

echo "==> Baue und starte auf dem Server …"
"${SSH[@]}" "DEPLOY_PATH='$DEPLOY_PATH' PM2_NAME='$PM2_NAME' bash -s" <<'REMOTE'
set -euo pipefail
cd "$DEPLOY_PATH"

if [[ ! -f .env ]]; then
  echo "FEHLER: $DEPLOY_PATH/.env fehlt auf dem Server. Bitte aus .env.example anlegen und erneut deployen." >&2
  exit 1
fi

# Datenbank vor Schemaänderungen sichern (die letzten 10 Backups bleiben erhalten).
if [[ -f prisma/data/app.db ]]; then
  mkdir -p backups
  cp prisma/data/app.db "backups/app-$(date +%Y%m%d-%H%M%S).db"
  ls -1t backups/app-*.db | tail -n +11 | xargs -r rm --
  echo "    Datenbank gesichert."
fi

npm ci --no-audit --no-fund
npx prisma db push --skip-generate
npm run build

if pm2 describe "$PM2_NAME" >/dev/null 2>&1; then
  pm2 reload "$PM2_NAME" --update-env
else
  pm2 start npm --name "$PM2_NAME" -- run start
  pm2 save
fi
echo "    Läuft: $(pm2 jlist | grep -c "\"name\":\"$PM2_NAME\"") Prozess(e) '$PM2_NAME'."
REMOTE

echo "==> Fertig. Seite: ${PUBLIC_URL:-https://$DEPLOY_HOST}"
