import { createHash } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import worker from "../../src/worker";

const databases: DatabaseSync[] = [];
const managerToken = "kitchen-issue-manager-token";
const cookToken = "kitchen-issue-cook-token";
const submittedItemId = "4e7f9b89-9c48-4451-9075-402c4f04de31";
const billedItemId = "ad5d15b6-53de-49c3-b8f5-16a0a82a5581";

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
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,status TEXT,auth_provider TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,csrf_token TEXT,issued_at TEXT,expires_at TEXT,
      last_seen_at TEXT,revoked_at TEXT,auth_method TEXT);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY,user_id TEXT,employment_status TEXT,classification TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT,user_id TEXT,activated_at TEXT,pin_hash TEXT);
    CREATE TABLE role_permissions(role TEXT,capability TEXT,PRIMARY KEY(role,capability));
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,
      request_id TEXT,occurred_at TEXT,details_json TEXT);
    CREATE TABLE orders(id TEXT PRIMARY KEY,session_id TEXT,status TEXT,revision INTEGER,is_synthetic INTEGER NOT NULL);
    CREATE TABLE bills(id TEXT PRIMARY KEY,session_id TEXT,is_synthetic INTEGER);
    CREATE TABLE order_items(id TEXT PRIMARY KEY,order_id TEXT,item_name_snapshot TEXT,status TEXT,revision INTEGER,
      preparation_station TEXT,is_synthetic INTEGER);
    CREATE TABLE order_item_events(id TEXT PRIMARY KEY,order_item_id TEXT,revision INTEGER,from_status TEXT,to_status TEXT,
      actor_id TEXT,reason TEXT,request_id TEXT,occurred_at TEXT,UNIQUE(order_item_id,revision));
  `);
  const now = new Date();
  const issuedAt = new Date(now.getTime() - 60_000).toISOString();
  const expiresAt = new Date(now.getTime() + 60 * 60_000).toISOString();
  sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,?,?)")
    .run("manager-1", "manager@example.test", "Synthetic Manager", "manager", "active", "development");
  sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,?,?)")
    .run("cook-1", "cook@example.test", "Synthetic Cook", "staff", "active", "development");
  sqlite.prepare(`INSERT INTO role_permissions VALUES
    ('manager','settings:write'),('manager','kitchen:read'),('manager','kitchen:write'),
    ('staff','kitchen:read'),('staff','kitchen:write')`).run();
  sqlite.prepare("INSERT INTO employee_records VALUES ('employee-cook','cook-1','active','C')").run();
  for (const [id, userId, token, csrf] of [
    ["session-manager", "manager-1", managerToken, "csrf-manager"],
    ["session-cook", "cook-1", cookToken, "csrf-cook"],
  ]) {
    sqlite.prepare(`INSERT INTO sessions(id,user_id,token_hash,csrf_token,issued_at,expires_at,last_seen_at,revoked_at,auth_method)
      VALUES(?,?,?,?,?,?,?,NULL,'development')`).run(id, userId, createHash("sha256").update(token).digest("hex"), csrf,
      issuedAt, expiresAt, now.toISOString());
  }
  sqlite.prepare("INSERT INTO order_items VALUES ('item-1','order-1','Synthetic soup','preparing',2,'food',1)").run();
  sqlite.prepare("INSERT INTO order_items VALUES (?,?,?,'submitted',1,'food',1)").run(submittedItemId, "order-2", "Synthetic tea");
  sqlite.prepare(`INSERT INTO orders (id,session_id,status,revision,is_synthetic)
    VALUES ('order-1','session-1','preparing',1,1),('order-2','session-2','submitted',1,1)`).run();
  const db = {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    batch: async (statements: SqliteStatement[]) => {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  return { db, sqlite };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("kitchen issue report and manager acknowledgement", () => {
  it("persists bounded cook reports and gives managers an idempotent, customer-free inbox", async () => {
    const { db, sqlite } = database();
    const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db };
    const report = (token: string, csrf: string, key: string, itemId = "item-1", expectedRevision = 2, issueCode = "delay") => worker.request(
      `http://localhost/api/v1/staff/kitchen/items/${itemId}/issues`,
      { method: "POST", headers: {
        Origin: "http://localhost", Cookie: `nonna_session=${token}`, "X-CSRF-Token": csrf,
        "Content-Type": "application/json", "Idempotency-Key": key,
      }, body: JSON.stringify({ expectedRevision, issueCode }) }, env as never,
    );

    const first = await report(cookToken, "csrf-cook", "kitchen-issue-report-0001");
    expect(first.status).toBe(201);
    const firstBody = await first.json() as { issue: { id: string; itemId: string; issueCode: string; itemStatus: string }; created: boolean };
    expect(firstBody).toMatchObject({ issue: { itemId: "item-1", issueCode: "delay", itemStatus: "preparing" }, created: true });
    expect(Object.keys(firstBody.issue).sort()).toEqual(["id", "itemId", "itemName", "itemStatus", "issueCode", "orderId", "reportedAt"].sort());

    const replay = await report(cookToken, "csrf-cook", "kitchen-issue-report-0001");
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ issue: { id: firstBody.issue.id }, created: false });
    expect((await report(cookToken, "csrf-cook", "kitchen-issue-report-0001", "item-1", 2, "equipment")).status).toBe(409);
    expect((await report(cookToken, "csrf-cook", "kitchen-issue-report-0002")).status).toBe(409);
    expect((await report(cookToken, "csrf-cook", "kitchen-issue-report-0003", submittedItemId, 1)).status).toBe(409);
    expect((await report("invalid-token", "csrf-cook", "kitchen-issue-report-0004")).status).toBe(401);
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='kitchen.issue.reported'").get() as { count: number }).count).toBe(1);

    const managerCookie = `nonna_session=${managerToken}`;
    const inbox = await worker.request("http://localhost/api/v1/admin/kitchen/issues", { headers: { Cookie: managerCookie } }, env as never);
    expect(inbox.status).toBe(200);
    expect(await inbox.json()).toMatchObject({ issues: [{ id: firstBody.issue.id, itemId: "item-1", issueCode: "delay" }], synthetic: true });
    const unauthorizedInbox = await worker.request("http://localhost/api/v1/admin/kitchen/issues", { headers: { Cookie: `nonna_session=${cookToken}` } }, env as never);
    expect(unauthorizedInbox.status).toBe(403);

    const acknowledge = (token: string, csrf: string, key: string) => worker.request(
      `http://localhost/api/v1/admin/kitchen/issues/${encodeURIComponent(firstBody.issue.id)}/acknowledge`,
      { method: "POST", headers: {
        Origin: "http://localhost", Cookie: `nonna_session=${token}`, "X-CSRF-Token": csrf,
        "Content-Type": "application/json", "Idempotency-Key": key,
      }, body: "{}" }, env as never,
    );
    expect((await acknowledge(cookToken, "csrf-cook", "kitchen-issue-ack-0001")).status).toBe(403);
    const ack = await acknowledge(managerToken, "csrf-manager", "kitchen-issue-ack-0001");
    expect(ack.status).toBe(201);
    expect(await ack.json()).toMatchObject({ issueId: firstBody.issue.id, created: true });
    expect((await acknowledge(managerToken, "csrf-manager", "kitchen-issue-ack-0001")).status).toBe(200);
    expect((await acknowledge(managerToken, "csrf-manager", "kitchen-issue-ack-0002")).status).toBe(409);
    const emptyInbox = await worker.request("http://localhost/api/v1/admin/kitchen/issues", { headers: { Cookie: managerCookie } }, env as never);
    expect(await emptyInbox.json()).toMatchObject({ issues: [], synthetic: true });
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events").get() as { count: number }).count).toBe(2);
  });

  it("persists a reasoned rejection once and protects items on a requested bill", async () => {
    const { db, sqlite } = database();
    const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db };
    const transition = (itemId: string, expectedRevision: number, body: Record<string, unknown>) => worker.request(
      `http://localhost/api/v1/staff/kitchen/items/${itemId}/transition`,
      { method: "POST", headers: {
        Origin: "http://localhost", Cookie: `nonna_session=${cookToken}`, "X-CSRF-Token": "csrf-cook",
        "Content-Type": "application/json",
      }, body: JSON.stringify({ expectedRevision, ...body }) }, env as never,
    );

    expect((await transition(submittedItemId, 1, { action: "reject" })).status).toBe(422);
    const rejected = await transition(submittedItemId, 1, { action: "reject", reason: "Synthetic ingredient unavailable" });
    const rejectedBody = await rejected.json();
    expect(rejected.status, JSON.stringify(rejectedBody)).toBe(200);
    expect(rejectedBody).toMatchObject({ id: submittedItemId, status: "rejected", revision: 2 });
    expect((sqlite.prepare("SELECT status FROM order_items WHERE id = ?").get(submittedItemId) as { status: string }).status).toBe("rejected");
    expect(sqlite.prepare("SELECT from_status,to_status,actor_id,reason FROM order_item_events WHERE order_item_id=?").get(submittedItemId))
      .toMatchObject({ from_status: "submitted", to_status: "rejected", actor_id: "cook-1", reason: "Synthetic ingredient unavailable" });
    expect((await transition(submittedItemId, 1, { action: "reject", reason: "retry" })).status).toBe(409);
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM order_item_events WHERE order_item_id=?").get(submittedItemId) as { count: number }).count).toBe(1);

    sqlite.prepare("INSERT INTO order_items VALUES (?,?,?,'submitted',1,'food',1)").run(billedItemId, "order-3", "Synthetic rice");
    sqlite.prepare("INSERT INTO orders (id,session_id,status,revision,is_synthetic) VALUES ('order-3','session-3','submitted',1,1)").run();
    sqlite.prepare("INSERT INTO bills VALUES ('bill-3','session-3',1)").run();
    expect((await transition(billedItemId, 1, { action: "reject", reason: "Synthetic issue" })).status).toBe(409);
    expect((sqlite.prepare("SELECT status FROM order_items WHERE id=?").get(billedItemId) as { status: string }).status).toBe("submitted");
  });
});
