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
    if (/\bRETURNING\b/i.test(this.sql)) {
      const results = this.db.prepare(this.sql).all(...this.values);
      return { success: true, results, meta: { changes: results.length, last_row_id: 0 } };
    }
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function testDatabase(options: { paymentStatus?: "pending" | "verified"; evidenceStatus?: "pending" | "accepted"; evidenceCount?: number } = {}) {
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
    CREATE TABLE reservation_requests(id TEXT PRIMARY KEY);
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0023_privacy_controls.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0040_payment_evidence.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0053_payment_evidence_legal_holds.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0059_privacy_rms_inventory.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0074_privacy_payment_evidence_requests.sql"), "utf8"));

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
  const evidenceIds = [evidenceId];
  const objectKeys = [`private/payment-evidence/v1/${evidenceId}/immutable.png`];
  for (let index = 2; index <= (options.evidenceCount ?? 1); index++) {
    const id = `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
    const billId = `bill-${index}`;
    const paymentId = `payment-${index}`;
    const objectKey = `private/payment-evidence/v1/${id}/immutable.png`;
    sqlite.prepare("INSERT INTO bills VALUES (?,1,'outstanding',10000)").run(billId);
    sqlite.prepare("INSERT INTO bill_payments VALUES (?,?,'bank_transfer','pending',NULL)").run(paymentId, billId);
    sqlite.prepare(`INSERT INTO bill_payment_evidence
      (id,bill_id,payment_id,object_key,content_type,byte_size,sha256,status,revision,idempotency_key,request_hash,
        uploaded_by,uploaded_at,reviewed_by,reviewed_at,review_reason,is_synthetic)
      VALUES (?,?,?,?,?,64,?,'accepted',3,?,?,'staff-1',?,'manager-1',?,NULL,1)`)
      .run(id, billId, paymentId, objectKey, "image/png", "a".repeat(64), `evidence-upload-key-${String(index).padStart(4, "0")}`,
        "b".repeat(64), now, now);
    sqlite.prepare("UPDATE bill_payments SET status='verified',verified_at=? WHERE id=?").run(paymentClosedAt, paymentId);
    sqlite.prepare("UPDATE bills SET status='settled' WHERE id=?").run(billId);
    evidenceIds.push(id);
    objectKeys.push(objectKey);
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
  const privateObjects = new Set(objectKeys);
  const privateMedia = {
    async head(key: string) { return privateObjects.has(key) ? { key } : null; },
    async delete(key: string) { deletedObjects.push(key); privateObjects.delete(key); },
  };
  const ledgerObjects = new Map<string, string>();
  const media = {
    async put(key: string, value: string | ArrayBuffer | ArrayBufferView) {
      ledgerObjects.set(key, typeof value === "string" ? value : new TextDecoder().decode(value instanceof ArrayBuffer ? new Uint8Array(value) : value));
    },
    async get(key: string) { const value = ledgerObjects.get(key); return value === undefined ? null : { text: async () => value }; },
    async head(key: string) { return ledgerObjects.has(key) ? { key } : null; },
    async list(options: { prefix: string; cursor?: string; limit?: number }) {
      const keys = [...ledgerObjects.keys()].filter((key) => key.startsWith(options.prefix)).sort();
      const offset = Number(options.cursor ?? "0");
      const limit = options.limit ?? 1000;
      const objects = keys.slice(offset, offset + limit).map((key) => ({ key }));
      const truncated = offset + objects.length < keys.length;
      return { objects, truncated, ...(truncated ? { cursor: String(offset + objects.length) } : {}) };
    },
  };
  return { db, sqlite, tokens, privateMedia, privateObjects, deletedObjects, media, ledgerObjects, evidenceIds };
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
  const { db, sqlite, tokens, privateMedia, deletedObjects, media, ledgerObjects } = testDatabase();
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db, PRIVATE_MEDIA: privateMedia, MEDIA: media };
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
  expect([...ledgerObjects.keys()]).toHaveLength(1);
  expect([...ledgerObjects.keys()][0]).not.toContain(evidenceId);
  expect([...ledgerObjects.values()][0]).not.toContain(evidenceId);
  expect([...ledgerObjects.values()][0]).not.toContain("object_key");
  expect((sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE entity_type='payment_evidence'").get() as { count: number }).count).toBe(4);
  expect((sqlite.prepare("SELECT details_json FROM audit_events WHERE action='billing.payment_evidence.hold_created'").get() as { details_json: string }).details_json)
    .toBe('{"reasonCode":"dispute"}');
});

it("routes synthetic payment-evidence access requests through existing holds without exposing the private object", async () => {
  const { db, sqlite, tokens, media, privateObjects } = testDatabase();
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db, MEDIA: media };
  const call = (path: string, body?: unknown, key?: string) => worker.request(`http://localhost/api/v1${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Cookie: `nonna_session=${tokens.owner}`,
      ...(key ? { "Idempotency-Key": key } : {}),
      ...(body === undefined ? {} : { Origin: "http://localhost", "Content-Type": "application/json", "X-CSRF-Token": "csrf-owner" }),
    }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, env as never);

  const held = await call(`/staff/payment-evidence/${evidenceId}/holds`, { reasonCode: "dispute" }, "privacy-evidence-hold-key1");
  expect(held.status, await held.clone().text()).toBe(201);
  const first = await call("/admin/privacy/requests", {
    idempotencyKey: "20000000-0000-4000-8000-000000000001", requestType: "access", recordType: "payment_evidence", targetId: evidenceId,
  });
  expect(first.status, await first.clone().text()).toBe(201);
  const firstRequest = await first.json() as { id: string };
  expect((await call(`/admin/privacy/requests/${firstRequest.id}/verify`, {
    expectedRevision: 1, result: "verified", method: "existing_channel",
  })).status).toBe(200);
  const blocked = await call(`/admin/privacy/requests/${firstRequest.id}/resolve`, { expectedRevision: 2, decision: "approve" });
  expect(blocked.status).toBe(409);
  expect(sqlite.prepare("SELECT status FROM privacy_requests WHERE id=?").get(firstRequest.id)).toMatchObject({ status: "denied" });

  const activeHold = sqlite.prepare("SELECT id FROM payment_evidence_legal_holds WHERE evidence_id=? AND active=1").get(evidenceId) as { id: string };
  expect((await call(`/staff/payment-evidence/${evidenceId}/holds/${activeHold.id}/release`, { expectedRevision: 1 })).status).toBe(200);
  const second = await call("/admin/privacy/requests", {
    idempotencyKey: "20000000-0000-4000-8000-000000000002", requestType: "access", recordType: "payment_evidence", targetId: evidenceId,
  });
  expect(second.status, await second.clone().text()).toBe(201);
  const secondRequest = await second.json() as { id: string };
  expect((await call(`/admin/privacy/requests/${secondRequest.id}/verify`, {
    expectedRevision: 1, result: "verified", method: "existing_channel",
  })).status).toBe(200);
  expect((await call(`/admin/privacy/requests/${secondRequest.id}/resolve`, { expectedRevision: 2, decision: "approve" })).status).toBe(200);
  const completed = await call(`/admin/privacy/requests/${secondRequest.id}/execute`, { expectedRevision: 3 });
  expect(completed.status, await completed.clone().text()).toBe(200);
  const output = await completed.text();
  expect(JSON.parse(output)).toMatchObject({
    id: secondRequest.id, status: "completed", record: {
      id: evidenceId, billId: "bill-1", paymentId: "payment-1", status: "accepted", dispositionStatus: "retained",
    },
  });
  expect(output).not.toContain("objectKey");
  expect(output).not.toContain("sha256");
  expect(output).not.toContain("private/payment-evidence");
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM privacy_tombstones").get()).toMatchObject({ count: 0 });
  expect(privateObjects.has(`private/payment-evidence/v1/${evidenceId}/immutable.png`)).toBe(true);

  const forbidden = await call("/admin/privacy/requests", {
    idempotencyKey: "20000000-0000-4000-8000-000000000003", requestType: "delete", recordType: "payment_evidence", targetId: evidenceId,
  });
  expect(forbidden.status).toBe(422);
  expect(sqlite.prepare("SELECT disposition_status FROM bill_payment_evidence WHERE id=?").get(evidenceId)).toMatchObject({ disposition_status: "retained" });
  expect(() => sqlite.prepare(`INSERT INTO privacy_requests
    (id,idempotency_key,request_type,record_type,target_id,target_hash,target_revision,is_synthetic,created_at,updated_at)
    VALUES ('bad-evidence-delete','30000000-0000-4000-8000-000000000001','delete','payment_evidence',?,? ,3,1,?,?)`)
    .run(evidenceId, "c".repeat(64), new Date().toISOString(), new Date().toISOString())).toThrow(/CHECK constraint/);
});

it("reapplies a previously owner-authorized evidence disposition after a restored database and object backup", async () => {
  const { db, sqlite, tokens, media, privateMedia, privateObjects, deletedObjects, ledgerObjects } = testDatabase();
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db, MEDIA: media, PRIVATE_MEDIA: privateMedia };
  const call = (path: string, body?: unknown, key?: string) => worker.request(`http://localhost/api/v1${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Cookie: `nonna_session=${tokens.owner}`,
      ...(key ? { "Idempotency-Key": key } : {}),
      ...(body === undefined ? {} : { Origin: "http://localhost", "Content-Type": "application/json", "X-CSRF-Token": "csrf-owner" }),
    }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, env as never);

  const disposed = await call(`/staff/payment-evidence/${evidenceId}/dispose`, { expectedRevision: 3, reason: "retention_period_complete" });
  expect(disposed.status, await disposed.clone().text()).toBe(200);
  expect(privateObjects.has(`private/payment-evidence/v1/${evidenceId}/immutable.png`)).toBe(false);

  // Simulate restoring an earlier D1/R2 backup; live migrations and production data are untouched.
  sqlite.exec("DROP TRIGGER bill_payment_evidence_update_guard");
  sqlite.prepare(`UPDATE bill_payment_evidence SET disposition_status='retained', disposition_requested_by=NULL,
    disposition_requested_at=NULL, disposed_by=NULL, disposed_at=NULL, revision=1 WHERE id=?`).run(evidenceId);
  privateObjects.add(`private/payment-evidence/v1/${evidenceId}/immutable.png`);

  const hold = await call(`/staff/payment-evidence/${evidenceId}/holds`, { reasonCode: "legal_review" }, "privacy-restore-hold-key1");
  expect(hold.status, await hold.clone().text()).toBe(201);
  const heldReconcile = await call("/admin/privacy/reconcile-restored", {});
  expect(heldReconcile.status, await heldReconcile.clone().text()).toBe(200);
  expect(await heldReconcile.json()).toMatchObject({ complete: false, remaining: 1, paymentEvidence: { applied: 0, remaining: 1, complete: false } });
  expect(privateObjects.has(`private/payment-evidence/v1/${evidenceId}/immutable.png`)).toBe(true);
  const activeHold = sqlite.prepare("SELECT id FROM payment_evidence_legal_holds WHERE evidence_id=? AND active=1").get(evidenceId) as { id: string };
  expect((await call(`/staff/payment-evidence/${evidenceId}/holds/${activeHold.id}/release`, { expectedRevision: 1 })).status).toBe(200);

  const reconciled = await call("/admin/privacy/reconcile-restored", {});
  expect(reconciled.status, await reconciled.clone().text()).toBe(200);
  expect(await reconciled.json()).toMatchObject({
    complete: true,
    paymentEvidence: { applied: 1, remaining: 0, complete: true, scannedRecords: 1 },
  });
  expect(deletedObjects).toEqual([
    `private/payment-evidence/v1/${evidenceId}/immutable.png`,
    `private/payment-evidence/v1/${evidenceId}/immutable.png`,
  ]);
  expect(privateObjects.has(`private/payment-evidence/v1/${evidenceId}/immutable.png`)).toBe(false);
  expect(sqlite.prepare("SELECT disposition_status FROM bill_payment_evidence WHERE id=?").get(evidenceId)).toMatchObject({ disposition_status: "disposed" });
  expect((sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='privacy.payment_evidence.disposition-reconciled'").get() as { count: number }).count).toBe(1);
  expect([...ledgerObjects.keys()].every((key) => !key.includes(evidenceId))).toBe(true);
  expect([...ledgerObjects.values()].every((value) => !value.includes(evidenceId) && !value.includes("object_key"))).toBe(true);
});

it("advances owner restore reconciliation across a ledger larger than one bounded page", async () => {
  const { db, sqlite, tokens, media, privateMedia, privateObjects, deletedObjects, ledgerObjects, evidenceIds } = testDatabase({ evidenceCount: 101 });
  const authorizedAt = new Date(Date.now() - 360 * 24 * 60 * 60 * 1000).toISOString();
  for (const id of evidenceIds) {
    const targetHash = createHash("sha256").update(`payment_evidence:${id}`).digest("hex");
    ledgerObjects.set(`private/privacy-dispositions/v1/payment-evidence/${targetHash}.json`, JSON.stringify({
      version: 1, recordType: "payment_evidence", targetHash, authorizedAt, isSynthetic: true,
    }));
  }
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db, MEDIA: media, PRIVATE_MEDIA: privateMedia };
  const call = (body: unknown) => worker.request("http://localhost/api/v1/admin/privacy/reconcile-restored", {
    method: "POST",
    headers: { Cookie: `nonna_session=${tokens.owner}`, Origin: "http://localhost", "Content-Type": "application/json", "X-CSRF-Token": "csrf-owner" },
    body: JSON.stringify(body),
  }, env as never);

  const first = await call({});
  expect(first.status, await first.clone().text()).toBe(200);
  const firstResult = await first.json() as { complete: boolean; paymentEvidence: { applied: number; remaining: number; complete: boolean; nextCursor: string | null } };
  expect(firstResult).toMatchObject({ complete: false, paymentEvidence: { applied: 100, remaining: 0, complete: false } });
  expect(firstResult.paymentEvidence.nextCursor).toBeTruthy();
  expect((sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_evidence WHERE disposition_status='disposed'").get() as { count: number }).count).toBe(100);

  const second = await call({ paymentEvidenceCursor: firstResult.paymentEvidence.nextCursor });
  expect(second.status, await second.clone().text()).toBe(200);
  expect(await second.json()).toMatchObject({
    complete: true, paymentEvidence: { applied: 1, remaining: 0, complete: true, nextCursor: null },
  });
  expect((sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_evidence WHERE disposition_status='disposed'").get() as { count: number }).count).toBe(101);
  expect(deletedObjects).toHaveLength(101);
  expect(privateObjects.size).toBe(0);
});

it("audits restored objects when the owner disposition already exists in the restored database", async () => {
  const { db, sqlite, tokens, media, privateMedia, privateObjects, deletedObjects, ledgerObjects } = testDatabase();
  sqlite.exec("DROP TRIGGER bill_payment_evidence_update_guard");
  const authorizedAt = new Date(Date.now() - 360 * 24 * 60 * 60 * 1000).toISOString();
  sqlite.prepare(`UPDATE bill_payment_evidence SET disposition_status='disposed', disposition_requested_by='owner-1',
    disposition_requested_at=?, disposed_by='owner-1', disposed_at=?, revision=5 WHERE id=?`)
    .run(authorizedAt, authorizedAt, evidenceId);
  sqlite.prepare(`INSERT INTO audit_events
    (id,actor_id,action,entity_type,entity_id,request_id,occurred_at,details_json)
    VALUES ('original-disposition','owner-1','billing.payment_evidence.disposed','payment_evidence',?,'original',?,'{}')`)
    .run(evidenceId, authorizedAt);
  const targetHash = createHash("sha256").update(`payment_evidence:${evidenceId}`).digest("hex");
  ledgerObjects.set(`private/privacy-dispositions/v1/payment-evidence/${targetHash}.json`, JSON.stringify({
    version: 1, recordType: "payment_evidence", targetHash, authorizedAt, isSynthetic: true,
  }));
  const objectKey = `private/payment-evidence/v1/${evidenceId}/immutable.png`;
  privateObjects.add(objectKey);
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db, MEDIA: media, PRIVATE_MEDIA: privateMedia };
  const call = () => worker.request("http://localhost/api/v1/admin/privacy/reconcile-restored", {
    method: "POST",
    headers: { Cookie: `nonna_session=${tokens.owner}`, Origin: "http://localhost", "Content-Type": "application/json", "X-CSRF-Token": "csrf-owner" },
    body: JSON.stringify({}),
  }, env as never);

  const reconciled = await call();
  expect(reconciled.status, await reconciled.clone().text()).toBe(200);
  expect(await reconciled.json()).toMatchObject({ complete: true, paymentEvidence: { applied: 1, remaining: 0, complete: true } });
  expect(privateObjects.has(objectKey)).toBe(false);
  expect(deletedObjects).toEqual([objectKey]);
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='privacy.payment_evidence.restore-reconciled'").get())
    .toMatchObject({ count: 1 });
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='billing.payment_evidence.disposed'").get())
    .toMatchObject({ count: 1 });
  const restoreAudit = sqlite.prepare(`SELECT entity_id AS entityId, details_json AS details
    FROM audit_events WHERE action='privacy.payment_evidence.restore-reconciled'`).get() as { entityId: string; details: string };
  expect(restoreAudit.entityId).toBe(targetHash);
  expect(JSON.parse(restoreAudit.details)).toEqual({ authorizedAt, restoredObjectPresent: 1 });
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_evidence WHERE id=? AND disposition_status='disposed'").get(evidenceId))
    .toMatchObject({ count: 1 });

  const replay = await call();
  expect(replay.status, await replay.clone().text()).toBe(200);
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='privacy.payment_evidence.restore-reconciled'").get())
    .toMatchObject({ count: 1 });
  expect(deletedObjects).toEqual([objectKey]);
});
