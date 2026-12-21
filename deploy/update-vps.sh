#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || { echo "Tracked files have local changes. Review and back them up before updating."; exit 1; }
process_name="${PM2_NAME:-living-galaxy}"
# Verify the remote and the fast-forward before taking the running service offline.
git fetch origin main
target="$(git rev-parse --verify FETCH_HEAD)"
git merge-base --is-ancestor HEAD "$target" || { echo "Local history has diverged from origin/main. Review before updating."; exit 1; }
pm2 stop "$process_name"
node deploy/backup.mjs
git merge --ff-only "$target"
npm ci --include=dev
npm run build
pm2 restart "$process_name" --update-env
pm2 save
