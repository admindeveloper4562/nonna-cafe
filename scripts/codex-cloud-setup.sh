#!/usr/bin/env bash
set -euo pipefail

expected_node="$(tr -d '\r\n' < .nvmrc)"
actual_node="$(node --version)"
actual_npm="$(npm --version)"
if [[ "$actual_node" != "$expected_node" || "$actual_npm" != "11.19.1" ]]; then
  printf 'Expected Node %s and npm 11.19.1; found Node %s and npm %s.\n' "$expected_node" "$actual_node" "$actual_npm" >&2
  exit 1
fi
npm ci
bash scripts/setup-ai-tools.sh
