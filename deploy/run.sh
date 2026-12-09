#!/bin/bash
# Starts the bundled game server the way a host keeps it running. Settings come from ~/.config/realm-of-lewilyn/env
# (PORT, HOST, REALM_DATA, REALM_ADMIN_KEY, one NAME=value per line), so no key lives in the repository.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE="${REALM_ENV:-$HOME/.config/realm-of-lewilyn/env}"
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi
export REALM_DIST="${REALM_DIST:-$PWD/dist}"
NODE="$(command -v node || echo /opt/homebrew/bin/node)"
exec "$NODE" dist-server/server.mjs
