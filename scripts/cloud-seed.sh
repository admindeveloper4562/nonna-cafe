#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/cloud-preflight.sh"

npm run db:migrate:local -- --force
npm run db:fixtures:local
