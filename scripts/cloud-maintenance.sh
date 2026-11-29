#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/cloud-preflight.sh"

mkdir -p .local/cloud
install_key="$(sha256sum package.json package-lock.json .npmrc .nvmrc)"
marker=".local/cloud/npm-install-key"
if [[ "${NONNA_CLOUD_REINSTALL:-false}" == true || ! -x node_modules/.bin/wrangler || ! -x node_modules/.bin/playwright || ! -f "$marker" || "$(<"$marker")" != "$install_key" ]]; then
  rm -f -- "$marker"
  npm ci
  printf '%s\n' "$install_key" > "$marker"
fi

if [[ "${1:-}" == --with-deps ]]; then
  ./node_modules/.bin/playwright install --with-deps chromium firefox webkit
else
  ./node_modules/.bin/playwright install chromium firefox webkit
fi
