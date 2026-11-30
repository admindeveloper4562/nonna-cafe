import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const playwright = resolve("node_modules/.bin/playwright");
const specs = readdirSync("tests/e2e").filter((file) => file.endsWith(".spec.ts")).sort();
const isolatedSpecs = new Set([
  "privacy.spec.ts",
  "reservation-operations.spec.ts",
  "reservations.spec.ts",
  "restaurant-day.integration.spec.ts",
  "service-days.spec.ts",
  "settings.spec.ts",
  "site.spec.ts",
]);
const regularSpecs = specs.filter((file) => !isolatedSpecs.has(file)).map((file) => `tests/e2e/${file}`);
const isolatedGroups = [...isolatedSpecs].map((file) => ({
  name: file === "site.spec.ts" ? "homepage-a11y" : file.replace(".spec.ts", ""),
  specs: [`tests/e2e/${file}`],
  chromiumOnly: true,
}));

function run({ name, specs: group, chromiumOnly = false }) {
  const args = ["test", ...group, ...(chromiumOnly ? ["--project=chromium"] : []), `--output=test-results/${name}`];
  console.log(`[e2e] ${name}: starting`);
  const result = spawnSync(playwright, args, { stdio: "inherit" });
  console.log(`[e2e] ${name}: ${result.status === 0 ? "passed" : `failed (exit ${result.status ?? "unknown"})`}`);
  return result.status === 0;
}

let passed = true;
for (const group of [{ name: "core", specs: regularSpecs }, ...isolatedGroups]) {
  // Global database mutations and the axe scan use a fresh synthetic D1/browser process per isolated spec.
  if (!run(group)) passed = false;
}
if (!passed) process.exit(1);
