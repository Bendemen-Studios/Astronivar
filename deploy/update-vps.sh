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
# A failed or missing book release must not leave the application offline.
rulebook_status=0
node --env-file-if-exists=.env deploy/rulebooks.mjs install || rulebook_status=$?
pm2 restart "$process_name" --update-env
pm2 save
if [[ "$rulebook_status" -ne 0 ]]; then echo "Application updated; rulebook update failed. Previous PDFs remain available. Check the key and package."; exit "$rulebook_status"; fi
