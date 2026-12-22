#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v pm2 >/dev/null || { echo "Install PM2 first"; exit 1; }
[[ -f .env ]] || { cp .env.example .env; chmod 600 .env; echo "Set database credentials, ADMIN_EMAIL, ADMIN_PASSWORD and APP_ORIGIN in .env, then run this script again."; exit 1; }
npm ci --include=dev
npm run build
node --env-file-if-exists=.env deploy/rulebooks.mjs install || echo "Rulebook package not installed; check the private key."
pm2 start npm --name "${PM2_NAME:-living-galaxy}" -- start
pm2 save
echo "Check PM2 logs and configure the HTTPS reverse proxy. Run pm2 startup as needed."
