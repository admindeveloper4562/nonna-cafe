import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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

function testDatabase() {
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
    CREATE TABLE settings_revisions(id TEXT PRIMARY KEY,setting_key TEXT,revision INTEGER,value_json TEXT,state TEXT);
    CREATE TABLE bills(id TEXT PRIMARY KEY,session_id TEXT,bill_reference TEXT,status TEXT,revision INTEGER,portion_revision INTEGER,
      subtotal_satang INTEGER,discount_satang INTEGER,total_satang INTEGER,currency TEXT,is_synthetic INTEGER,
      idempotency_key TEXT,request_hash TEXT,requested_by TEXT,request_id TEXT,requested_at TEXT,created_at TEXT,updated_at TEXT);
    CREATE TABLE bill_payments(id TEXT PRIMARY KEY,bill_id TEXT,method TEXT,status TEXT,revision INTEGER,
      idempotency_key TEXT,request_hash TEXT,transaction_reference TEXT,claimed_amount_satang INTEGER,
      received_amount_satang INTEGER,change_satang INTEGER,submitted_by TEXT,verified_by TEXT,
      rejection_reason TEXT,created_at TEXT,verified_at TEXT,private_event_deposit_id TEXT);
    CREATE TABLE private_event_deposits(id TEXT PRIMARY KEY,private_event_id TEXT,received_amount_satang INTEGER,change_satang INTEGER);
    CREATE TABLE bill_portion_sets(id TEXT PRIMARY KEY,bill_id TEXT,revision INTEGER,mode TEXT,base_bill_revision INTEGER,
      created_by TEXT,created_at TEXT,UNIQUE(bill_id,revision));
    CREATE TABLE bill_portions(id TEXT PRIMARY KEY,portion_set_id TEXT,position INTEGER,amount_satang INTEGER,label TEXT,private_event_id TEXT);
    CREATE TABLE orders(id TEXT PRIMARY KEY,private_event_id TEXT);
    CREATE TABLE order_items(id TEXT PRIMARY KEY,order_id TEXT,option_snapshot_json TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE bill_lines(source_order_item_id TEXT PRIMARY KEY,bill_id TEXT,item_name_snapshot TEXT,locale TEXT,
      preparation_station TEXT,quantity INTEGER,unit_price_satang INTEGER,total_satang INTEGER,special_instructions TEXT,
      takeaway INTEGER,source_status TEXT,created_at TEXT);
    CREATE TABLE bill_portion_lines(id TEXT PRIMARY KEY,portion_id TEXT,source_order_item_id TEXT,quantity INTEGER,amount_satang INTEGER);
    CREATE TABLE bill_payment_allocations(id TEXT PRIMARY KEY,payment_id TEXT,portion_id TEXT,amount_satang INTEGER,tip_satang INTEGER,created_at TEXT);
    CREATE TABLE bill_tips(bill_id TEXT PRIMARY KEY,amount_satang INTEGER,revision INTEGER);
    CREATE TABLE bill_reopen_requests(bill_id TEXT,status TEXT);
    CREATE TRIGGER bill_identity_guard BEFORE UPDATE OF id ON bills BEGIN SELECT RAISE(ABORT, 'old guard'); END;
    CREATE TRIGGER bill_revision_guard BEFORE UPDATE OF revision ON bills BEGIN SELECT RAISE(ABORT, 'old guard'); END;
    CREATE TRIGGER bill_portion_set_guard BEFORE INSERT ON bill_portion_sets BEGIN SELECT RAISE(ABORT, 'old guard'); END;
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0042_audited_bill_discounts.sql"), "utf8"));
  sqlite.exec(`
    CREATE TABLE dining_sessions(id TEXT PRIMARY KEY,is_synthetic INTEGER,status TEXT,last_operation_id TEXT);
    CREATE TABLE dining_tables(id TEXT PRIMARY KEY,operational_status TEXT,revision INTEGER,updated_at TEXT);
    CREATE TABLE table_allocations(id TEXT PRIMARY KEY,session_id TEXT,table_id TEXT,released_at TEXT,operation_id TEXT);
    CREATE TRIGGER bill_payment_allocation_guard BEFORE INSERT ON bill_payment_allocations BEGIN SELECT RAISE(ABORT,'old allocation guard'); END;
    CREATE TRIGGER bill_payment_allocation_update_bill AFTER INSERT ON bill_payment_allocations BEGIN SELECT 1; END;
    CREATE TRIGGER bill_settled_tables_paid AFTER UPDATE OF status ON bills
      WHEN OLD.status <> 'settled' AND NEW.status = 'settled' BEGIN SELECT 1; END;
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0044_audited_bill_refunds.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0062_billing_receipt_snapshots.sql"), "utf8"));
  sqlite.exec(`CREATE TABLE bill_payment_reversals (id TEXT PRIMARY KEY,bill_id TEXT,payment_id TEXT,allocation_id TEXT,
    portion_id TEXT,amount_satang INTEGER,tip_satang INTEGER,reason TEXT,actor_id TEXT,created_at TEXT,
    bill_revision_before INTEGER,bill_revision_after INTEGER,status_before TEXT,status_after TEXT,
    idempotency_key TEXT,request_hash TEXT)`);
  const now = new Date().toISOString();
  const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  sqlite.prepare("INSERT INTO users VALUES ('manager-1','manager@example.test','Manager','manager','active','development')").run();
  sqlite.prepare("INSERT INTO users VALUES ('staff-1','staff@example.test','Staff','staff','active','development')").run();
  sqlite.prepare("INSERT INTO role_permissions VALUES ('manager','billing:write'),('manager','billing:read'),('staff','billing:read')").run();
  const tokens = { manager: "manager-session-token", staff: "staff-session-token" };
  for (const [userId, token, csrf] of [["manager-1", tokens.manager, "csrf-manager"], ["staff-1", tokens.staff, "csrf-staff"]]) {
    sqlite.prepare(`INSERT INTO sessions(id,user_id,token_hash,csrf_token,issued_at,expires_at,last_seen_at,revoked_at,auth_method)
      VALUES(?,?,?,?,?,?,?,NULL,'development')`).run(`session-${userId}`, userId,
      createHash("sha256").update(token).digest("hex"), csrf, now, expiry, now);
  }
  sqlite.prepare(`INSERT INTO bills VALUES ('bill-1','session-1','BILL-20261130-0001','outstanding',1,1,10000,0,10000,
    'THB',1,'request-key-00000001','${"a".repeat(64)}','manager-1','request-1',?,?,?)`).run(now, now, now);
  sqlite.prepare(`INSERT INTO bill_portion_sets VALUES ('set-1','bill-1',1,'single',1,'manager-1',?)`).run(now);
  sqlite.prepare("INSERT INTO bill_portions VALUES ('portion-1','set-1',1,10000,NULL,NULL)").run();
  sqlite.prepare("INSERT INTO bill_tips VALUES ('bill-1',0,1)").run();
  sqlite.prepare("INSERT INTO orders VALUES ('order-1',NULL)").run();
  sqlite.prepare("INSERT INTO order_items VALUES ('line-1','order-1','[]')").run();
  sqlite.prepare("INSERT INTO bill_lines VALUES ('line-1','bill-1','Synthetic item','th-TH','food',1,10000,10000,'',0,'accepted',?)").run(now);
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
  return { db, sqlite, tokens };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("bill discount API", () => {
  it("requires manager capability and persists an idempotent, audited adjustment with restricted history", async () => {
    const { db, sqlite, tokens } = testDatabase();
    const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db };
    const post = (token: string, csrf: string, key: string, amountSatang: number) => worker.request(
      "http://localhost/api/v1/staff/billing/bill-1/discount",
      { method: "POST", headers: {
        Origin: "http://localhost", Cookie: `nonna_session=${token}`, "X-CSRF-Token": csrf,
        "Content-Type": "application/json", "Idempotency-Key": key,
      }, body: JSON.stringify({ expectedRevision: 1, amountSatang, reason: "Service recovery" }) }, env as never,
    );
    const first = await post(tokens.manager, "csrf-manager", "discount-request-00001", 1500);
    expect(first.status).toBe(201);
    expect(await first.json()).toMatchObject({
      billId: "bill-1", amountSatang: 1500, revision: 2, portionRevision: 2,
      discountSatang: 1500, totalSatang: 8500, created: true,
    });
    expect(sqlite.prepare(`SELECT portion.amount_satang FROM bill_portions portion
      JOIN bill_portion_sets set_row ON set_row.id=portion.portion_set_id
      WHERE set_row.bill_id='bill-1' AND set_row.revision=2`).get()).toEqual({ amount_satang: 8500 });
    expect(sqlite.prepare("SELECT action,actor_id FROM audit_events WHERE entity_id='bill-1'").get())
      .toEqual({ action: "billing.bill.discounted", actor_id: "manager-1" });

    const replay = await post(tokens.manager, "csrf-manager", "discount-request-00001", 1500);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ adjustmentId: expect.any(String), created: false, totalSatang: 8500 });
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM bill_adjustments").get() as { count: number }).count).toBe(1);
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='billing.bill.discounted'").get() as { count: number }).count).toBe(1);
    expect((await post(tokens.manager, "csrf-manager", "discount-request-00001", 100)).status).toBe(409);
    expect((await post(tokens.manager, "csrf-manager", "discount-request-00002", 100)).status).toBe(409);

    const detail = await worker.request("http://localhost/api/v1/staff/billing/bill-1", {
      headers: { Cookie: `nonna_session=${tokens.manager}` },
    }, env as never);
    expect((await detail.json() as { adjustments: Array<{ reason: string; actorId: string }> }).adjustments)
      .toMatchObject([{ reason: "Service recovery", actorId: "manager-1" }]);
    const staffDetail = await worker.request("http://localhost/api/v1/staff/billing/bill-1", {
      headers: { Cookie: `nonna_session=${tokens.staff}` },
    }, env as never);
    expect(staffDetail.status).toBe(200);
    expect((await staffDetail.json() as { adjustments: unknown[] }).adjustments).toEqual([]);
    const forbidden = await post(tokens.staff, "csrf-staff", "discount-request-00002", 100);
    expect(forbidden.status).toBe(403);
  });
});
