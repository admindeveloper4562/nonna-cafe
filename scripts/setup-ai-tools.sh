#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
tool_root="$repo_root/.local/cloud/ai-tools"
npm_root="$tool_root/npm"
uv_tools="$tool_root/uv-tools"
uv_bin="$tool_root/bin"
node_version="$(tr -d '\r\n' < "$repo_root/.nvmrc")"

if [[ "$(node --version)" != "$node_version" || "$(npm --version)" != "11.19.1" ]]; then
  printf 'AI tools require Node %s and npm 11.19.1.\n' "$node_version" >&2
  exit 1
fi
command -v uv >/dev/null || { printf 'uv is required to install Serena.\n' >&2; exit 1; }

umask 077
mkdir -p "$npm_root" "$uv_tools" "$uv_bin" \
  "$tool_root/cache/npm" "$tool_root/cache/uv" \
  "$tool_root/home/context-mode" "$tool_root/home/serena" \
  "$tool_root/cache/context-mode" "$tool_root/cache/serena" \
  "$tool_root/config/context-mode" "$tool_root/config/serena" \
  "$tool_root/data/context-mode" "$tool_root/data/serena" "$tool_root/tmp"
cp "$repo_root/tooling/ai-tools/package.json" \
  "$repo_root/tooling/ai-tools/package-lock.json" "$npm_root/"

npm ci --prefix "$npm_root" --ignore-scripts --no-audit --no-fund \
  --cache "$tool_root/cache/npm"

export UV_TOOL_DIR="$uv_tools"
export UV_TOOL_BIN_DIR="$uv_bin"
export UV_CACHE_DIR="$tool_root/cache/uv"
export UV_PYTHON_INSTALL_DIR="$tool_root/python"
export SERENA_HOME="$tool_root/serena"
export SERENA_USAGE_REPORTING=false
export npm_config_ignore_scripts=true
mkdir -p "$UV_PYTHON_INSTALL_DIR" "$SERENA_HOME"
uv python install 3.13.5

if [[ ! -x "$uv_bin/serena" ]] || [[ ! "$("$uv_bin/serena" --version 2>&1)" == *"2.1.0"* ]]; then
  uv tool install --python 3.13.5 --force serena-agent==2.1.0
fi

uvx -p 3.13 --from basedpyright==1.39.9 basedpyright --version >/dev/null
"$uv_bin/serena" download-ls-dependencies typescript python_basedpyright bash

printf 'Installed context-mode %s and Serena %s; pinned TypeScript, BasedPyright, and Bash language servers are prepared.\n' \
  "$(node -p "require('$npm_root/node_modules/context-mode/package.json').version")" \
  "$("$uv_tools/serena-agent/bin/python3" -c 'import importlib.metadata; print(importlib.metadata.version("serena-agent"))')"
