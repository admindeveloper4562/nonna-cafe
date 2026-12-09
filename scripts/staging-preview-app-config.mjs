import assert from "node:assert/strict";
import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, ".local/staging-preview-app.generated.json");
const args = process.argv.slice(2);
assert(args.every((arg) => arg === "--check" || arg === "--owner-workspace" || arg === "--website")
  && new Set(args).size === args.length, "Unsupported Preview configuration option");

// Pin the exact existing smoke target and approved resource inventory. Never
// derive Preview bindings from the production config or the remote base config.
async function readConfig(path) {
  try { return JSON.parse(await readFile(path, "utf8")); }
  catch { throw new Error("Preview configuration is missing or invalid"); }
}

const smoke = await readConfig(resolve(root, "wrangler.staging-preview.json"));
assert(isDeepStrictEqual(smoke, {
  name: "nonna",
  main: "./src/staging-smoke-worker.ts",
  compatibility_date: "2026-11-27",
  workers_dev: false,
  preview_urls: true,
  previews: {
    d1_databases: [{ binding: "DB", database_name: "nonna-db-staging",
      database_id: "12ef234d-3e41-456b-985a-3ca1be002817", migrations_dir: "migrations" }],
    r2_buckets: [
      { binding: "MEDIA", bucket_name: "nonna-media-staging" },
      { binding: "PRIVATE_MEDIA", bucket_name: "nonna-private-staging" },
      { binding: "BACKUPS", bucket_name: "nonna-backup-staging" },
    ],
  },
}), "Existing staging inventory changed; stop for independent review");

const client = resolve(root, "dist/client");
assert.equal(await realpath(client), client, "Client output must be the actual dist/client directory");
assert((await stat(resolve(client, "index.html"))).isFile(), "Build the reviewed client first");

const disabled = Object.fromEntries([
  "DEV_AUTH_ENABLED", "PROTECTED_AUTH_ENABLED", "PROTECTED_CMS_ENABLED", "PROTECTED_PRIVACY_ENABLED",
  "PROTECTED_EMPLOYEE_ROSTER_ENABLED", "PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED", "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED",
  "PROTECTED_STAFF_ORDERING_ENABLED", "PROTECTED_SERVICE_DAYS_ENABLED", "PROTECTED_ACTUAL_RESERVATIONS_ENABLED",
  "PROTECTED_ACTUAL_ARRIVALS_ENABLED", "PROTECTED_ZONE_LAYOUT_ENABLED", "PROTECTED_ACTUAL_REPORTING_ENABLED",
  "PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED", "PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED", "PROTECTED_ACTUAL_KITCHEN_ENABLED",
  "PROTECTED_ACTUAL_FULFILLMENT_ENABLED", "PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED", "PROTECTED_ACTUAL_FEEDBACK_ENABLED",
  "PRODUCTION_AUTH_ENABLED", "PRODUCTION_OWNER_ACCESS_APPROVED", "PRODUCTION_OPERATION_ENABLED",
  "PRODUCTION_PUBLIC_CONTENT_ENABLED", "PRODUCTION_PUBLIC_CONTENT_APPROVED", "PRODUCTION_SECURITY_REVIEW_APPROVED",
  "PRODUCTION_RELEASE_APPROVED", "PRIVACY_POLICY_APPROVED", "TEST_OPERATION_ENABLED", "TEST_PUBLIC_CONTENT_ENABLED",
  "TEST_AUTH_EMAIL_SINK_ENABLED", "ANALYTICS_ENABLED", "PUBLIC_CONTENT_ENABLED", "MEDIA_PUBLISHING_ENABLED",
  "RESERVATIONS_ENABLED", "PUBLIC_FEEDBACK_ENABLED", "FEEDBACK_SURVEY_APPROVED", "RESEND_DELIVERY_ENABLED",
  "RESEND_LIVE_DELIVERY_APPROVED", "LINE_DELIVERY_ENABLED", "LINE_LIVE_DELIVERY_APPROVED", "AUTH_EMAIL_LIVE_ENABLED",
  "RESERVATION_EMAIL_DELIVERY_ENABLED", "SYSTEM_NOTIFICATION_DELIVERY_ENABLED",
].map((flag) => [flag, "false"]));

// The default is the wall alone. An explicitly authorized owner-workspace
// rollout may enable existing protected sign-in and CMS, not bootstrap delivery.
const ownerWorkspace = args.includes("--owner-workspace");
const website = args.includes("--website");
const config = {
  name: smoke.name,
  main: "../src/staging-preview-worker.ts",
  compatibility_date: smoke.compatibility_date,
  workers_dev: false,
  preview_urls: true,
  assets: { directory: "../dist/client", binding: "ASSETS", not_found_handling: "single-page-application", run_worker_first: true },
  previews: {
    d1_databases: smoke.previews.d1_databases.map((binding) => ({ ...binding, migrations_dir: "../migrations" })),
    r2_buckets: smoke.previews.r2_buckets,
    vars: {
      ...disabled,
      STAGING_PREVIEW_WEBSITE_ENABLED: website ? "true" : "false",
      APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
      ANALYTICS_RATE_LIMIT: "60", ANALYTICS_RETENTION_DAYS: "90", PUBLIC_ORIGIN: "",
      ...(ownerWorkspace ? { PROTECTED_AUTH_ENABLED: "true", PROTECTED_CMS_ENABLED: "true" } : {}),
    },
  },
};

// No secrets, credentials, provider bindings, production vars, triggers, or
// routes are accepted by this generator. The only output is a local file.
if (args.includes("--check")) {
  assert(isDeepStrictEqual(await readConfig(output), config), "Generated Preview configuration changed");
} else {
  await mkdir(resolve(root, ".local"), { recursive: true });
  await writeFile(output, `${JSON.stringify(config, null, 2)}\n`, { flag: "wx", mode: 0o600 });
}
console.log(`Verified staging-only application Preview configuration (${ownerWorkspace ? "owner workspace" : "gate only"}).`);
