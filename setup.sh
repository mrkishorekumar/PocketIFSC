#!/usr/bin/env bash
# Non-interactive bootstrap for people and AI agents: pinned Node, clean install, data asset check.
# Usage: npm run setup   (or: bash scripts/setup.sh when node/npm aren't on PATH yet)
set -euo pipefail
cd "$(dirname "$0")/.."

POCKET_IFSC_INSTALL_NODE=1
# shellcheck source=scripts/node-env.sh
. scripts/node-env.sh

echo "Node $(node -v), npm $(npm -v)"
CI=1 npm ci --no-audit --no-fund
node scripts/check-db.mjs
echo "Setup complete. Validate with: npm run verify"
