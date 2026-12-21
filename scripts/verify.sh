#!/usr/bin/env bash
# Every check this repo gates on, in order, stopping at the first failure:
#
#   1. data:check    the bundled branch directory is intact and matches the pinned release
#   2. typecheck     tsc --noEmit (strict)
#   3. lint          expo lint
#   4. test          jest --ci
#   5. expo-doctor   dependency and config health  (needs network)
#
#   npm run verify        # or: bash scripts/verify.sh
#
# Non-interactive. Run it before you finish; it must pass. Steps 1-4 work offline. If you are
# offline, or expo-doctor's findings are a known pre-existing issue, run with SKIP_DOCTOR=1 and
# say so in your CHANGELOG.md entry — never silently drop a failing check.
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  set +u
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh"
  set -u
  nvm use >/dev/null 2>&1 || echo "WARNING: nvm could not select the version in .nvmrc." >&2
fi

command -v node >/dev/null || { echo "No node on PATH. Run 'bash scripts/setup.sh' first." >&2; exit 1; }
WANT="$(tr -d '[:space:]' < .nvmrc)"
[ "$(node -v)" = "$WANT" ] || echo "WARNING: Node $(node -v) does not match the pinned $WANT." >&2

step() {
  local name="$1"
  shift
  echo
  echo "── $name ──────────────────────────────────────────"
  if ! "$@"; then
    echo
    echo "FAILED: $name" >&2
    exit 1
  fi
}

step "data:check" node scripts/check-db.mjs
step "typecheck" npx tsc --noEmit
step "lint" npx expo lint
step "test" npx jest --ci
if [ "${SKIP_DOCTOR:-0}" = "1" ]; then
  echo
  echo "── expo-doctor ────────────────────────────────────"
  echo "SKIPPED (SKIP_DOCTOR=1). Record this in your CHANGELOG.md entry."
else
  step "expo-doctor" npx expo-doctor
fi

echo
echo "All checks passed."
