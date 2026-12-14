#!/usr/bin/env bash
# One-command validation for people and AI agents. Non-interactive; stops at the first failure.
# Usage: npm run verify
set -euo pipefail
cd "$(dirname "$0")/.."

# shellcheck source=scripts/node-env.sh
. scripts/node-env.sh
export CI=1

step() {
  echo
  echo "==> $*"
  "$@"
}

step node scripts/check-db.mjs
step npx tsc --noEmit
step npx expo lint
step npx jest --ci
step npx --yes expo-doctor

echo
echo "verify: all checks passed (data asset, typecheck, lint, tests, expo-doctor)."
