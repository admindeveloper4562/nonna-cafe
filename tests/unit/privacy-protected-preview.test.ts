import { createHash } from "node:crypto";
import { assumeAttestedProductOwner } from "./helpers/assume-attested-product-owner";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it, vi } from "vitest";
import worker from "../../src/worker";

const now = new Date().toISOString();
let role = "owner";
let capabilities = ["*"];
const statements: Array<{ sql: string; values: unknown[] }> = [];

function database() {
  return {
    prepare(sql: string) {
      const statement = { sql, values: [] as unknown[] };
      return {
        bind(...values: unknown[]) { statement.values = values; return this; },
        async first<T>() {
          statements.push(statement);
          if (sql.includes("FROM sessions s")) {
            const email = role === "owner" ? "owner@example.test" : "manager@example.test";
            return {
              id: `${role}-1`, email, displayName: "Test account", role,
              sessionId: "session-1", csrfToken: "csrf-token", authMethod: role === "manager" ? "employee_pin" : "email_password",
              verifiedEmailHash: createHash("sha256").update(email).digest("hex"),
            } as T;
          }
          if (sql.includes("SELECT COUNT(*) AS count FROM reservation_requests")) return { count: 3 } as T;
          if (sql.includes("SELECT COUNT(*) AS count FROM customer_feedback")) return { count: 1 } as T;
          return null;
        },
        async all<T>() {
          statements.push(statement);
          if (sql.includes("FROM role_permissions")) return { results: capabilities.map((capability) => ({ capability })) as T[] };
          if (sql.includes("FROM retention_policies WHERE is_synthetic = 0")) return { results: [
            { recordType: "reservation", retentionDays: 30, state: "active", revision: 4, approvedBy: "owner-1", approvedAt: now },
            { recordType: "feedback", retentionDays: 90, state: "draft", revision: 2, approvedBy: null, approvedAt: null },
          ] as T[] };
          return { results: [] as T[] };
        },
        async run() {
          statements.push(statement);
          return { success: true, meta: { changes: 1, last_row_id: 1 } };
        },
      };
    },
  } as unknown as D1Database;
}

function env(overrides: Record<string, unknown> = {}) {
  const DB = database();
  assumeAttestedProductOwner(DB, { id: "owner-1", email: "owner@example.test", sessionId: "session-1" });
  return {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_PRIVACY_ENABLED: "true",
    PUBLIC_ORIGIN: "https://staging.nonna.example", DB,
    ASSETS: { fetch: async () => new Response() }, ...overrides,
  } as never;
}

async function preview(environment: unknown, csrf = "csrf-token") {
  return worker.request("https://staging.nonna.example/api/v1/admin/privacy/protected/retention-preview", {
    method: "POST",
    headers: {
      Origin: "https://staging.nonna.example",
      Cookie: "nonna_session=protected-session",
      "Content-Type": "application/json",
      "X-CSRF-Token": csrf,
    },
    body: "{}",
  }, environment as never);
}

afterEach(() => {
  role = "owner";
  capabilities = ["*"];
  statements.length = 0;
  vi.restoreAllMocks();
});

it("previews only actual non-financial records and audits counts without disposition", async () => {
  const response = await preview(env());
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    scope: "actual", environment: "staging", previewOnly: true, deletionPerformed: false,
    records: [
      { recordType: "reservation", policyStatus: "active", policyRevision: 4, eligibleCount: 3 },
      { recordType: "feedback", policyStatus: "draft", policyRevision: 2, eligibleCount: 1 },
    ],
    exclusions: {
      paymentEvidence: "manual_owner_disposition_360_days",
      financialRecords: "excluded_pending_legal_retention_policy",
    },
  });
  expect(statements.some(({ sql, values }) => sql.includes("FROM retention_policies WHERE is_synthetic = 0") && values.length === 0)).toBe(true);
  const eligibilityQueries = statements.filter(({ sql }) => sql.includes("SELECT COUNT(*) AS count FROM"));
  expect(eligibilityQueries).toHaveLength(2);
  for (const { sql, values } of eligibilityQueries) {
    expect(sql).toContain("record.is_synthetic = ?");
    expect(values).toContain(0);
    expect(sql).toContain("privacy_legal_holds");
    expect(sql).toContain("privacy_retention_exceptions");
  }
  expect(statements.some(({ values }) => values.includes("privacy.retention.previewed"))).toBe(true);
  expect(statements.some(({ sql }) => /DELETE\s+FROM|UPDATE\s+(reservation_requests|customer_feedback)/i.test(sql))).toBe(false);
});

it("keeps the protected preview unavailable outside staging protected auth", async () => {
  for (const environment of [
    env({ APP_ENV: "development", DEV_AUTH_ENABLED: "true" }),
    env({ APP_ENV: "production" }),
    env({ PROTECTED_AUTH_ENABLED: "false" }),
    env({ DEV_AUTH_ENABLED: "true" }),
    env({ PROTECTED_PRIVACY_ENABLED: undefined }),
    env({ PROTECTED_PRIVACY_ENABLED: "false" }),
  ]) {
    expect((await preview(environment)).status).toBe(404);
  }
});

it("keeps the privacy preview staging-only when its dedicated gate is enabled", async () => {
  for (const environment of [env({ APP_ENV: "development" }), env({ APP_ENV: "production" })]) {
    expect((await preview(environment)).status).toBe(404);
  }
  expect((await preview(env({ PROTECTED_PRIVACY_ENABLED: "true" }))).status).toBe(200);
});

it("requires the privacy capability and a valid CSRF token", async () => {
  role = "manager";
  capabilities = ["settings:read"];
  expect((await preview(env())).status).toBe(403);

  role = "owner";
  capabilities = ["*"];
  expect((await preview(env(), "wrong-token")).status).toBe(403);
});

it("allows a manager with privacy:read to run the preview and grants no privacy write access", async () => {
  role = "manager";
  capabilities = ["privacy:read"];
  expect((await preview(env())).status).toBe(200);
  expect(capabilities).not.toContain("privacy:write");
  expect(capabilities).not.toContain("privacy:dispose");
});

it("migration 0083 grants managers only privacy:read", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE role_permissions (role TEXT NOT NULL, capability TEXT NOT NULL, PRIMARY KEY (role, capability));");
    db.exec("INSERT INTO role_permissions VALUES ('owner', '*'), ('manager', 'settings:read'), ('manager', 'settings:write'), ('marketing', 'content:read');");
    db.exec(readFileSync(resolve(process.cwd(), "migrations/0083_manager_privacy_read_capability.sql"), "utf8"));
    const managerPrivacy = db.prepare("SELECT capability FROM role_permissions WHERE role = 'manager' AND capability LIKE 'privacy:%' ORDER BY capability").all()
      .map((row: unknown) => (row as { capability: string }).capability);
    expect(managerPrivacy).toEqual(["privacy:read"]);
    expect(db.prepare("SELECT capability FROM role_permissions WHERE role = 'owner'").all()).toEqual([{ capability: "*" }]);
    expect(db.prepare("SELECT capability FROM role_permissions WHERE role = 'marketing'").all()).toEqual([{ capability: "content:read" }]);
  } finally { db.close(); }
});
