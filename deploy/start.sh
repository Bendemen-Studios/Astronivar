#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env ]] || { echo "Missing .env"; exit 1; }
[[ -f dist/server/server/index.js && -f dist/client/index.html ]] || { echo "Run npm ci and npm run build first"; exit 1; }
exec npm start
