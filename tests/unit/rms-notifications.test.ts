import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Hono } from "hono";
import type { RequestEnvironment } from "../../src/modules/auth";
import { rmsNotificationApi, resolveSyntheticState } from "../../src/modules/rms-notifications";

const databases: DatabaseSync[] = [];

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function database() {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL,status TEXT NOT NULL,auth_provider TEXT NOT NULL);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,csrf_token TEXT,issued_at TEXT,expires_at TEXT,
      revoked_at TEXT,last_seen_at TEXT,auth_method TEXT);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY,user_id TEXT,employment_status TEXT,classification TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT,user_id TEXT,activated_at TEXT,pin_hash TEXT);
    CREATE TABLE role_permissions(role TEXT,capability TEXT,PRIMARY KEY(role,capability));
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,request_id TEXT,occurred_at TEXT,details_json TEXT);
    CREATE TABLE bills(id TEXT PRIMARY KEY,bill_reference TEXT,is_synthetic INTEGER NOT NULL);
    CREATE TABLE bill_payments(id TEXT PRIMARY KEY,bill_id TEXT NOT NULL,method TEXT NOT NULL,status TEXT NOT NULL,
      created_at TEXT NOT NULL,verified_at TEXT);
    CREATE TABLE bill_payment_evidence(id TEXT PRIMARY KEY,bill_id TEXT NOT NULL,payment_id TEXT NOT NULL,
      status TEXT NOT NULL,is_synthetic INTEGER NOT NULL,uploaded_at TEXT NOT NULL);
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0048_rms_line_outbox.sql"), "utf8"));
  const now = new Date().toISOString();
  const expiry = new Date(Date.now() + 60 * 60_000).toISOString();
  const users = [
    ["owner-1", "owner@example.test", "Synthetic Owner", "owner"],
    ["manager-1", "manager@example.test", "Synthetic Manager", "manager"],
    ["marketing-1", "marketing@example.test", "Synthetic Marketing", "marketing"],
    ["staff-1", "staff@example.test", "Synthetic Staff", "staff"],
  ] as const;
  const tokenEntries: Array<{ role: string; token: string; csrf: string }> = [];
  for (const [id, email, displayName, role] of users) {
    sqlite.prepare("INSERT INTO users VALUES (?, ?, ?, ?, 'active', 'development')").run(id, email, displayName, role);
    const token = `${role}-notification-session-token`;
    const csrf = `csrf-${role}`;
    tokenEntries.push({ role, token, csrf });
    sqlite.prepare(`INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'development')`).run(
      `session-${role}`, id, createHash("sha256").update(token).digest("hex"), csrf, now, expiry, now,
    );
  }
  sqlite.prepare("INSERT INTO role_permissions VALUES ('owner','*'),('marketing','rms:notifications:manage'),('staff','rms:notifications:manage')").run();

  sqlite.prepare("INSERT INTO bills VALUES ('bill-1','BILL-20261130-0001',1)").run();
  sqlite.prepare("INSERT INTO bill_payments VALUES ('payment-evidence','bill-1','bank_transfer','pending',?,NULL)").run(now);
  sqlite.prepare("INSERT INTO bill_payments VALUES ('payment-verified','bill-1','bank_transfer','pending',?,NULL)").run(now);
  sqlite.prepare("INSERT INTO bill_payments VALUES ('payment-rejected','bill-1','bank_transfer','pending',?,NULL)").run(now);
  sqlite.prepare("INSERT INTO bill_payment_evidence VALUES ('evidence-1','bill-1','payment-evidence','uploading',1,?)").run(now);
  sqlite.prepare("UPDATE bill_payment_evidence SET status='pending' WHERE id='evidence-1'").run();
  sqlite.prepare("UPDATE bill_payments SET status='verified',verified_at=? WHERE id='payment-verified'").run(now);
  sqlite.prepare("UPDATE bill_payments SET status='rejected',verified_at=? WHERE id='payment-rejected'").run(now);

  const db = {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements as unknown as SqliteStatement[]) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  const app = new Hono<RequestEnvironment>();
  app.use("*", async (context, next) => { context.set("requestId", "line-notification-test"); await next(); });
  app.route("/api/v1", rmsNotificationApi);
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as unknown as Env;
  return { app, db, env, sqlite, tokenEntries };
}

function headers(session: { token: string; csrf: string }, extra: Record<string, string> = {}) {
  return { Origin: "http://localhost", Cookie: `nonna_session=${session.token}`, "X-CSRF-Token": session.csrf, ...extra };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("synthetic RMS LINE outbox", () => {
  it("enqueues only payment evidence upload, verification and rejection with a PII-minimal payload", () => {
    const { sqlite } = database();
    const events = sqlite.prepare(`SELECT event_type AS eventType, event_key AS eventKey, channel, state, payload_json AS payload
      FROM rms_notification_outbox ORDER BY event_type`).all() as Array<Record<string, string>>;
    expect(events.map((event) => event.eventType)).toEqual([
      "payment_evidence_uploaded", "payment_rejected", "payment_verified",
    ]);
    expect(events.every((event) => event.channel === "line" && event.state === "pending")).toBe(true);
    expect(new Set(events.map((event) => event.eventKey)).size).toBe(3);
    expect(events.map((event) => event.payload).join(" ")).not.toContain("@example.test");
    expect(events.map((event) => event.payload).join(" ")).not.toContain("Synthetic");
  });

  it("enforces local owner/manager access, CSRF, idempotency and a four-attempt synthetic ceiling", async () => {
    const { app, db, env, sqlite, tokenEntries } = database();
    const session = (role: string) => tokenEntries.find((entry) => entry.role === role)!;
    const list = (user?: { token: string; csrf: string }, runtime = env) => app.request("http://localhost/api/v1/admin/rms-notifications",
      { headers: user ? headers(user) : {} }, runtime);
    expect((await list()).status).toBe(401);
    expect((await list(session("marketing"))).status).toBe(403);
    expect((await list(session("staff"))).status).toBe(403);
    const stagingEnv = { ...env, APP_ENV: "staging" } as unknown as Env;
    expect((await list(session("manager"), stagingEnv)).status).toBe(404);

    const manager = session("manager");
    const listing = await list(manager);
    expect(listing.status).toBe(200);
    const queue = await listing.json() as { items: Array<{ id: string; eventType: string; state: string }>; synthetic: boolean; externalDeliveryEnabled: boolean };
    expect(queue.synthetic).toBe(true);
    expect(queue.externalDeliveryEnabled).toBe(false);
    expect(queue.items).toHaveLength(3);
    const uploaded = queue.items.find((item) => item.eventType === "payment_evidence_uploaded")!;
    const path = `http://localhost/api/v1/admin/rms-notifications/${uploaded.id}/process`;
    const bodyFor = (revision: number, syntheticOutcome: string) => JSON.stringify({ expectedRevision: revision, syntheticOutcome });
    const noCsrf = await app.request(path, {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${manager.token}`, "Idempotency-Key": "notification-attempt-0001", "Content-Type": "application/json" },
      body: bodyFor(1, "delivered"),
    }, env);
    expect(noCsrf.status).toBe(403);

    const attempt = async (revision: number, number: number) => app.request(path, {
      method: "POST", headers: headers(manager, { "Idempotency-Key": `notification-attempt-${String(number).padStart(4, "0")}`, "Content-Type": "application/json" }),
      body: bodyFor(revision, "transient_failure"),
    }, env);
    const first = await attempt(1, 1);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ state: "retry", attempts: 1, revision: 2, created: true, synthetic: true });
    const replay = await attempt(1, 1);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ state: "retry", attempts: 1, revision: 2, created: false });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM rms_notification_attempts").get()).toEqual({ count: 1 });
    const changedReplay = await app.request(path, {
      method: "POST", headers: headers(manager, { "Idempotency-Key": "notification-attempt-0001", "Content-Type": "application/json" }),
      body: bodyFor(1, "delivered"),
    }, env);
    expect(changedReplay.status).toBe(409);

    expect((await attempt(2, 2)).status).toBe(200);
    expect((await attempt(3, 3)).status).toBe(200);
    const exhausted = await attempt(4, 4);
    expect(exhausted.status).toBe(200);
    expect(await exhausted.json()).toMatchObject({ state: "failed", attempts: 4, revision: 5 });
    expect((await attempt(5, 5)).status).toBe(409);
    expect(sqlite.prepare("SELECT state,attempt_count,last_error_code FROM rms_notification_outbox WHERE id=?").get(uploaded.id))
      .toEqual({ state: "failed", attempt_count: 4, last_error_code: "synthetic_retry_exhausted" });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM rms_notification_attempts WHERE outbox_id=?").get(uploaded.id)).toEqual({ count: 4 });

    const verifiedEvent = queue.items.find((item) => item.eventType === "payment_verified")!;
    const delivered = await app.request(`http://localhost/api/v1/admin/rms-notifications/${verifiedEvent.id}/process`, {
      method: "POST", headers: headers(session("owner"), { "Idempotency-Key": "owner-notification-success-01", "Content-Type": "application/json" }),
      body: JSON.stringify({ expectedRevision: 1, syntheticOutcome: "delivered" }),
    }, env);
    expect(delivered.status).toBe(200);
    expect(await delivered.json()).toMatchObject({ state: "delivered", attempts: 1, created: true, synthetic: true });
    expect(await db.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='rms.notification.synthetic_attempt'").first())
      .toEqual({ count: 5 });
  });

  it("does not permit unbounded retry outcomes", () => {
    expect(resolveSyntheticState("transient_failure", 3)).toEqual({ state: "retry", errorCode: "synthetic_transient_failure" });
    expect(resolveSyntheticState("transient_failure", 4)).toEqual({ state: "failed", errorCode: "synthetic_retry_exhausted" });
    expect(resolveSyntheticState("permanent_failure", 1)).toEqual({ state: "failed", errorCode: "synthetic_permanent_failure" });
    expect(resolveSyntheticState("delivered", 1)).toEqual({ state: "delivered", errorCode: null });
  });

  it("keeps verified payment truth unchanged when its notification permanently fails", async () => {
    const { app, env, sqlite, tokenEntries } = database();
    const manager = tokenEntries.find((entry) => entry.role === "manager")!;
    const queueResponse = await app.request("http://localhost/api/v1/admin/rms-notifications", {
      headers: headers(manager),
    }, env);
    const queue = await queueResponse.json() as { items: Array<{ id: string; eventType: string }> };
    const verified = queue.items.find((item) => item.eventType === "payment_verified")!;
    const paymentBefore = sqlite.prepare("SELECT status, verified_at FROM bill_payments WHERE id='payment-verified'").get();

    const response = await app.request(`http://localhost/api/v1/admin/rms-notifications/${verified.id}/process`, {
      method: "POST",
      headers: headers(manager, { "Idempotency-Key": "payment-state-is-independent-01", "Content-Type": "application/json" }),
      body: JSON.stringify({ expectedRevision: 1, syntheticOutcome: "permanent_failure" }),
    }, env);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ state: "failed", attempts: 1, revision: 2, created: true, synthetic: true });
    expect(sqlite.prepare("SELECT status, verified_at FROM bill_payments WHERE id='payment-verified'").get()).toEqual(paymentBefore);
    expect(sqlite.prepare("SELECT state, last_error_code FROM rms_notification_outbox WHERE id=?").get(verified.id))
      .toEqual({ state: "failed", last_error_code: "synthetic_permanent_failure" });
  });
});
