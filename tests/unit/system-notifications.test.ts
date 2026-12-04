import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createVerifiedSystemIncident, dispatchSystemNotification, handleSystemNotificationsScheduled,
  resolveSystemNotificationState, systemNotificationCron } from "../../src/modules/system-notifications";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";

const databases: DatabaseSync[] = [];
class Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new Statement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() { const result = this.db.prepare(this.sql).run(...this.values); return { success: true, meta: { changes: Number(result.changes) } }; }
}

function database(seedBeforeMigration = false) {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY, status TEXT NOT NULL, role TEXT NOT NULL);
    CREATE TABLE privacy_requests(
      id TEXT PRIMARY KEY, request_type TEXT NOT NULL, record_type TEXT NOT NULL,
      identity_status TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL,
      is_synthetic INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE audit_events(
      id TEXT PRIMARY KEY, actor_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL, request_id TEXT NOT NULL, occurred_at TEXT NOT NULL, details_json TEXT NOT NULL
    );
  `);
  const insertPrivacy = () => sqlite.prepare("INSERT INTO privacy_requests VALUES (?, 'access', 'reservation', 'pending', 'open', 1, 1, ?, ?)")
    .run("12345678-1234-4123-8123-123456789abc", "2026-12-02T10:00:00.000Z", "2026-12-02T10:00:00.000Z");
  if (seedBeforeMigration) insertPrivacy();
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0076_system_notifications.sql"), "utf8"));
  const db = {
    prepare: (sql: string) => new Statement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements as unknown as Statement[]) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  } as unknown as D1Database;
  sqlite.prepare("INSERT INTO users VALUES ('owner-1', 'active', 'owner')").run();
  if (!seedBeforeMigration) insertPrivacy();
  return { db, sqlite };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

function isolatedDeliveryEnv(db: D1Database, overrides: Record<string, unknown> = {}) {
  return isolatedActualTestEnv({ SYSTEM_NOTIFICATION_DELIVERY_ENABLED: "true", RESEND_DELIVERY_ENABLED: "true",
    RESEND_API_KEY: "test-only", RESEND_REPLY_TO: "support@example.test", SYSTEM_NOTIFICATION_RECIPIENT: "ops@example.test",
    NONNA_APPLICATION_BASE_URL: "https://admin.nonnacafe.cc.cd/", DB: db, ...overrides }) as unknown as Env;
}

function approvedProductionDeliveryEnv(db: D1Database) {
  return {
    APP_ENV: "production", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_OWNER_EMAIL: "owner@example.test",
    PRODUCTION_AUTH_ENABLED: "true", PRODUCTION_OWNER_ACCESS_APPROVED: "true", PRODUCTION_OPERATION_ENABLED: "true",
    PRODUCTION_RELEASE_APPROVED: "true", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
    PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED: "true", SYSTEM_NOTIFICATION_DELIVERY_ENABLED: "true",
    RESEND_DELIVERY_ENABLED: "true", RESEND_LIVE_DELIVERY_APPROVED: "true", RESEND_API_KEY: "isolated-test-only",
    RESEND_REPLY_TO: "support@example.test", SYSTEM_NOTIFICATION_RECIPIENT: "ops@example.test",
    NONNA_APPLICATION_BASE_URL: "https://admin.nonnacafe.cc.cd/", DB: db,
  } as unknown as Env;
}

describe("system notification records", () => {
  it("queues deduplicated privacy receipt and lifecycle notices without requester details", () => {
    const { sqlite } = database();
    sqlite.prepare(`UPDATE privacy_requests SET identity_status='verified', revision=2, updated_at='2026-12-02T10:05:00Z'
      WHERE id='12345678-1234-4123-8123-123456789abc'`).run();
    sqlite.prepare(`UPDATE privacy_requests SET status='approved', revision=3, updated_at='2026-12-02T10:10:00Z'
      WHERE id='12345678-1234-4123-8123-123456789abc'`).run();
    const rows = sqlite.prepare("SELECT classification, reference, cms_path, recipient, state FROM system_notification_outbox ORDER BY created_at, id").all() as Array<Record<string, string>>;
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.classification)).toEqual([
      "privacy_request_received", "privacy_owner_action_required", "privacy_request_lifecycle",
    ]);
    expect(rows[0]).toMatchObject({ reference: "PRV-12345678", recipient: "owner-operations", state: "pending" });
    expect(rows[0]?.cms_path).toBe("/admin/privacy?section=privacy&request=12345678-1234-4123-8123-123456789abc");
    expect(rows[2]?.cms_path).toBe("/admin/privacy?section=privacy&request=12345678-1234-4123-8123-123456789abc");
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM system_notification_outbox WHERE event_key LIKE 'privacy-request:%'").get())
      .toEqual({ count: 3 });
  });

  it("backfills open privacy work once when the notification migration is applied", () => {
    const { sqlite } = database(true);
    expect(sqlite.prepare("SELECT classification, reference FROM system_notification_outbox").get())
      .toEqual({ classification: "privacy_request_received", reference: "PRV-12345678" });
  });

  it("records only owner or manager verified critical incidents with durable deduplicated notices", async () => {
    const { db, sqlite } = database();
    const result = await createVerifiedSystemIncident(db, { id: "owner-1" }, {
      classification: "recovery_failure", evidenceReference: "incident:synthetic-recovery-failure-001", isSynthetic: true,
      requestId: "request-incident-0001",
      now: "2026-12-02T10:12:00.000Z",
    });
    expect(sqlite.prepare("SELECT classification, reference, cms_path, is_synthetic FROM system_notification_outbox WHERE incident_type='recovery_failure'").get())
      .toMatchObject({ classification: "critical_system_incident", reference: result.reference,
        cms_path: `/admin/system-health?section=system-health&incident=${result.id}`, is_synthetic: 1 });
    expect(sqlite.prepare("SELECT action, request_id FROM audit_events WHERE entity_id = ?").get(result.id))
      .toEqual({ action: "system.incident.verified", request_id: "request-incident-0001" });
    expect(() => sqlite.prepare(`INSERT INTO system_incidents VALUES
      ('incident-2','backup_failure','backup-run:12345678','missing-user','2026-12-02T10:12:00Z',1)`).run()).toThrow();
  });

  it("keeps provider sending disabled by default and records accepted delivery when explicitly enabled", async () => {
    const { db, sqlite } = database();
    const notification = sqlite.prepare("SELECT id, revision FROM system_notification_outbox LIMIT 1").get() as { id: string; revision: number };
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { to: string[]; subject: string; text: string; from: string };
      expect(body.to).toEqual(["ops@example.test"]);
      expect(body.from).toBe("NONNA Café <nonna@astarianhq.com>");
      expect(body.text).toContain("https://admin.nonnacafe.cc.cd/admin/privacy?section=privacy&request=");
      expect(body.text).not.toMatch(/requester@example\.test|private-photo-001|secret-token-001|password-1234/i);
      return new Response(JSON.stringify({ id: "re_system_notice_123" }), { status: 200 });
    });
    const disabled = await dispatchSystemNotification(db, {
      APP_ENV: "development", RESEND_API_KEY: "test-only", RESEND_REPLY_TO: "support@example.test",
      SYSTEM_NOTIFICATION_RECIPIENT: "ops@example.test",
      NONNA_APPLICATION_BASE_URL: "https://admin.nonnacafe.cc.cd/",
    } as unknown as Env, notification.id, notification.revision, fetcher);
    expect(disabled.kind).toBe("disabled");
    expect(fetcher).not.toHaveBeenCalled();

    const accepted = await dispatchSystemNotification(db, isolatedDeliveryEnv(db), notification.id, notification.revision, fetcher);
    expect(accepted).toMatchObject({ kind: "complete", state: "accepted", attempts: 1, revision: 2 });
    expect(sqlite.prepare("SELECT state, attempt_count, provider_accepted_at, provider_request_id FROM system_notification_outbox WHERE id=?").get(notification.id))
      .toMatchObject({ state: "accepted", attempt_count: 1, provider_request_id: "re_system_notice_123" });
    expect(sqlite.prepare("SELECT outcome, attempt_number FROM system_notification_attempts WHERE outbox_id=?").get(notification.id))
      .toEqual({ outcome: "accepted", attempt_number: 1 });
  });

  it("sanitizes transport failures and queues a bounded retry without persisting the exception", async () => {
    const { db, sqlite } = database();
    const notification = sqlite.prepare("SELECT id, revision FROM system_notification_outbox LIMIT 1").get() as { id: string; revision: number };
    const fetcher = vi.fn(async () => { throw new Error("token=secret-value"); });
    const result = await dispatchSystemNotification(db, isolatedDeliveryEnv(db), notification.id, notification.revision, fetcher as typeof fetch);
    expect(result).toMatchObject({ kind: "complete", state: "retry", attempts: 1 });
    expect(sqlite.prepare("SELECT state, last_error_code FROM system_notification_outbox WHERE id=?").get(notification.id))
      .toEqual({ state: "retry", last_error_code: "provider_transport_failed" });
    const stored = JSON.stringify(sqlite.prepare("SELECT * FROM system_notification_attempts WHERE outbox_id=?").get(notification.id));
    expect(stored).not.toContain("secret-value");
  });

  it("records permanent Resend rejection instead of leaving the notification pending", async () => {
    const { db, sqlite } = database();
    const notification = sqlite.prepare("SELECT id, revision FROM system_notification_outbox LIMIT 1").get() as { id: string; revision: number };
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ message: "rejected" }), { status: 403 }));
    const result = await dispatchSystemNotification(db, isolatedDeliveryEnv(db), notification.id, notification.revision, fetcher as typeof fetch);
    expect(result).toMatchObject({ kind: "complete", state: "failed", attempts: 1 });
    expect(sqlite.prepare("SELECT state, attempt_count, last_error_code FROM system_notification_outbox WHERE id=?").get(notification.id))
      .toEqual({ state: "failed", attempt_count: 1, last_error_code: "provider_request_rejected" });
    expect(sqlite.prepare("SELECT outcome, error_code FROM system_notification_attempts WHERE outbox_id=?").get(notification.id))
      .toEqual({ outcome: "permanent_failure", error_code: "provider_request_rejected" });
  });

  it("dispatches only an explicitly enabled, bounded due batch on its scheduled event", async () => {
    const { db, sqlite } = database();
    const now = new Date().toISOString();
    for (let index = 1; index <= 12; index += 1) {
      const suffix = String(index).padStart(12, "0");
      sqlite.prepare(`INSERT INTO privacy_requests VALUES (?, 'access', 'reservation', 'pending', 'open', 1, 1, ?, ?)`)
        .run(`12345678-1234-4123-8123-${suffix}`, now, now);
    }
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ id: "re_system_notice_batch" }), { status: 200 }));
    const event = { scheduledTime: Date.now(), cron: systemNotificationCron };
    const env = isolatedDeliveryEnv(db);
    const disabled = await handleSystemNotificationsScheduled(event, { ...env, SYSTEM_NOTIFICATION_DELIVERY_ENABLED: "false" }, fetcher);
    expect(disabled).toEqual({ kind: "skipped" });
    expect(fetcher).not.toHaveBeenCalled();
    const unaddressed = await handleSystemNotificationsScheduled(event, { ...env, SYSTEM_NOTIFICATION_RECIPIENT: "" }, fetcher);
    expect(unaddressed).toEqual({ kind: "skipped" });
    expect(fetcher).not.toHaveBeenCalled();

    const result = await handleSystemNotificationsScheduled(event, env, fetcher);
    expect(result).toEqual({ kind: "processed", attempted: 10, accepted: 10, retrying: 0, failed: 0 });
    expect(fetcher).toHaveBeenCalledTimes(10);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM system_notification_outbox WHERE state='pending'").get())
      .toEqual({ count: 3 });
  });

  it("filters the authorized scheduled provenance before applying the batch limit", async () => {
    const { db, sqlite } = database();
    const now = new Date().toISOString();
    for (let index = 1; index <= 12; index += 1) {
      const suffix = String(index).padStart(12, "0");
      sqlite.prepare(`INSERT INTO privacy_requests VALUES (?, 'access', 'reservation', 'pending', 'open', 1, 1, ?, ?)`)
        .run(`32345678-1234-4123-8123-${suffix}`, now, now);
    }
    const actualRequestId = "42345678-1234-4123-8123-123456789abc";
    sqlite.prepare(`INSERT INTO privacy_requests VALUES (?, 'access', 'reservation', 'pending', 'open', 1, 0, ?, ?)`)
      .run(actualRequestId, now, now);
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ id: "re_system_notice_actual" }), { status: 200 }));

    const result = await handleSystemNotificationsScheduled({ scheduledTime: Date.now(), cron: systemNotificationCron },
      approvedProductionDeliveryEnv(db), fetcher as typeof fetch);

    expect(result).toEqual({ kind: "processed", attempted: 1, accepted: 1, retrying: 0, failed: 0 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(sqlite.prepare("SELECT state FROM system_notification_outbox WHERE event_key = ?")
      .get(`privacy-request:${actualRequestId}:created`)).toEqual({ state: "accepted" });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM system_notification_outbox WHERE is_synthetic=1 AND state='pending'")
      .get()).toEqual({ count: 13 });
  });

  it("requires centralized live-provider approval for both manual and scheduled production dispatch", async () => {
    const { db, sqlite } = database();
    const notification = sqlite.prepare("SELECT id, revision FROM system_notification_outbox LIMIT 1").get() as { id: string; revision: number };
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ id: "must-not-be-sent" }), { status: 200 }));
    const env = {
      APP_ENV: "production", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_OWNER_EMAIL: "owner@example.test",
      PRODUCTION_AUTH_ENABLED: "true", PRODUCTION_OWNER_ACCESS_APPROVED: "true",
      PRODUCTION_OPERATION_ENABLED: "true", PRODUCTION_SECURITY_REVIEW_APPROVED: "true", PRODUCTION_RELEASE_APPROVED: "true",
      PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED: "true", SYSTEM_NOTIFICATION_DELIVERY_ENABLED: "true",
      RESEND_DELIVERY_ENABLED: "true", RESEND_LIVE_DELIVERY_APPROVED: "false",
      RESEND_API_KEY: "test-only", RESEND_REPLY_TO: "support@example.test", SYSTEM_NOTIFICATION_RECIPIENT: "ops@example.test",
      NONNA_APPLICATION_BASE_URL: "https://admin.nonnacafe.cc.cd/", DB: db, MEDIA: {}, PRIVATE_MEDIA: {}, BACKUPS: {},
    } as unknown as Env;

    expect(await dispatchSystemNotification(db, env, notification.id, notification.revision, fetcher)).toEqual({ kind: "disabled" });
    expect(await handleSystemNotificationsScheduled({ scheduledTime: Date.now(), cron: systemNotificationCron }, env, fetcher))
      .toEqual({ kind: "skipped" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uses bounded retry and terminal failure states", () => {
    expect(resolveSystemNotificationState("transient_failure", "provider_transport_failed", 1))
      .toEqual({ state: "retry", errorCode: "provider_transport_failed" });
    expect(resolveSystemNotificationState("transient_failure", "provider_transport_failed", 4))
      .toEqual({ state: "failed", errorCode: "provider_retry_exhausted" });
    expect(resolveSystemNotificationState("permanent_failure", "provider_invalid_message", 1))
      .toEqual({ state: "failed", errorCode: "provider_invalid_message" });
  });
});
