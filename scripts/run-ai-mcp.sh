#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
tool_root="$repo_root/.local/cloud/ai-tools"
npm_root="$tool_root/npm"
uv_bin="$tool_root/bin"
node_bin="$(command -v node)"
uv_command="$(command -v uv)"
runtime_path="$npm_root/node_modules/.bin:$uv_bin:$(dirname -- "$node_bin"):$(dirname -- "$uv_command"):/usr/bin:/bin"
extra_env=()

case "${1:-}" in
  context-mode)
    server="$npm_root/node_modules/context-mode/server.mjs"
    runtime_home="$tool_root/home/context-mode"
    runtime_cache="$tool_root/cache/context-mode"
    runtime_config="$tool_root/config/context-mode"
    runtime_data="$tool_root/data/context-mode"
    extra_env=("CONTEXT_MODE_DATA_DIR=$runtime_data")
    command=()
    [[ -f "$server" ]] || { printf 'Run bash scripts/setup-ai-tools.sh first.\n' >&2; exit 1; }
    command=("$node_bin" "$server" --agent codex)
    ;;
  serena)
    runtime_home="$tool_root/home/serena"
    runtime_cache="$tool_root/cache/serena"
    runtime_config="$tool_root/config/serena"
    runtime_data="$tool_root/data/serena"
    [[ -x "$uv_bin/serena" ]] || { printf 'Run bash scripts/setup-ai-tools.sh first.\n' >&2; exit 1; }
    command=("$uv_bin/serena" start-mcp-server --project-from-cwd --context=codex --agent-interface=tools --enable-web-dashboard=false)
    ;;
  *)
    printf 'Usage: %s {context-mode|serena}\n' "$0" >&2
    exit 2
    ;;
esac

umask 077
mkdir -p "$runtime_home" "$runtime_cache" "$runtime_config" "$runtime_data" "$tool_root/tmp"
cd "$repo_root"
exec /usr/bin/env -i \
  HOME="$runtime_home" PATH="$runtime_path" TMPDIR="$tool_root/tmp" \
  XDG_CACHE_HOME="$runtime_cache" XDG_CONFIG_HOME="$runtime_config" \
  XDG_DATA_HOME="$runtime_data" LANG=C.UTF-8 LC_ALL=C.UTF-8 PYTHONUTF8=1 \
  UV_TOOL_DIR="$tool_root/uv-tools" UV_TOOL_BIN_DIR="$uv_bin" \
  UV_CACHE_DIR="$tool_root/cache/uv" UV_OFFLINE=true SERENA_HOME="$tool_root/serena" \
  SERENA_USAGE_REPORTING=false npm_config_ignore_scripts=true \
  "${extra_env[@]}" \
  "${command[@]}"
