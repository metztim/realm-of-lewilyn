#!/bin/bash
# Brings a game server up to the newest version of the game without losing its worlds.
#   scripts/update.sh ["command that restarts the server"]
# It saves a copy of the data folder, pulls the newest code, rebuilds, and restarts.
# Worlds are plain JSON in the data folder and are read again by the new code when the server starts.
set -euo pipefail
cd "$(dirname "$0")/.."
DATA="${REALM_DATA:-./data}"
if [ -d "$DATA" ]; then
  mkdir -p "$DATA/../backups"
  tar -czf "$DATA/../backups/data-$(date +%Y%m%d-%H%M%S).tgz" -C "$DATA" .
  ls -1t "$DATA/../backups"/data-*.tgz | tail -n +15 | xargs -I{} rm -f {}
fi
git pull --ff-only
npm ci --no-audit --no-fund
npm run typecheck
npm run server:bundle
if [ $# -gt 0 ]; then eval "$1"; echo "restarted"; else echo "built. Restart the server to serve the new version."; fi
