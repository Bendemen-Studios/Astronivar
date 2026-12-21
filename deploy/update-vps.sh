#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || { echo "Tracked files have local changes. Review and back them up before updating."; exit 1; }
process_name="${PM2_NAME:-living-galaxy}"
pm2 stop "$process_name"
node deploy/backup.mjs
git pull --ff-only origin main
npm ci --include=dev
npm run build
pm2 restart "$process_name" --update-env
pm2 save
