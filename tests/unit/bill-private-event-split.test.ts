import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import worker from "../../src/worker";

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

function fixture(discountSatang = 0) {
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
    CREATE TABLE bills(id TEXT PRIMARY KEY,session_id TEXT,revision INTEGER,portion_revision INTEGER,
      discount_satang INTEGER,total_satang INTEGER,status TEXT,is_synthetic INTEGER,updated_at TEXT);
    CREATE TABLE bill_reopen_requests(bill_id TEXT,status TEXT);
    CREATE TABLE bill_payments(id TEXT PRIMARY KEY,bill_id TEXT);
    CREATE TABLE orders(id TEXT PRIMARY KEY,private_event_id TEXT);
    CREATE TABLE order_items(id TEXT PRIMARY KEY,order_id TEXT,option_snapshot_json TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE bill_lines(source_order_item_id TEXT PRIMARY KEY,bill_id TEXT,quantity INTEGER,unit_price_satang INTEGER,total_satang INTEGER);
    CREATE TABLE private_events(id TEXT PRIMARY KEY,dining_session_id TEXT,status TEXT,preorder_status TEXT);
    CREATE TABLE bill_portion_sets(id TEXT PRIMARY KEY,bill_id TEXT,revision INTEGER,mode TEXT,
      base_bill_revision INTEGER,created_by TEXT,created_at TEXT);
    CREATE TABLE bill_portions(id TEXT PRIMARY KEY,portion_set_id TEXT,position INTEGER,amount_satang INTEGER,label TEXT,private_event_id TEXT);
    CREATE TABLE bill_portion_lines(id TEXT PRIMARY KEY,portion_id TEXT,source_order_item_id TEXT,quantity INTEGER,amount_satang INTEGER);
  `);
  const now = new Date().toISOString();
  const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const eventId = "00000000-0000-4000-8000-000000000601";
  sqlite.prepare("INSERT INTO users VALUES ('manager-1','manager@example.test','Manager','manager','active','development')").run();
  sqlite.prepare("INSERT INTO role_permissions VALUES ('manager','billing:write')").run();
  sqlite.prepare(`INSERT INTO sessions VALUES ('session-1','manager-1',?,?,?, ?,?,NULL,'development')`)
    .run(createHash("sha256").update("event-split-session-token").digest("hex"), "csrf-token", now, expiry, now);
  sqlite.prepare("INSERT INTO bills VALUES ('bill-1','session-1',1,1,?,4501,'outstanding',1,?)").run(discountSatang, now);
  sqlite.prepare("INSERT INTO bill_portion_sets VALUES ('set-1','bill-1',1,'single',1,'manager-1',?)").run(now);
  sqlite.prepare("INSERT INTO bill_portions VALUES ('portion-1','set-1',1,4501,NULL,NULL)").run();
  sqlite.prepare("INSERT INTO private_events VALUES (?,'session-1','arrived','converted')").run(eventId);
  sqlite.prepare("INSERT INTO orders VALUES ('event-order',?)").run(eventId);
  sqlite.prepare("INSERT INTO order_items VALUES ('event-item','event-order','[]')").run();
  sqlite.prepare("INSERT INTO orders VALUES ('regular-order',NULL)").run();
  sqlite.prepare("INSERT INTO order_items VALUES ('regular-item','regular-order','[]')").run();
  sqlite.prepare("INSERT INTO bill_lines VALUES ('event-item','bill-1',2,1250,2500),('regular-item','bill-1',1,2001,2001)").run();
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
  return { db, sqlite, eventId };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("private event bill partition", () => {
  it("creates event and ordinary item portions within one bill and audits the event scope", async () => {
    const { db, sqlite, eventId } = fixture();
    const response = await worker.request("http://localhost/api/v1/staff/billing/bill-1/split", {
      method: "POST",
      headers: { Origin: "http://localhost", Cookie: "nonna_session=event-split-session-token",
        "X-CSRF-Token": "csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "event", expectedRevision: 1, privateEventId: eventId }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ revision: 2, portions: [
      { amountSatang: 2500, privateEventId: eventId }, { amountSatang: 2001, privateEventId: null },
    ] });
    expect(sqlite.prepare(`SELECT line.source_order_item_id AS itemId, line.quantity, portion.amount_satang AS portionSatang,
        portion.private_event_id AS privateEventId
      FROM bill_portion_lines line JOIN bill_portions portion ON portion.id = line.portion_id
      ORDER BY portion.position`).all()).toEqual([
      { itemId: "event-item", quantity: 2, portionSatang: 2500, privateEventId: eventId },
      { itemId: "regular-item", quantity: 1, portionSatang: 2001, privateEventId: null },
    ]);
    expect(sqlite.prepare("SELECT session_id AS sessionId, status FROM bills WHERE id='bill-1'").get())
      .toEqual({ sessionId: "session-1", status: "outstanding" });
    expect(sqlite.prepare("SELECT action,details_json AS details FROM audit_events WHERE entity_id='bill-1'").get())
      .toMatchObject({ action: "billing.bill.split", details: expect.stringContaining(eventId) });
  });

  it("does not split a discounted bill or a bill linked to another event", async () => {
    const { db, sqlite, eventId } = fixture();
    const post = (privateEventId: string) => worker.request("http://localhost/api/v1/staff/billing/bill-1/split", {
      method: "POST",
      headers: { Origin: "http://localhost", Cookie: "nonna_session=event-split-session-token",
        "X-CSRF-Token": "csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "event", expectedRevision: 1, privateEventId }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);

    sqlite.prepare("UPDATE bills SET discount_satang=100 WHERE id='bill-1'").run();
    expect((await post(eventId)).status).toBe(409);
    sqlite.prepare("UPDATE bills SET discount_satang=0 WHERE id='bill-1'").run();
    expect((await post("00000000-0000-4000-8000-000000000602")).status).toBe(409);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_portion_sets WHERE revision > 1").get())
      .toEqual({ count: 0 });
  });
});
