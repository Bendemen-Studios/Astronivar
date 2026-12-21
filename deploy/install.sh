#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node -e 'if (+process.versions.node.split(".")[0] !== 22) { console.error("Use Node.js 22"); process.exit(1); }'
if [[ ! -f .env ]]; then
  cp .env.example .env
  chmod 600 .env
  echo 'Created .env. Set database credentials, admin and APP_ORIGIN before starting.'
fi
npm ci --include=dev
npm run build
echo "Build complete. Configure .env, then run npm start."
