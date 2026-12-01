#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
tool_root="$repo_root/.local/cloud/ai-tools"
npm_root="$tool_root/npm"
runtime_home="$tool_root/home/context-mode"
runtime_cache="$tool_root/cache/context-mode"
runtime_config="$tool_root/config/context-mode"
runtime_data="$tool_root/data/context-mode"
node_bin="$(command -v node)"
hook="$npm_root/node_modules/context-mode/hook.mjs"
runtime_path="$(dirname -- "$node_bin"):/usr/bin:/bin"

[[ -f "$hook" ]] || { printf 'Run bash scripts/setup-ai-tools.sh first.\n' >&2; exit 1; }
umask 077
mkdir -p "$runtime_home" "$runtime_cache" "$runtime_config" "$runtime_data" "$tool_root/tmp"
cd "$repo_root"
exec /usr/bin/env -i \
  HOME="$runtime_home" PATH="$runtime_path" TMPDIR="$tool_root/tmp" \
  XDG_CACHE_HOME="$runtime_cache" XDG_CONFIG_HOME="$runtime_config" \
  XDG_DATA_HOME="$runtime_data" CONTEXT_MODE_DATA_DIR="$runtime_data" \
  LANG=C.UTF-8 LC_ALL=C.UTF-8 \
  "$node_bin" "$hook" --agent codex
