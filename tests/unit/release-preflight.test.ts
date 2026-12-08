import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evaluateReleasePreflight, findClientSecretBindings, parseJsonc } from "../../scripts/preflight-release.mjs";

const disabled = Object.fromEntries([
  "DEV_AUTH_ENABLED", "PROTECTED_AUTH_ENABLED", "PROTECTED_CMS_ENABLED", "PROTECTED_PRIVACY_ENABLED",
  "PROTECTED_EMPLOYEE_ROSTER_ENABLED", "PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED", "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED", "PROTECTED_STAFF_ORDERING_ENABLED",
  "PROTECTED_SERVICE_DAYS_ENABLED", "PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED", "PROTECTED_ACTUAL_KITCHEN_ENABLED",
  "PROTECTED_ACTUAL_FULFILLMENT_ENABLED", "PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED",
  "PROTECTED_ACTUAL_RESERVATIONS_ENABLED", "PROTECTED_ACTUAL_ARRIVALS_ENABLED", "PROTECTED_ZONE_LAYOUT_ENABLED",
  "PROTECTED_ACTUAL_REPORTING_ENABLED", "PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED",
  "PRODUCTION_AUTH_ENABLED", "PRODUCTION_OWNER_ACCESS_APPROVED", "PRODUCTION_OPERATION_ENABLED",
  "PRODUCTION_PUBLIC_CONTENT_ENABLED", "PRODUCTION_PUBLIC_CONTENT_APPROVED", "PRODUCTION_SECURITY_REVIEW_APPROVED", "PRODUCTION_RELEASE_APPROVED",
  "TEST_OPERATION_ENABLED", "TEST_PUBLIC_CONTENT_ENABLED", "TEST_AUTH_EMAIL_SINK_ENABLED",
  "PUBLIC_CONTENT_ENABLED", "MEDIA_PUBLISHING_ENABLED", "RESERVATIONS_ENABLED", "RESEND_DELIVERY_ENABLED",
  "RESEND_LIVE_DELIVERY_APPROVED", "AUTH_EMAIL_LIVE_ENABLED", "RESERVATION_EMAIL_DELIVERY_ENABLED",
  "SYSTEM_NOTIFICATION_DELIVERY_ENABLED", "LINE_DELIVERY_ENABLED", "LINE_LIVE_DELIVERY_APPROVED", "PRIVACY_POLICY_APPROVED",
].map((key) => [key, "false"]));

const configuration = () => ({
  name: "nonna-cafe",
  d1_databases: [{ binding: "DB", database_name: "nonna-local", database_id: "00000000-0000-0000-0000-000000000000" }],
  r2_buckets: [
    { binding: "MEDIA", bucket_name: "nonna-media-local" },
    { binding: "PRIVATE_MEDIA", bucket_name: "nonna-private-local" },
  ],
  env: {
    production: {
      name: "nonna",
      vars: { ...disabled, APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production" },
      d1_databases: [{ binding: "DB", database_name: "nonna-db-production", database_id: "11111111-1111-4111-8111-111111111111", migrations_dir: "migrations" }],
      r2_buckets: [
        { binding: "MEDIA", bucket_name: "nonna-media-production" },
        { binding: "PRIVATE_MEDIA", bucket_name: "nonna-private-production" },
        { binding: "BACKUPS", bucket_name: "nonna-backup-production" },
      ],
    },
  },
});

const staging = {
  previews: {
    d1_databases: [{ binding: "DB", database_name: "nonna-db-staging", database_id: "22222222-2222-4222-8222-222222222222" }],
    r2_buckets: [
      { binding: "MEDIA", bucket_name: "nonna-media-staging" },
      { binding: "PRIVATE_MEDIA", bucket_name: "nonna-private-staging" },
      { binding: "BACKUPS", bucket_name: "nonna-backup-staging" },
    ],
  },
};
const migrations = ["0001_schema.sql", "0002_more.sql"];
const migrationFiles = migrations.map((name, index) => ({ path: `migrations/${name}`, sha256: String(index + 1).repeat(64), bytes: 128 }));
const artifacts = [
  { path: "client/index.html", sha256: "a".repeat(64), bytes: 20 },
  { path: "worker/index.js", sha256: "b".repeat(64), bytes: 400 },
];
const candidate = (overrides = {}) => evaluateReleasePreflight({
  config: configuration(), stagingConfig: staging, migrationNames: migrations, migrationFiles, artifactFiles: artifacts,
  dependencyLockSha256: "e".repeat(64), dependencyLockVersion: 3, dependencyRootVersion: "0.1.0",
  sourceSha: "a".repeat(40), sourceTree: "b".repeat(40), workingTreeClean: true, ...overrides,
});

describe("release preflight", () => {
  it("parses JSONC comments without stripping URL or comment-like string content", () => {
    expect(parseJsonc('{\n// comment\n"url":"https://example.test/a//b", /* inline */ "text":"// not a comment",\n}'))
      .toEqual({ url: "https://example.test/a//b", text: "// not a comment" });
  });

  it("does not mistake the candidate manifest or Worker output for client secrets", () => {
    const dist = mkdtempSync(join(tmpdir(), "nonna-release-preflight-"));
    try {
      mkdirSync(join(dist, "client", "assets"), { recursive: true });
      mkdirSync(join(dist, "worker"), { recursive: true });
      writeFileSync(join(dist, "candidate-manifest.json"), '{"secretNames":["RESEND_API_KEY"]}');
      writeFileSync(join(dist, "worker", "index.js"), 'const secretName = "RESEND_API_KEY";');
      writeFileSync(join(dist, "client", "assets", "app.js"), "export const ready = true;");

      expect(findClientSecretBindings(dist)).toEqual([]);
      writeFileSync(join(dist, "client", "assets", "app.js"), 'const secretName = "RESEND_API_KEY";');
      expect(findClientSecretBindings(dist)).toEqual(["RESEND_API_KEY"]);
    } finally {
      rmSync(dist, { recursive: true, force: true });
    }
  });

  it("attests a clean isolated package without authorizing production deployment", () => {
    const result = candidate({
      configSha256: "c".repeat(64),
      applicationVersion: "0.1.0",
      artifactFiles: [...artifacts, { path: "candidate-manifest.json", sha256: "d".repeat(64), bytes: 500 }],
    });
    expect(result.status).toBe("ready_for_owner_review");
    expect(result.releaseQualified).toBe(false);
    expect(result.productionDeploymentAuthorized).toBe(false);
    expect(result.deploymentPerformed).toBe(false);
    expect(result.candidateManifestSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.artifacts.map(({ path }) => path)).toEqual(["client/index.html", "worker/index.js"]);
  });

  it("blocks resource reuse, unsafe flags, incomplete migrations, missing hashes and dirty trees", () => {
    const config = configuration();
    config.env.production.r2_buckets[0].bucket_name = "nonna-media-staging";
    (config.env.production.vars as Record<string, string>).PROTECTED_AUTH_ENABLED = "true";
    (config.env.production.vars as Record<string, string>).TEST_AUTH_EMAIL_SINK_ENABLED = "true";
    const result = candidate({
      config,
      migrationNames: ["0001_schema.sql", "0003_gap.sql"],
      artifactFiles: [{ path: "client/index.html", sha256: null, bytes: 20 }],
      workingTreeClean: false,
    });
    expect(result.status).toBe("blocked");
    expect(result.issues).toContain("production.binding_not_isolated:MEDIA");
    expect(result.issues).toContain("production.activation_default_unsafe:PROTECTED_AUTH_ENABLED");
    expect(result.issues).toContain("production.activation_default_unsafe:TEST_AUTH_EMAIL_SINK_ENABLED");
    expect(result.issues).toContain("migrations.sequence_not_contiguous");
    expect(result.issues).toContain("artifact.frontend_missing_or_unhashed");
    expect(result.issues).toContain("artifact.worker_missing_or_unhashed");
    expect(result.issues).toContain("source.working_tree_dirty");
  });
});
