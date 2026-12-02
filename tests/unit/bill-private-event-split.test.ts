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
    CREATE TABLE bills(id TEXT PRIMARY KEY,session_id TEXT,bill_reference TEXT,currency TEXT,subtotal_satang INTEGER,
      revision INTEGER,portion_revision INTEGER,discount_satang INTEGER,total_satang INTEGER,status TEXT,is_synthetic INTEGER,updated_at TEXT);
    CREATE TABLE bill_reopen_requests(bill_id TEXT,status TEXT);
    CREATE TABLE bill_payments(id TEXT PRIMARY KEY,bill_id TEXT,method TEXT,status TEXT,revision INTEGER,idempotency_key TEXT,
      request_hash TEXT,transaction_reference TEXT,claimed_amount_satang INTEGER,received_amount_satang INTEGER,change_satang INTEGER,
      submitted_by TEXT,verified_by TEXT,rejection_reason TEXT,created_at TEXT,verified_at TEXT,private_event_deposit_id TEXT);
    CREATE TABLE bill_payment_allocations(id TEXT PRIMARY KEY,payment_id TEXT,portion_id TEXT,amount_satang INTEGER,tip_satang INTEGER,created_at TEXT);
    CREATE TABLE bill_refunds(id TEXT PRIMARY KEY,bill_id TEXT,portion_id TEXT,amount_satang INTEGER,tip_satang INTEGER);
    CREATE TABLE orders(id TEXT PRIMARY KEY,private_event_id TEXT);
    CREATE TABLE order_items(id TEXT PRIMARY KEY,order_id TEXT,option_snapshot_json TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE bill_lines(source_order_item_id TEXT PRIMARY KEY,bill_id TEXT,item_name_snapshot TEXT,locale TEXT,preparation_station TEXT,
      quantity INTEGER,unit_price_satang INTEGER,total_satang INTEGER,special_instructions TEXT,takeaway INTEGER,source_status TEXT,created_at TEXT);
    CREATE TABLE private_events(id TEXT PRIMARY KEY,dining_session_id TEXT,status TEXT,preorder_status TEXT,
      is_synthetic INTEGER NOT NULL DEFAULT 1,deposit_policy_key TEXT,deposit_policy_revision INTEGER);
    CREATE TABLE settings_revisions(setting_key TEXT,revision INTEGER,value_json TEXT,state TEXT,published_at TEXT);
    CREATE TABLE service_days(id TEXT PRIMARY KEY,business_date TEXT,status TEXT,is_synthetic INTEGER);
    CREATE TABLE private_event_deposits(id TEXT PRIMARY KEY,private_event_id TEXT,policy_revision INTEGER,amount_satang INTEGER,
      method TEXT,status TEXT DEFAULT 'pending',revision INTEGER DEFAULT 1,idempotency_key TEXT,request_hash TEXT,
      transaction_reference TEXT,received_amount_satang INTEGER,change_satang INTEGER DEFAULT 0,
      received_service_day_id TEXT,submitted_by TEXT,verified_by TEXT,applied_by TEXT,rejection_reason TEXT,
      owner_review_reason TEXT,applied_payment_id TEXT,created_at TEXT,verified_at TEXT,applied_at TEXT,
      updated_at TEXT,is_synthetic INTEGER DEFAULT 1);
    CREATE TABLE bill_portion_sets(id TEXT PRIMARY KEY,bill_id TEXT,revision INTEGER,mode TEXT,
      base_bill_revision INTEGER,created_by TEXT,created_at TEXT);
    CREATE TABLE bill_tips(bill_id TEXT PRIMARY KEY,amount_satang INTEGER,revision INTEGER,bill_revision INTEGER,updated_by TEXT,updated_at TEXT);
    CREATE TABLE bill_receipt_reference_sequences(receipt_date TEXT PRIMARY KEY,last_number INTEGER);
    CREATE TABLE bill_payment_receipts(id TEXT PRIMARY KEY,payment_id TEXT,bill_id TEXT,receipt_date TEXT,receipt_reference TEXT,
      issued_at TEXT,snapshot_json TEXT,snapshot_sha256 TEXT,issued_by TEXT,request_id TEXT,created_at TEXT);
    CREATE TABLE bill_portions(id TEXT PRIMARY KEY,portion_set_id TEXT,position INTEGER,amount_satang INTEGER,label TEXT,private_event_id TEXT);
    CREATE TABLE bill_portion_lines(id TEXT PRIMARY KEY,portion_id TEXT,source_order_item_id TEXT,quantity INTEGER,amount_satang INTEGER);
    CREATE UNIQUE INDEX bill_payment_private_event_deposit ON bill_payments(private_event_deposit_id)
      WHERE private_event_deposit_id IS NOT NULL;
    CREATE UNIQUE INDEX bill_payment_single_allocation ON bill_payment_allocations(payment_id);
  `);
  const now = new Date().toISOString();
  const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const eventId = "00000000-0000-4000-8000-000000000601";
  sqlite.prepare("INSERT INTO users VALUES ('manager-1','manager@example.test','Manager','manager','active','development')").run();
  sqlite.prepare("INSERT INTO role_permissions VALUES ('manager','billing:write'),('manager','payments:verify'),('manager','reservations:read'),('manager','reservations:write')").run();
  sqlite.prepare(`INSERT INTO sessions VALUES ('session-1','manager-1',?,?,?, ?,?,NULL,'development')`)
    .run(createHash("sha256").update("event-split-session-token").digest("hex"), "csrf-token", now, expiry, now);
  sqlite.prepare(`INSERT INTO bills
    (id,session_id,bill_reference,currency,subtotal_satang,revision,portion_revision,discount_satang,total_satang,status,is_synthetic,updated_at)
    VALUES ('bill-1','session-1','BILL-20261202-0001','THB',4501,1,1,?,4501,'outstanding',1,?)`).run(discountSatang, now);
  sqlite.prepare("INSERT INTO bill_portion_sets VALUES ('set-1','bill-1',1,'single',1,'manager-1',?)").run(now);
  sqlite.prepare("INSERT INTO bill_portions VALUES ('portion-1','set-1',1,4501,NULL,NULL)").run();
  sqlite.prepare("INSERT INTO bill_tips VALUES ('bill-1',0,1,1,'manager-1',?)").run(now);
  sqlite.prepare(`INSERT INTO private_events
    (id,dining_session_id,status,preorder_status,is_synthetic,deposit_policy_key,deposit_policy_revision)
    VALUES (?,'session-1','arrived','converted',1,'event-deposit-policy-1',1)`).run(eventId);
  sqlite.prepare(`INSERT INTO settings_revisions VALUES
    ('event-deposit-policy-1',1,'{"mode":"fixed","amountSatang":1200}','published',?)`).run(now);
  sqlite.prepare("INSERT INTO service_days VALUES ('service-day-1','2026-12-02','open',1)").run();
  sqlite.prepare("INSERT INTO orders VALUES ('event-order',?)").run(eventId);
  sqlite.prepare("INSERT INTO order_items VALUES ('event-item','event-order','[]')").run();
  sqlite.prepare("INSERT INTO orders VALUES ('regular-order',NULL)").run();
  sqlite.prepare("INSERT INTO order_items VALUES ('regular-item','regular-order','[]')").run();
  sqlite.prepare(`INSERT INTO bill_lines VALUES
    ('event-item','bill-1','Synthetic event dish','en','food',2,1250,2500,'',0,'accepted',?),
    ('regular-item','bill-1','Synthetic regular dish','en','food',1,2001,2001,'',0,'accepted',?)`).run(now, now);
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
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bills WHERE session_id='session-1'").get()).toEqual({ count: 1 });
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

  it("applies a verified deposit to the event portion and requires manager allocation verification", async () => {
    const { db, sqlite, eventId } = fixture();
    const split = await worker.request("http://localhost/api/v1/staff/billing/bill-1/split", {
      method: "POST",
      headers: { Origin: "http://localhost", Cookie: "nonna_session=event-split-session-token",
        "X-CSRF-Token": "csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "event", expectedRevision: 1, privateEventId: eventId }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(split.status).toBe(200);
    const createDeposit = () => worker.request(`http://localhost/api/v1/admin/private-events/${eventId}/deposits`, {
      method: "POST",
      headers: { Origin: "http://localhost", Cookie: "nonna_session=event-split-session-token",
        "X-CSRF-Token": "csrf-token", "Content-Type": "application/json", "Idempotency-Key": "event-deposit-key-0001" },
      body: JSON.stringify({ method: "cash" }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    const created = await createDeposit();
    expect(created.status, await created.clone().text()).toBe(201);
    const deposit = (await created.json() as { deposit: { id: string; status: string; amountSatang: number }; created: boolean }).deposit;
    expect(deposit).toMatchObject({ id: expect.any(String), status: "pending", amountSatang: 1200 });
    expect((await createDeposit()).status).toBe(200);

    const verifyDeposit = await worker.request(`http://localhost/api/v1/admin/private-events/${eventId}/deposits/${deposit.id}/verify`, {
      method: "POST",
      headers: { Origin: "http://localhost", Cookie: "nonna_session=event-split-session-token",
        "X-CSRF-Token": "csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, receivedAmountSatang: 1300 }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(verifyDeposit.status, await verifyDeposit.clone().text()).toBe(200);
    expect(await verifyDeposit.json()).toMatchObject({ deposit: { id: deposit.id, status: "verified_held",
      receivedAmountSatang: 1300, changeSatang: 100, serviceDayId: "service-day-1" } });

    const apply = () => worker.request(`http://localhost/api/v1/staff/private-events/${eventId}/deposits/${deposit.id}/apply`, {
      method: "POST",
      headers: { Origin: "http://localhost", Cookie: "nonna_session=event-split-session-token",
        "X-CSRF-Token": "csrf-token", "Content-Type": "application/json" },
      body: "{}",
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    const first = await apply();
    expect(first.status, await first.clone().text()).toBe(201);
    const payment = await first.json() as { paymentId: string; status: string; created: boolean };
    expect(payment).toMatchObject({ status: "pending", created: true });
    expect(sqlite.prepare(`SELECT payment.status, payment.private_event_deposit_id AS depositId,
        bill.status AS billStatus, (SELECT COUNT(*) FROM bill_payment_allocations WHERE payment_id=payment.id) AS allocations
      FROM bill_payments payment JOIN bills bill ON bill.id=payment.bill_id WHERE payment.id=?`).get(payment.paymentId))
      .toEqual({ status: "pending", depositId: deposit.id, billStatus: "outstanding", allocations: 0 });

    const replay = await apply();
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ paymentId: payment.paymentId, status: "pending", created: false });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payments WHERE private_event_deposit_id=?").get(deposit.id))
      .toEqual({ count: 1 });

    const eventPortion = sqlite.prepare("SELECT id FROM bill_portions WHERE private_event_id=?").get(eventId) as { id: string };
    const verify = await worker.request(`http://localhost/api/v1/staff/payments/${payment.paymentId}/verify`, {
      method: "POST",
      headers: { Origin: "http://localhost", Cookie: "nonna_session=event-split-session-token",
        "X-CSRF-Token": "csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, portionId: eventPortion.id, amountSatang: 1200,
        tipSatang: 0, receivedAmountSatang: 1300 }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(verify.status, await verify.clone().text()).toBe(200);
    expect(await verify.json()).toMatchObject({ paymentId: payment.paymentId, status: "verified", created: true,
      receiptReference: expect.stringMatching(/^REC-\d{8}-\d{4}$/) });
    expect(sqlite.prepare(`SELECT payment.status, allocation.amount_satang AS amountSatang,
        portion.private_event_id AS privateEventId, payment.private_event_deposit_id AS depositId
      FROM bill_payment_allocations allocation JOIN bill_payments payment ON payment.id=allocation.payment_id
      JOIN bill_portions portion ON portion.id=allocation.portion_id WHERE payment.id=?`).get(payment.paymentId))
      .toEqual({ status: "verified", amountSatang: 1200, privateEventId: eventId, depositId: deposit.id });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_allocations WHERE payment_id=?").get(payment.paymentId))
      .toEqual({ count: 1 });
    expect(sqlite.prepare(`SELECT snapshot_json FROM bill_payment_receipts WHERE payment_id=?`).get(payment.paymentId))
      .toMatchObject({ snapshot_json: expect.stringContaining("Synthetic event dish") });

    const verifyReplay = await worker.request(`http://localhost/api/v1/staff/payments/${payment.paymentId}/verify`, {
      method: "POST",
      headers: { Origin: "http://localhost", Cookie: "nonna_session=event-split-session-token",
        "X-CSRF-Token": "csrf-token", "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, portionId: eventPortion.id, amountSatang: 1200,
        tipSatang: 0, receivedAmountSatang: 1300 }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(verifyReplay.status, await verifyReplay.clone().text()).toBe(200);
    expect(await verifyReplay.json()).toMatchObject({ paymentId: payment.paymentId, status: "verified", created: false });

    const appliedReplay = await apply();
    expect(appliedReplay.status, await appliedReplay.clone().text()).toBe(200);
    expect(await appliedReplay.json()).toMatchObject({ paymentId: payment.paymentId, status: "verified", created: false });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payments WHERE private_event_deposit_id=?").get(deposit.id))
      .toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_allocations WHERE payment_id=?").get(payment.paymentId))
      .toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_receipts WHERE payment_id=?").get(payment.paymentId))
      .toEqual({ count: 1 });
  });
});
