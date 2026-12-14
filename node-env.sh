# Sourced by setup.sh and verify.sh. Selects the Node version pinned in .nvmrc for this shell only.
# Never changes the machine-wide nvm default. Works without nvm if a matching Node is on PATH.

# nvm.sh is not compatible with `set -u`, so relax it while this file runs.
case $- in *u*) restore_nounset=1; set +u ;; *) restore_nounset=0 ;; esac

REQUIRED_NODE=$(tr -d '[:space:]' < .nvmrc)
NVM_DIR=${NVM_DIR:-"$HOME/.nvm"}

if [ -s "$NVM_DIR/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh" --no-use
  if ! nvm use --silent >/dev/null 2>&1; then
    if [ "${POCKET_IFSC_INSTALL_NODE:-0}" = 1 ]; then
      # `nvm install` would make this the default if none exists yet, so remove an alias it creates.
      had_default=$([ "$(nvm version default 2>/dev/null)" = N/A ] && echo 0 || echo 1)
      nvm install --no-progress >/dev/null
      [ "$had_default" = 1 ] || nvm unalias default >/dev/null 2>&1 || true
      nvm use --silent >/dev/null
    else
      echo "Node $REQUIRED_NODE is not installed in nvm. Run: npm run setup" >&2
      exit 1
    fi
  fi
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js not found. Install Node $REQUIRED_NODE (see .nvmrc), ideally with nvm." >&2
  exit 1
fi

if [ "$(node -v)" != "$REQUIRED_NODE" ]; then
  echo "warning: using Node $(node -v); this project pins $REQUIRED_NODE in .nvmrc." >&2
fi

[ "$restore_nounset" = 1 ] && set -u
unset restore_nounset
