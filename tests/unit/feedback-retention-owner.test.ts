import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { FeedbackRetentionManagementSchema, FeedbackRetentionResultSchema } from "../../packages/contracts/src";
import { digest } from "../../src/modules/auth";
import worker from "../../src/worker";

// Disposable SQLite only. Use the real migration schema and protected session lookup.
function databaseBinding(sqlite: DatabaseSync): D1Database {
  function prepare(sql: string) {
    const statement = sqlite.prepare(sql);
    let values: SQLInputValue[] = [];
    return {
      bind(...args: SQLInputValue[]) { values = args; return this; },
      async first() { return statement.get(...values) ?? null; },
      async all() { return { results: statement.all(...values) }; },
      async run() { return { meta: { changes: Number(statement.run(...values).changes) } }; },
      execute() {
        if (/\bRETURNING\b/i.test(sql)) {
          const results = statement.all(...values);
          return { results, meta: { changes: results.length } };
        }
        return { results: [], meta: { changes: Number(statement.run(...values).changes) } };
      },
    };
  }
  return {
    prepare,
    async batch(statements: ReturnType<typeof prepare>[]) {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((statement) => statement.execute());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
}

describe("protected actual feedback retention owner lifecycle", () => {
  it("creates, lists and retires a reviewed draft; keeps activation and intake disabled without approval", async () => {
    const sqlite = new DatabaseSync(":memory:");
    try {
      const migrations = new URL("../../migrations/", import.meta.url);
      for (const name of readdirSync(migrations).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) {
        sqlite.exec(readFileSync(new URL(name, migrations), "utf8"));
      }
      const now = new Date().toISOString();
      const ownerId = "retention-test-owner";
      const email = "retention-owner@example.test";
      const sessionToken = "disposable-retention-session";
      const csrfToken = "disposable-retention-csrf-token";
      // Fictional test-only identity and already established session; no live credentials or provider.
      sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
        VALUES (?, ?, 'Retention test owner', 'owner', 'active', 'development', ?, ?, 0)`).run(ownerId, email, now, now);
      sqlite.prepare(`INSERT INTO account_auth_credentials (user_id, password_salt, password_hash, password_iterations,
        verified_email_hash, email_verified_at, updated_at) VALUES (?, ?, ?, 200000, ?, ?, ?)`)
        .run(ownerId, "a".repeat(32), "b".repeat(64), await digest(email), now, now);
      sqlite.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
        VALUES (?, 'email_password', 0, ?, ?)`).run(ownerId, now, now);
      sqlite.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
        VALUES ('retention-test-session', ?, ?, ?, ?, ?, 'email_password')`)
        .run(ownerId, await digest(sessionToken), csrfToken, now, new Date(Date.now() + 3600000).toISOString());
      sqlite.prepare(`INSERT INTO retention_policies (id, record_type, purpose, retention_days, state, is_synthetic, created_at, updated_at)
        VALUES ('other-policy', 'reservation', 'Unrelated policy', 90, 'draft', 0, ?, ?),
        ('synthetic-policy', 'feedback', 'Unrelated synthetic policy', 30, 'draft', 1, ?, ?)`).run(now, now, now, now);
      const env = {
        APP_ENV: "test", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "disposable",
        TEST_RESOURCE_SCOPE: "disposable", TEST_OPERATION_ENABLED: "true", DEV_AUTH_ENABLED: "false",
        PROTECTED_AUTH_ENABLED: "true", PROTECTED_PRIVACY_ENABLED: "true", PROTECTED_ACTUAL_FEEDBACK_ENABLED: "true",
        PUBLIC_FEEDBACK_ENABLED: "false", FEEDBACK_SURVEY_APPROVED: "false", PRIVACY_POLICY_APPROVED: "false",
        DB: databaseBinding(sqlite),
      } as unknown as Env;
      const origin = "https://retention.example.test";
      const path = "/api/v1/admin/privacy/protected/feedback-policies";
      const request = (suffix = "", body?: object) => worker.request(`${origin}${path}${suffix}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { Cookie: `nonna_session=${sessionToken}`, Origin: origin, "X-CSRF-Token": csrfToken, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }, env);
      const initial = await request();
      expect(initial.status).toBe(200);
      expect(FeedbackRetentionManagementSchema.parse(await initial.json())).toEqual({ activationAllowed: false, policies: [], eligibleCount: null });
      const draft = await request("", { purpose: "Review customer feedback", retentionDays: 90 });
      expect(draft.status).toBe(201);
      const created = FeedbackRetentionResultSchema.parse(await draft.json());
      expect(created).toMatchObject({ state: "draft", revision: 1 });
      const listed = await request();
      expect(listed.status).toBe(200);
      expect(FeedbackRetentionManagementSchema.parse(await listed.json()).policies).toEqual([
        { ...created, purpose: "Review customer feedback", retentionDays: 90, approvedAt: null },
      ]);
      const activation = await request(`/${created.id}/activate`, { expectedRevision: 1, expectedActive: null, confirmed: true });
      expect(activation.status).toBe(503);
      const retired = await request(`/${created.id}/retire`, { expectedRevision: 1, confirmed: true });
      expect(retired.status).toBe(200);
      expect(FeedbackRetentionResultSchema.parse(await retired.json())).toEqual({ id: created.id, state: "retired", revision: 2 });
      expect(sqlite.prepare("SELECT state, revision, is_synthetic FROM retention_policies WHERE id = ?").get(created.id))
        .toMatchObject({ state: "retired", revision: 2, is_synthetic: 0 });
      expect(sqlite.prepare("SELECT count(*) AS count FROM retention_policies WHERE id IN ('other-policy', 'synthetic-policy') AND state = 'draft' AND revision = 1").get())
        .toMatchObject({ count: 2 });
      expect(sqlite.prepare("SELECT action, actor_id FROM audit_events WHERE entity_id = ? ORDER BY action").all(created.id)).toEqual([
        { action: "privacy.policy.drafted", actor_id: ownerId }, { action: "privacy.policy.retired", actor_id: ownerId },
      ]);
      const availability = await worker.request(`${origin}/api/v1/feedback/availability?locale=en`, {}, env);
      expect(availability.status).toBe(200);
      expect(await availability.json()).toEqual({ state: "disabled" });
      expect(sqlite.prepare("SELECT count(*) AS count FROM customer_feedback").get()).toMatchObject({ count: 0 });
    } finally {
      sqlite.close();
    }
  });
});
