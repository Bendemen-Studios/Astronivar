#!/usr/bin/env bash
# Requires a disposable, already-created MariaDB database and test credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DB_NAME:?Set a disposable test DB name}"
[[ "$DB_NAME" == living_galaxy_test* ]] || { echo "Refusing to use a non-test database"; exit 1; }
: "${DB_USER:?Set test DB user}" "${DB_PASSWORD:?Set test DB password}" "${ADMIN_EMAIL:?Set test admin email}" "${ADMIN_PASSWORD:?Set test admin password}"
export DB_NAME DB_USER DB_PASSWORD ADMIN_EMAIL ADMIN_PASSWORD
export PORT="${TEST_PORT:-30311}" APP_ORIGIN="http://127.0.0.1:${TEST_PORT:-30311}" COOKIE_SECURE=false TRUST_PROXY=0 MOLLIE_API_KEY='' NOTETAKER_PROVIDER=none
export TEST_ORIGIN="$APP_ORIGIN"
npm run build
npm run migrate
npm run migrate
node dist/server/server/index.js &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..30}; do
 if curl -fsS "$TEST_ORIGIN/api/health" >/dev/null; then break; fi
 kill -0 "$pid" || exit 1
 sleep 1
done
curl -fsS "$TEST_ORIGIN/api/health" >/dev/null
node tests/smoke.mjs

node tests/community-integration.mjs
