#!/usr/bin/env bash
# Gets a shell ready to work on this repo: the Node version pinned in .nvmrc, the exact
# dependencies from package-lock.json, and a check that the bundled branch directory is intact.
#
#   npm run setup        # or: bash scripts/setup.sh
#
# Non-interactive and safe to re-run. It changes nothing outside the repo and nothing
# machine-wide: `nvm use` applies to this shell only, and `nvm alias default` is never run.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
WANT="$(tr -d '[:space:]' < .nvmrc)"

# `nvm` is a shell function, not a binary, so it has to be sourced before it can be called.
# `set -u` would trip over the unset variables in nvm.sh, hence the temporary +u.
if [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  set +u
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh"
  set -u
  if ! nvm use >/dev/null 2>&1; then
    echo "Installing Node $WANT with nvm (this shell only; the machine default is left alone)"
    nvm install "$WANT" >/dev/null
    nvm use >/dev/null
  fi
else
  echo "nvm not found at ${NVM_DIR:-$HOME/.nvm}; using whatever node is on PATH." >&2
fi

command -v node >/dev/null || { echo "No node on PATH. Install Node $WANT (or nvm) and re-run." >&2; exit 1; }

HAVE="$(node -v)"
echo "Node $HAVE (.nvmrc pins $WANT)"
if [ "$HAVE" != "$WANT" ]; then
  echo "WARNING: Node $HAVE does not match the pinned $WANT. Builds and tests may differ." >&2
fi

echo "Installing dependencies (npm ci)"
npm ci

echo "Checking the bundled branch directory"
node scripts/check-db.mjs

cat <<'EOF'

Ready. Next:
  npm run verify     every check, in order, stopping at the first failure
  npx expo start     the dev server (interactive; use CI=1 to keep it non-interactive)
EOF
