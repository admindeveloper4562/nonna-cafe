import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import worker from "../../src/worker";

const databases: DatabaseSync[] = [];
const managerToken = "paper-recovery-manager-token";
const staffToken = "paper-recovery-staff-token";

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
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,status TEXT,auth_provider TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,csrf_token TEXT,issued_at TEXT,expires_at TEXT,
      last_seen_at TEXT,revoked_at TEXT,auth_method TEXT);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY,user_id TEXT,employment_status TEXT,classification TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT,user_id TEXT,activated_at TEXT,pin_hash TEXT);
    CREATE TABLE role_permissions(role TEXT,capability TEXT,PRIMARY KEY(role,capability));
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,
      request_id TEXT,occurred_at TEXT,details_json TEXT);
    CREATE TABLE service_days(id TEXT PRIMARY KEY,business_date TEXT,status TEXT,is_synthetic INTEGER,opened_at TEXT);
    CREATE TABLE bills(id TEXT PRIMARY KEY,bill_reference TEXT,is_synthetic INTEGER);
    CREATE TABLE bill_payments(id TEXT PRIMARY KEY,bill_id TEXT,method TEXT,status TEXT,
      received_amount_satang INTEGER,change_satang INTEGER,verified_at TEXT);
    CREATE TABLE bill_payment_reversals(payment_id TEXT PRIMARY KEY);
    CREATE TABLE service_day_attributions(id TEXT PRIMARY KEY,service_day_id TEXT,event_type TEXT,entity_id TEXT,occurred_at TEXT,is_synthetic INTEGER);
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0054_service_day_recovery_provenance.sql"), "utf8"));

  const now = new Date();
  const openedAt = new Date(now.getTime() - 60 * 60_000).toISOString();
  const originalAt = new Date(now.getTime() - 10 * 60_000).toISOString();
  const verifiedAt = new Date(now.getTime() - 5 * 60_000).toISOString();
  sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,?,?)").run("manager-1", "manager@example.test", "Manager", "manager", "active", "development");
  sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,?,?)").run("staff-1", "staff@example.test", "Staff", "staff", "active", "development");
  sqlite.prepare("INSERT INTO role_permissions VALUES ('manager','service-days:manage')").run();
  for (const [userId, token, csrf] of [["manager-1", managerToken, "csrf-manager"], ["staff-1", staffToken, "csrf-staff"]]) {
    sqlite.prepare(`INSERT INTO sessions(id,user_id,token_hash,csrf_token,issued_at,expires_at,last_seen_at,revoked_at,auth_method)
      VALUES(?,?,?,?,?,?,?,NULL,'development')`).run(`session-${userId}`, userId,
      createHash("sha256").update(token).digest("hex"), csrf, openedAt,
      new Date(now.getTime() + 60 * 60_000).toISOString(), now.toISOString());
  }
  sqlite.prepare("INSERT INTO service_days VALUES ('day-1','2026-11-30','open',1,?)").run(openedAt);
  sqlite.prepare("INSERT INTO bills VALUES ('bill-1','BILL-20261130-0001',1),('bill-2','BILL-20261130-0002',1)").run();
  sqlite.prepare("INSERT INTO bill_payments VALUES ('payment-1','bill-1','bank_transfer','verified',12500,0,?),('payment-2','bill-2','cash','verified',8000,0,?),('payment-pending','bill-2','cash','pending',NULL,0,NULL)")
    .run(verifiedAt, verifiedAt);
  sqlite.prepare(`INSERT INTO service_day_attributions VALUES
    ('attr-1','day-1','payment.verified','payment-1',?,1),
    ('attr-2','day-1','payment.verified','payment-2',?,1)`)
    .run(verifiedAt, verifiedAt);

  const db = {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      sqlite.exec("BEGIN IMMEDIATE");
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
  return { db, sqlite, originalAt };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("paper recovery provenance API", () => {
  it("persists one manager-audited paper reference without changing verified settlement totals", async () => {
    const { db, sqlite, originalAt } = database();
    const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db };
    const post = (token: string, csrf: string, key: string, paymentId: string, paperReference: string, occurredAt = originalAt) => worker.request(
      "http://localhost/api/v1/staff/service-days/day-1/recoveries",
      { method: "POST", headers: {
        Origin: "http://localhost", Cookie: `nonna_session=${token}`, "X-CSRF-Token": csrf,
        "Content-Type": "application/json", "Idempotency-Key": key,
      }, body: JSON.stringify({ paymentId, paperReference, originalOccurredAt: occurredAt }) }, env as never,
    );

    const first = await post(managerToken, "csrf-manager", "paper-recovery-request-0001", "payment-1", "PAPER/2026-001");
    expect(first.status).toBe(201);
    expect(await first.json()).toMatchObject({
      record: { serviceDayId: "day-1", paymentId: "payment-1", paperReference: "PAPER/2026-001", originalOccurredAt: originalAt, actorId: "manager-1" },
      created: true,
    });
    expect(sqlite.prepare("SELECT received_amount_satang AS received, change_satang AS change FROM bill_payments WHERE id='payment-1'").get())
      .toEqual({ received: 12500, change: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM service_day_recoveries").get()).toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT action,actor_id FROM audit_events").get()).toEqual({ action: "service_day.paper_recovery_recorded", actor_id: "manager-1" });

    const replay = await post(managerToken, "csrf-manager", "paper-recovery-request-0001", "payment-1", "PAPER/2026-001");
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ record: { paymentId: "payment-1" }, created: false });
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events").get() as { count: number }).count).toBe(1);

    expect((await post(managerToken, "csrf-manager", "paper-recovery-request-0002", "payment-1", "PAPER/2026-002")).status).toBe(409);
    expect((await post(managerToken, "csrf-manager", "paper-recovery-request-0003", "payment-2", "PAPER/2026-001")).status).toBe(409);
    expect((await post(managerToken, "csrf-manager", "paper-recovery-request-0004", "payment-pending", "PAPER/2026-003")).status).toBe(409);
    expect((await post(staffToken, "csrf-staff", "paper-recovery-request-0005", "payment-2", "PAPER/2026-004")).status).toBe(403);
    expect((await post(managerToken, "csrf-manager", "paper-recovery-request-0006", "payment-2", "PAPER/2026-005",
      new Date(Date.now() + 60_000).toISOString())).status).toBe(422);
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM service_day_recoveries").get() as { count: number }).count).toBe(1);
  });

  it("enforces open-day, verified-payment and immutable provenance invariants in SQLite", () => {
    const { sqlite, originalAt } = database();
    const insert = sqlite.prepare(`INSERT INTO service_day_recoveries
      (id,service_day_id,payment_id,paper_reference,original_occurred_at,actor_id,request_id,idempotency_key,request_hash,created_at)
      VALUES ('raw-recovery','day-1',?,'PAPER/RAW',?,'manager-1','req-1','raw-recovery-key-0001',lower(hex(zeroblob(32))),?)`);
    expect(() => insert.run("payment-pending", originalAt, originalAt)).toThrow(/service_day_recovery_payment_or_time_conflict/);
    sqlite.prepare("INSERT INTO service_day_recoveries VALUES ('recovery-1','day-1','payment-1','PAPER/RAW',?,'manager-1','req-1','raw-recovery-key-0002',lower(hex(zeroblob(32))),?)")
      .run(originalAt, originalAt);
    expect(() => sqlite.prepare("UPDATE service_day_recoveries SET paper_reference='PAPER/EDITED' WHERE id='recovery-1'").run())
      .toThrow(/immutable_service_day_recovery/);
    expect(() => sqlite.prepare("DELETE FROM service_day_recoveries WHERE id='recovery-1'").run())
      .toThrow(/immutable_service_day_recovery/);
    sqlite.prepare("UPDATE service_days SET status='closed' WHERE id='day-1'").run();
    expect(() => insert.run("payment-2", originalAt, originalAt)).toThrow(/service_day_recovery_payment_or_time_conflict/);
  });
});
