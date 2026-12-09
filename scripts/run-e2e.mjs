import { readdirSync } from "node:fs";
import { appendFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const playwright = resolve("node_modules/.bin/playwright");
const specs = readdirSync("tests/e2e").filter((file) => file.endsWith(".spec.ts")).sort();
const isolatedSpecs = new Set([
  "privacy.spec.ts",
  "configuration-infrastructure-readiness.spec.ts",
  "protected-owner-setup.spec.ts",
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
  ownerSetup: file === "protected-owner-setup.spec.ts",
}));
const allGroups = [{ name: "core", specs: regularSpecs }, ...isolatedGroups];
const requestedGroups = process.env.NONNA_E2E_GROUPS?.split(",").map((group) => group.trim()).filter(Boolean);
const unknownGroups = requestedGroups?.filter((name) => !allGroups.some((group) => group.name === name)) ?? [];
if (requestedGroups && (!requestedGroups.length || unknownGroups.length)) {
  throw new Error(`Invalid NONNA_E2E_GROUPS selection: ${unknownGroups.join(", ") || "empty"}`);
}
const groupsToRun = requestedGroups ? allGroups.filter((group) => requestedGroups.includes(group.name)) : allGroups;
const timings = [];

function run({ name, specs: group, chromiumOnly = false, ownerSetup = false }) {
  const args = ["test", ...group, ...(chromiumOnly ? ["--project=chromium"] : []), `--output=test-results/${name}`];
  console.log(`[e2e] ${name}: starting`);
  const started = process.hrtime.bigint();
  const result = spawnSync(playwright, args, {
    stdio: "inherit",
    env: { ...process.env, NONNA_E2E_OWNER_SETUP: ownerSetup ? "true" : "false" },
  });
  const durationSeconds = Number(process.hrtime.bigint() - started) / 1e9;
  const passed = result.status === 0;
  timings.push({ name, passed, durationSeconds });
  console.log(`[e2e] ${name}: ${passed ? "passed" : `failed (exit ${result.status ?? "unknown"})`} (${durationSeconds.toFixed(1)}s)`);
  return passed;
}

let passed = true;
for (const group of groupsToRun) {
  // Global database mutations and the axe scan use a fresh synthetic D1/browser process per isolated spec.
  if (!run(group)) passed = false;
}
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = timings.map(({ name, passed: groupPassed, durationSeconds }) => `| ${name} | ${groupPassed ? "passed" : "failed"} | ${durationSeconds.toFixed(1)}s |`);
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `\n### Playwright groups\n\n| Group | Result | Duration |\n| --- | --- | ---: |\n${rows.join("\n")}\n`);
}
if (!passed) process.exit(1);
