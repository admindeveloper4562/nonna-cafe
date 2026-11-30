import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import worker from "../../src/worker";

const databases: DatabaseSync[] = [];
const evidenceId = "10000000-0000-4000-8000-000000000001";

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

function testDatabase(options: { paymentStatus?: "pending" | "verified"; evidenceStatus?: "pending" | "accepted" } = {}) {
  const paymentStatus = options.paymentStatus ?? "verified";
  const evidenceStatus = options.evidenceStatus ?? "accepted";
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys=ON;");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,status TEXT,auth_provider TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,csrf_token TEXT,issued_at TEXT,expires_at TEXT,
      last_seen_at TEXT,revoked_at TEXT,auth_method TEXT);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY,user_id TEXT,employment_status TEXT,classification TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT,user_id TEXT,activated_at TEXT,pin_hash TEXT);
    CREATE TABLE role_permissions(role TEXT,capability TEXT,PRIMARY KEY(role,capability));
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,
      request_id TEXT,occurred_at TEXT,details_json TEXT);
    CREATE TABLE bills(id TEXT PRIMARY KEY,is_synthetic INTEGER NOT NULL,status TEXT NOT NULL,total_satang INTEGER NOT NULL);
    CREATE TABLE bill_payments(id TEXT PRIMARY KEY,bill_id TEXT,method TEXT,status TEXT,verified_at TEXT);
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0040_payment_evidence.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0053_payment_evidence_legal_holds.sql"), "utf8"));

  const now = new Date().toISOString();
  const paymentClosedAt = new Date(Date.now() - 361 * 24 * 60 * 60 * 1000).toISOString();
  const tokens = { owner: "owner-session-token", manager: "manager-session-token" };
  for (const [id, role, token, csrf] of [
    ["owner-1", "owner", tokens.owner, "csrf-owner"],
    ["manager-1", "manager", tokens.manager, "csrf-manager"],
  ]) {
    sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,?,'development')").run(id, `${role}@example.test`, role, role, "active");
    sqlite.prepare(`INSERT INTO sessions VALUES (?,?,?, ?,?,?,?,NULL,'development')`).run(
      `session-${id}`, id, createHash("sha256").update(token).digest("hex"), csrf, now,
      new Date(Date.now() + 60 * 60 * 1000).toISOString(), now,
    );
  }
  sqlite.prepare("INSERT INTO users VALUES ('staff-1','staff@example.test','Staff','staff','active','development')").run();
  sqlite.prepare("INSERT INTO bills VALUES ('bill-1',1,'outstanding',10000)").run();
  sqlite.prepare("INSERT INTO bill_payments VALUES ('payment-1','bill-1','bank_transfer','pending',NULL)").run();
  const evidenceReview = evidenceStatus === "accepted"
    ? "'manager-1',?,NULL"
    : "NULL,NULL,NULL";
  const evidenceRevision = evidenceStatus === "accepted" ? 3 : 2;
  sqlite.prepare(`INSERT INTO bill_payment_evidence
    (id,bill_id,payment_id,object_key,content_type,byte_size,sha256,status,revision,idempotency_key,request_hash,
      uploaded_by,uploaded_at,reviewed_by,reviewed_at,review_reason,is_synthetic)
    VALUES ('${evidenceId}','bill-1','payment-1','private/payment-evidence/v1/${evidenceId}/immutable.png','image/png',64,
      '${"a".repeat(64)}',?,?,'evidence-upload-key-0001','${"b".repeat(64)}','staff-1',?,${evidenceReview},1)`)
    .run(evidenceStatus, evidenceRevision, now, ...(evidenceStatus === "accepted" ? [now] : []));
  if (paymentStatus === "verified") {
    sqlite.prepare("UPDATE bill_payments SET status='verified',verified_at=? WHERE id='payment-1'").run(paymentClosedAt);
    sqlite.prepare("UPDATE bills SET status='settled' WHERE id='bill-1'").run();
  }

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
  const deletedObjects: string[] = [];
  const privateMedia = { delete: async (key: string) => { deletedObjects.push(key); } };
  return { db, sqlite, tokens, privateMedia, deletedObjects };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

it("does not settle a transfer or bill when evidence is uploaded and accepted without payment verification", async () => {
  const { db, sqlite, tokens } = testDatabase({ paymentStatus: "pending", evidenceStatus: "pending" });
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db };
  const response = await worker.request(`http://localhost/api/v1/staff/payment-evidence/${evidenceId}/review`, {
    method: "POST",
    headers: {
      Cookie: `nonna_session=${tokens.manager}`,
      Origin: "http://localhost",
      "Content-Type": "application/json",
      "X-CSRF-Token": "csrf-manager",
    },
    body: JSON.stringify({ expectedRevision: 2, decision: "accepted" }),
  }, env as never);

  expect(response.status, await response.clone().text()).toBe(200);
  expect(await response.json()).toMatchObject({ status: "accepted", revision: 3 });
  expect(sqlite.prepare("SELECT status FROM bill_payment_evidence WHERE id=?").get(evidenceId)).toMatchObject({ status: "accepted" });
  expect(sqlite.prepare("SELECT status FROM bill_payments WHERE id='payment-1'").get()).toMatchObject({ status: "pending" });
  expect(sqlite.prepare("SELECT status FROM bills WHERE id='bill-1'").get()).toMatchObject({ status: "outstanding" });
});

it("keeps payment evidence on legal hold until owner release, then allows idempotent eligible disposition", async () => {
  const { db, sqlite, tokens, privateMedia, deletedObjects } = testDatabase();
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db, PRIVATE_MEDIA: privateMedia };
  const call = (token: string | null, csrf: string | null, path: string, method: "GET" | "POST" = "GET", body?: unknown, key?: string) => worker.request(
    `http://localhost/api/v1${path}`,
    { method, headers: {
      ...(token ? { Cookie: `nonna_session=${token}` } : {}),
      ...(body ? { Origin: "http://localhost", "Content-Type": "application/json", ...(csrf ? { "X-CSRF-Token": csrf } : {}) } : {}),
      ...(key ? { "Idempotency-Key": key } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {}) }, env as never,
  );

  const anonymous = await call(null, null, `/staff/payment-evidence/${evidenceId}/holds`, "POST", { reasonCode: "dispute" }, "evidence-hold-key-0001");
  expect(anonymous.status).toBe(401);
  const manager = await call(tokens.manager, "csrf-manager", `/staff/payment-evidence/${evidenceId}/holds`, "POST", { reasonCode: "dispute" }, "evidence-hold-key-0001");
  expect(manager.status).toBe(403);
  const managerDispose = await call(tokens.manager, "csrf-manager", `/staff/payment-evidence/${evidenceId}/dispose`, "POST", { expectedRevision: 3, reason: "retention_period_complete" });
  expect(managerDispose.status).toBe(403);

  const created = await call(tokens.owner, "csrf-owner", `/staff/payment-evidence/${evidenceId}/holds`, "POST", { reasonCode: "dispute" }, "evidence-hold-key-0001");
  expect(created.status, await created.clone().text()).toBe(201);
  const hold = await created.json() as { id: string; evidenceId: string; revision: number; active: boolean; created: boolean };
  expect(hold).toMatchObject({ evidenceId, revision: 1, active: true, created: true });
  const replay = await call(tokens.owner, "csrf-owner", `/staff/payment-evidence/${evidenceId}/holds`, "POST", { reasonCode: "dispute" }, "evidence-hold-key-0001");
  expect(replay.status).toBe(200);
  expect(await replay.json()).toMatchObject({ id: hold.id, created: false, active: true, revision: 1 });
  expect((sqlite.prepare("SELECT COUNT(*) AS count FROM payment_evidence_legal_holds").get() as { count: number }).count).toBe(1);

  const metadata = await call(tokens.owner, null, "/staff/billing/bill-1/evidence");
  expect(metadata.status).toBe(200);
  expect(await metadata.json()).toMatchObject({ evidence: [{ activeLegalHold: { id: hold.id, revision: 1 }, retentionEligible: false }] });
  const blocked = await call(tokens.owner, "csrf-owner", `/staff/payment-evidence/${evidenceId}/dispose`, "POST", { expectedRevision: 3, reason: "retention_period_complete" });
  expect(blocked.status).toBe(409);
  expect(deletedObjects).toEqual([]);
  expect(() => sqlite.prepare(`UPDATE bill_payment_evidence SET disposition_status='disposing',
    disposition_requested_by='owner-1', disposition_requested_at=?, revision=revision+1 WHERE id=?`).run(new Date().toISOString(), evidenceId))
    .toThrow(/payment_evidence_active_legal_hold/);

  const released = await call(tokens.owner, "csrf-owner", `/staff/payment-evidence/${evidenceId}/holds/${hold.id}/release`, "POST", { expectedRevision: 1 });
  expect(released.status).toBe(200);
  expect(await released.json()).toMatchObject({ id: hold.id, active: false, revision: 2, created: false });
  const releaseReplay = await call(tokens.owner, "csrf-owner", `/staff/payment-evidence/${evidenceId}/holds/${hold.id}/release`, "POST", { expectedRevision: 1 });
  expect(releaseReplay.status).toBe(200);
  const afterRelease = await call(tokens.owner, null, "/staff/billing/bill-1/evidence");
  expect(await afterRelease.json()).toMatchObject({ evidence: [{ activeLegalHold: null, retentionEligible: true }] });

  const disposed = await call(tokens.owner, "csrf-owner", `/staff/payment-evidence/${evidenceId}/dispose`, "POST", { expectedRevision: 3, reason: "retention_period_complete" });
  expect(disposed.status).toBe(200);
  expect(await disposed.json()).toMatchObject({ evidenceId, dispositionStatus: "disposed", revision: 5 });
  const disposeReplay = await call(tokens.owner, "csrf-owner", `/staff/payment-evidence/${evidenceId}/dispose`, "POST", { expectedRevision: 3, reason: "retention_period_complete" });
  expect(disposeReplay.status).toBe(200);
  expect(deletedObjects).toEqual([`private/payment-evidence/v1/${evidenceId}/immutable.png`]);
  expect((sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE entity_type='payment_evidence'").get() as { count: number }).count).toBe(4);
  expect((sqlite.prepare("SELECT details_json FROM audit_events WHERE action='billing.payment_evidence.hold_created'").get() as { details_json: string }).details_json)
    .toBe('{"reasonCode":"dispute"}');
});
