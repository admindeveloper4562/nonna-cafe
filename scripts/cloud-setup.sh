#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "${BASH_SOURCE[0]}")/cloud-preflight.sh"

NONNA_CLOUD_REINSTALL=true bash scripts/cloud-maintenance.sh "$@"
bash scripts/setup-ai-tools.sh
npm run verify:baseline
./node_modules/.bin/wrangler --version
./node_modules/.bin/workerd --version
node --input-type=module <<'JS'
import { chromium, firefox, webkit } from "playwright";

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  console.log(engine.name(), browser.version());
  await browser.close();
}
JS
bash scripts/cloud-seed.sh
printf 'Cloud setup passed. Run bash scripts/cloud-verify.sh for qualification.\n'
