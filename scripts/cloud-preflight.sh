#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export XDG_CACHE_HOME="${XDG_CACHE_HOME:-$PWD/.local/cloud/cache}"
export XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$PWD/.local/cloud/config}"
export WRANGLER_LOG_PATH="${WRANGLER_LOG_PATH:-$XDG_CACHE_HOME/wrangler-logs}"
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$XDG_CACHE_HOME/ms-playwright}"
export TZ=Asia/Bangkok
export WRANGLER_SEND_METRICS=false

log_dir="$WRANGLER_LOG_PATH"
if [[ "$log_dir" == *.log ]]; then
  log_dir="$(dirname -- "$log_dir")"
fi
for directory in "$XDG_CACHE_HOME" "$XDG_CONFIG_HOME" "$log_dir" "$PLAYWRIGHT_BROWSERS_PATH"; do
  mkdir -p -- "$directory"
  probe="$(mktemp "$directory/.nonna-preflight.XXXXXXXX")"
  rm -- "$probe"
done

expected_node="$(tr -d '\r\n' < .nvmrc)"
expected_npm="$(node -p 'require("./package.json").packageManager.slice(4)')"
if [[ "$(node --version)" != "$expected_node" || "$(npm --version)" != "$expected_npm" ]]; then
  printf 'Use Node %s and npm %s.\n' "$expected_node" "$expected_npm" >&2
  exit 1
fi
python3 -c 'import sqlite3, sys; assert sys.version_info >= (3, 12), "Python 3.12 or newer required"'
printf 'Verified Node %s, npm %s, Python, SQLite and writable cloud paths.\n' "$expected_node" "$expected_npm"
