#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/cloud-preflight.sh"

node scripts/staging-preview-config.mjs
npm run check
npm run ops:recovery:verify
