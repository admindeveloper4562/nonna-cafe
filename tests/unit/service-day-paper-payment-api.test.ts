import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import worker from "../../src/worker";

const databases: DatabaseSync[] = [];
const managerToken = "paper-payment-manager-token";
const staffToken = "paper-payment-staff-token";
const csrfManager = "paper-payment-manager-csrf";
const csrfStaff = "paper-payment-staff-csrf";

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

function database(beforeFirstBatch?: (sqlite: DatabaseSync) => void) {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON;");
  const migrationFiles = readdirSync(resolve(process.cwd(), "migrations"))
    .filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
  for (const file of migrationFiles) sqlite.exec(readFileSync(resolve(process.cwd(), "migrations", file), "utf8"));
  const fixtureFiles = readdirSync(resolve(process.cwd(), "migrations/fixtures"))
    .filter((file) => /^\d{4}-.+\.sql$/.test(file)).sort();
  for (const file of fixtureFiles) sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/fixtures", file), "utf8"));

  const now = new Date();
  const openedAt = new Date(now.getTime() - 3 * 60 * 60_000).toISOString();
  const originalAt = new Date(now.getTime() - 90 * 60_000).toISOString();
  const recordedAt = now.toISOString();
  sqlite.prepare(`INSERT INTO service_days
    (id,business_date,status,revision,is_synthetic,opened_by,opened_at,last_operation_id,created_at,updated_at)
    VALUES ('paper-day','2026-12-01','open',1,1,'dev-manager',?,'paper-day-open',?,?)`)
    .run(openedAt, openedAt, openedAt);

  for (const [userId, token, csrf] of [
    ["dev-manager", managerToken, csrfManager], ["dev-staff", staffToken, csrfStaff],
  ]) {
    sqlite.prepare(`INSERT INTO sessions
      (id,user_id,token_hash,csrf_token,issued_at,expires_at,last_seen_at,revoked_at,auth_method)
      VALUES (?,?,?,?,?,?,?,NULL,'development')`)
      .run(`session-${userId}`, userId, createHash("sha256").update(token).digest("hex"), csrf,
        openedAt, new Date(now.getTime() + 60 * 60_000).toISOString(), recordedAt);
  }

  let batchHookCalled = false;
  const db = {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      if (!batchHookCalled) {
        batchHookCalled = true;
        beforeFirstBatch?.(sqlite);
      }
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
  return { db, sqlite, openedAt, originalAt, recordedAt };
}

function request(db: D1Database, token: string, csrf: string, key: string, value: Record<string, unknown>) {
  return worker.request("http://localhost/api/v1/staff/service-days/paper-day/paper-payments", {
    method: "POST",
    headers: {
      Origin: "http://localhost", Cookie: `nonna_session=${token}`, "X-CSRF-Token": csrf,
      "Content-Type": "application/json", "Idempotency-Key": key,
    },
    body: JSON.stringify(value),
  }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
}

function reversePaymentRequest(db: D1Database, token: string, csrf: string, key: string, value: Record<string, unknown>) {
  return worker.request("http://localhost/api/v1/staff/billing/paper-existing-bill/payment-verification-reversals", {
    method: "POST",
    headers: { Origin: "http://localhost", Cookie: `nonna_session=${token}`, "X-CSRF-Token": csrf,
      "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(value),
  }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
}

function issueExistingPaymentReceipt(sqlite: DatabaseSync, issuedAt: string, method: "cash" | "bank_transfer" = "bank_transfer") {
  const receiptDate = (sqlite.prepare("SELECT strftime('%Y%m%d',?,'+7 hours') AS date").get(issuedAt) as { date: string }).date;
  const snapshot = JSON.stringify({
    schemaVersion: 1, documentType: "ordinary_receipt", isTaxDocument: false, timezone: "Asia/Bangkok",
    bill: { reference: "BILL-20261201-0801", currency: "THB", subtotalSatang: 18500, discountSatang: 0, totalSatang: 18500 },
    lines: [{ name: "Sample recommendation", locale: "en", quantity: 1, unitPriceSatang: 18500, totalSatang: 18500, optionChoices: [] }],
    payment: { method, billAmountSatang: 18500, tipSatang: 0,
      receivedAmountSatang: 18500, changeSatang: 0, portionPosition: 1 },
  });
  const hash = createHash("sha256").update(snapshot).digest("hex");
  sqlite.prepare("INSERT INTO bill_receipt_reference_sequences (receipt_date,last_number) VALUES (?,1)").run(receiptDate);
  sqlite.prepare(`INSERT INTO bill_payment_receipts
    (id,payment_id,bill_id,receipt_date,receipt_reference,issued_at,snapshot_json,snapshot_sha256,issued_by,request_id,created_at)
    VALUES ('paper-existing-receipt','paper-existing-payment','paper-existing-bill',?,? ,?,?,?,'dev-manager','receipt-test',?)`)
    .run(receiptDate, `REC-${receiptDate}-0001`, issuedAt, snapshot, hash, issuedAt);
}

function paperInput(originalOccurredAt: string, overrides: Record<string, unknown> = {}) {
  return {
    paperReference: "PAPER-DAY-2026-001", totalSatang: 24500,
    method: "bank_transfer", receivedSatang: 24500,
    transactionReference: "BANK-PAPER-2026-001", originalOccurredAt,
    confirmReceived: true, ...overrides,
  };
}

function seedExistingBill(sqlite: DatabaseSync, openedAt: string, originalAt: string, recordedAt: string,
  withPayment = true, method: "cash" | "bank_transfer" = "bank_transfer") {
  sqlite.prepare(`INSERT INTO dining_tables
    (id,zone_id,table_number,display_id,capacity,layout_x,layout_y,qr_locator,operational_status,revision,is_synthetic,created_at,updated_at)
    VALUES ('paper-existing-table','zone-test-a',81,'ZA-81',4,40,40,'qr-paper-existing-table','available',1,1,?,?)`)
    .run(openedAt, openedAt);
  sqlite.prepare(`INSERT INTO dining_sessions
    (id,status,party_size,revision,is_synthetic,opened_by,opened_at,last_operation_id)
    VALUES ('paper-existing-session','active',2,1,1,'dev-manager',?,'paper-existing-session-open')`).run(originalAt);
  sqlite.prepare(`INSERT INTO table_allocations
    (id,session_id,table_id,table_revision,allocated_by,allocated_at,is_synthetic,operation_id)
    VALUES ('paper-existing-allocation','paper-existing-session','paper-existing-table',1,'dev-manager',?,1,'paper-existing-session-open')`).run(originalAt);
  sqlite.prepare(`UPDATE dining_tables SET operational_status='occupied',revision=revision+1,updated_at=?
    WHERE id='paper-existing-table'`).run(originalAt);
  const guestTokenHash = createHash("sha256").update("paper-existing-guest").digest("hex");
  sqlite.prepare(`INSERT INTO guest_device_sessions
    (id,session_id,table_id,token_hash,device_limit,created_at,last_seen_at,is_synthetic)
    VALUES ('paper-existing-guest-session','paper-existing-session','paper-existing-table',?,20,?,?,1)`)
    .run(guestTokenHash, originalAt, originalAt);
  sqlite.prepare(`INSERT INTO orders
    (id,session_id,guest_device_session_id,idempotency_key,request_hash,status,revision,total_satang,currency,locale,is_synthetic,created_at)
    VALUES ('paper-existing-order','paper-existing-session','paper-existing-guest-session','paper-existing-order-key-01',
      lower(hex(zeroblob(32))),'building',0,18500,'THB','en',1,?)`).run(originalAt);
  sqlite.prepare(`INSERT INTO order_items
    (id,order_id,menu_item_id,menu_revision,item_name_snapshot,locale,preparation_station,unit_price_satang,
     quantity,line_total_satang,special_instructions,takeaway,status,revision,is_synthetic,created_at)
    VALUES ('paper-existing-item','paper-existing-order','item-sample-recommended',1,'Sample recommendation','en','food',18500,
      1,18500,'',0,'submitted',1,1,?)`).run(originalAt);
  sqlite.prepare(`UPDATE orders SET status='submitted',revision=1 WHERE id='paper-existing-order'`).run();
  sqlite.prepare(`UPDATE order_items SET status='accepted',revision=2 WHERE id='paper-existing-item'`).run();
  sqlite.prepare(`INSERT INTO bills
    (id,session_id,bill_reference,status,revision,portion_revision,subtotal_satang,discount_satang,total_satang,
     currency,is_synthetic,idempotency_key,request_hash,requested_by,request_id,requested_at,created_at,updated_at)
    VALUES ('paper-existing-bill','paper-existing-session','BILL-20261201-0801','outstanding',1,1,18500,0,18500,
      'THB',1,'paper-existing-bill-key-01',lower(hex(zeroblob(32))),'dev-manager','request-existing-bill',?,?,?)`)
    .run(originalAt, recordedAt, recordedAt);
  if (!withPayment) return;
  sqlite.prepare(`INSERT INTO bill_payments
    (id,bill_id,method,status,revision,idempotency_key,request_hash,transaction_reference,claimed_amount_satang,
     submitted_by,created_at)
    VALUES ('paper-existing-payment','paper-existing-bill',?,'pending',1,'paper-existing-pay-key-01',
      lower(hex(zeroblob(32))),?,18500,'dev-manager',?)`).run(method,
    method === "bank_transfer" ? "BANK-EXISTING-2026-001" : null, originalAt);
  sqlite.prepare(`UPDATE bill_payments SET status='verified',revision=revision+1,received_amount_satang=18500,
    change_satang=0,verified_by='dev-manager',verified_at=? WHERE id='paper-existing-payment'`).run(recordedAt);
  sqlite.prepare(`INSERT INTO bill_payment_allocations
    (id,payment_id,portion_id,amount_satang,tip_satang,created_at)
    VALUES ('paper-existing-allocation-payment','paper-existing-payment','portion-paper-existing-bill',18500,0,?)`).run(recordedAt);
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("paper bill and payment recovery API", () => {
  it("creates one canonical settled bill/payment with auditable source and idempotent retry", async () => {
    const { db, sqlite, originalAt } = database();
    const first = await request(db, managerToken, csrfManager, "paper-payment-idempotency-0001", paperInput(originalAt));
    expect(first.status).toBe(201);
    const result = await first.json() as { billId: string; paymentId: string; [key: string]: unknown };
    expect(result).toMatchObject({
      serviceDayId: "paper-day", paperReference: "PAPER-DAY-2026-001",
      method: "bank_transfer", totalSatang: 24500, receivedSatang: 24500,
      actorId: "dev-manager", originalOccurredAt: originalAt, created: true, linkedExisting: false,
    });
    const bill = sqlite.prepare(`SELECT bill.id, bill.status, bill.subtotal_satang AS subtotal,
        bill.total_satang AS total, bill.requested_at AS originalAt, bill.created_at AS recordedAt,
        session.source AS source, session.status AS sessionStatus
      FROM bills bill JOIN dining_sessions session ON session.id = bill.session_id
      WHERE bill.id = ?`).get(result.billId) as Record<string, unknown>;
    expect(bill).toMatchObject({ status: "settled", subtotal: 24500, total: 24500,
      originalAt, source: "paper_recovery", sessionStatus: "closed" });
    expect(Date.parse(String(bill.recordedAt))).toBeGreaterThan(Date.parse(originalAt));
    expect(sqlite.prepare(`SELECT method,status,claimed_amount_satang AS claimed,received_amount_satang AS received,
        change_satang AS change,verified_by FROM bill_payments WHERE id=?`).get(result.paymentId))
      .toEqual({ method: "bank_transfer", status: "verified", claimed: 24500, received: 24500, change: 0, verified_by: "dev-manager" });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_allocations").get()).toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM service_day_recoveries WHERE payment_id=? AND actor_id='dev-manager'").get(result.paymentId))
      .toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM table_allocations").get()).toEqual({ count: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM service_day_paper_recovery_intents").get()).toEqual({ count: 0 });
    expect(sqlite.prepare(`SELECT COUNT(*) AS count FROM service_day_attributions
      WHERE entity_id=(SELECT session_id FROM bills WHERE id=?) AND event_type LIKE 'dining_session.%'`).get(result.billId))
      .toEqual({ count: 0 });

    const replay = await request(db, managerToken, csrfManager, "paper-payment-idempotency-0001", paperInput(originalAt));
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ billId: result.billId, paymentId: result.paymentId, created: false });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bills WHERE id=?").get(result.billId)).toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payments").get()).toEqual({ count: 1 });

    expect((await request(db, managerToken, csrfManager, "paper-payment-idempotency-0002",
      paperInput(originalAt, { paperReference: "PAPER-DAY-2026-002" }))).status).toBe(409);
    expect((await request(db, staffToken, csrfStaff, "paper-payment-idempotency-0003",
      paperInput(originalAt, { paperReference: "PAPER-DAY-2026-003" }))).status).toBe(403);
    expect((await request(db, managerToken, "wrong-csrf", "paper-payment-idempotency-0004",
      paperInput(originalAt, { paperReference: "PAPER-DAY-2026-004" }))).status).toBe(403);
    expect((await request(db, managerToken, csrfManager, "paper-payment-idempotency-0005",
      paperInput(originalAt, { paperReference: "PAPER-DAY-2026-005", receivedSatang: 24000 }))).status).toBe(422);
  });

  it("links an already settled canonical transaction without creating another bill or payment", async () => {
    const { db, sqlite, openedAt, originalAt, recordedAt } = database();
    seedExistingBill(sqlite, openedAt, originalAt, recordedAt);
    const response = await request(db, managerToken, csrfManager, "paper-payment-existing-link-01", paperInput(originalAt, {
      paperReference: "PAPER-LINK-2026-001", existingBillReference: "BILL-20261201-0801",
      totalSatang: 18500, receivedSatang: 18500, transactionReference: "BANK-EXISTING-2026-001",
    }));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      billId: "paper-existing-bill", paymentId: "paper-existing-payment", linkedExisting: true, created: true,
    });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bills").get()).toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payments").get()).toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_allocations").get()).toEqual({ count: 1 });

    const duplicate = await request(db, managerToken, csrfManager, "paper-payment-existing-link-02", paperInput(originalAt, {
      paperReference: "PAPER-LINK-2026-002", existingBillReference: "BILL-20261201-0801",
      totalSatang: 18500, receivedSatang: 18500, transactionReference: "BANK-EXISTING-2026-001",
    }));
    expect(duplicate.status).toBe(409);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payments").get()).toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM service_day_recoveries").get()).toEqual({ count: 1 });
  });

  it("does not link a different bank reference to a bill's existing payment", async () => {
    const { db, sqlite, openedAt, originalAt, recordedAt } = database();
    seedExistingBill(sqlite, openedAt, originalAt, recordedAt);
    const response = await request(db, managerToken, csrfManager, "paper-payment-reference-mismatch-01", paperInput(originalAt, {
      paperReference: "PAPER-LINK-MISMATCH-001", existingBillReference: "BILL-20261201-0801",
      totalSatang: 18500, receivedSatang: 18500, transactionReference: "BANK-TYPED-INCORRECT-001",
    }));
    expect(response.status).toBe(409);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM service_day_recoveries").get()).toEqual({ count: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payments WHERE bill_id='paper-existing-bill'").get()).toEqual({ count: 1 });
  });

  it("rejects an existing-bill recovery when its revision or zero-tip state changes before commit", async () => {
    const { db, sqlite, openedAt, originalAt, recordedAt } = database((database) => {
      database.prepare(`UPDATE bill_tips SET amount_satang=100,revision=revision+1,
        bill_revision=bill_revision+1,updated_by='dev-manager',updated_at=? WHERE bill_id='paper-existing-bill'`)
        .run(new Date().toISOString());
    });
    seedExistingBill(sqlite, openedAt, originalAt, recordedAt, false);
    const response = await request(db, managerToken, csrfManager, "paper-payment-existing-race-0001", paperInput(originalAt, {
      paperReference: "PAPER-LINK-RACE-001", existingBillReference: "BILL-20261201-0801",
      totalSatang: 18500, receivedSatang: 18500, transactionReference: "BANK-RACE-001",
    }));
    expect(response.status).toBe(409);
    expect(sqlite.prepare("SELECT revision,status FROM bills WHERE id='paper-existing-bill'").get())
      .toEqual({ revision: 2, status: "outstanding" });
    expect(sqlite.prepare("SELECT amount_satang FROM bill_tips WHERE bill_id='paper-existing-bill'").get())
      .toEqual({ amount_satang: 100 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payments WHERE bill_id='paper-existing-bill'").get()).toEqual({ count: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM service_day_recoveries").get()).toEqual({ count: 0 });
  });
});

describe("incorrect payment verification correction", () => {
  it("reverses only the payment ledger effect, preserves the original payment and receipt, and permits a replacement settlement", async () => {
    const { db, sqlite, openedAt, originalAt, recordedAt } = database();
    seedExistingBill(sqlite, openedAt, originalAt, recordedAt);
    issueExistingPaymentReceipt(sqlite, recordedAt);
    const beforeReceipt = sqlite.prepare(`SELECT snapshot_json AS snapshot, snapshot_sha256 AS hash, receipt_reference AS reference
      FROM bill_payment_receipts WHERE payment_id='paper-existing-payment'`).get();
    const body = { expectedRevision: 2, paymentId: "paper-existing-payment", reason: "Transfer evidence was not received",
      confirmIncorrectVerification: true };

    const denied = await reversePaymentRequest(db, staffToken, csrfStaff, "payment-reversal-unauthorized-01", body);
    expect(denied.status).toBe(403);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_reversals").get()).toEqual({ count: 0 });

    const first = await reversePaymentRequest(db, managerToken, csrfManager, "payment-reversal-correction-01", body);
    expect(first.status).toBe(201);
    expect(await first.json()).toMatchObject({ billId: "paper-existing-bill", status: "outstanding", revision: 3, created: true });
    expect(sqlite.prepare("SELECT status,revision,total_satang AS total FROM bills WHERE id='paper-existing-bill'").get())
      .toEqual({ status: "outstanding", revision: 3, total: 18500 });
    expect(sqlite.prepare("SELECT status,revision,received_amount_satang AS received FROM bill_payments WHERE id='paper-existing-payment'").get())
      .toEqual({ status: "verified", revision: 2, received: 18500 });
    expect(sqlite.prepare("SELECT operational_status AS status FROM dining_tables WHERE id='paper-existing-table'").get())
      .toEqual({ status: "paying" });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_refunds WHERE payment_id='paper-existing-payment'").get()).toEqual({ count: 0 });
    expect(sqlite.prepare(`SELECT reason,actor_id AS actor,amount_satang AS amount,tip_satang AS tip FROM bill_payment_reversals`)
      .get()).toEqual({ reason: "Transfer evidence was not received", actor: "dev-manager", amount: 18500, tip: 0 });
    expect(sqlite.prepare(`SELECT action,entity_type,entity_id,details_json FROM audit_events
      WHERE action='billing.payment.verification_reversed'`).get()).toMatchObject({
      action: "billing.payment.verification_reversed", entity_type: "payment", entity_id: "paper-existing-payment",
    });
    const auditDetails = JSON.parse((sqlite.prepare(`SELECT details_json AS details FROM audit_events
      WHERE action='billing.payment.verification_reversed'`).get() as { details: string }).details) as Record<string, unknown>;
    expect(auditDetails).toMatchObject({ correctionType: "ledger_verification_reversal_no_refund",
      paymentMethod: "bank_transfer", cashRefundRecorded: false });
    expect(sqlite.prepare(`SELECT snapshot_json AS snapshot,snapshot_sha256 AS hash,receipt_reference AS reference
      FROM bill_payment_receipts WHERE payment_id='paper-existing-payment'`).get()).toEqual(beforeReceipt);

    const replay = await reversePaymentRequest(db, managerToken, csrfManager, "payment-reversal-correction-01", body);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ status: "outstanding", revision: 3, created: false });
    expect((await reversePaymentRequest(db, managerToken, csrfManager, "payment-reversal-correction-01",
      { ...body, reason: "Different reason" })).status).toBe(409);
    expect((await reversePaymentRequest(db, managerToken, csrfManager, "payment-reversal-correction-02", body)).status).toBe(409);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_reversals").get()).toEqual({ count: 1 });

    const submitted = await worker.request("http://localhost/api/v1/staff/billing/paper-existing-bill/payments", {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${managerToken}`, "X-CSRF-Token": csrfManager,
        "Content-Type": "application/json", "Idempotency-Key": "payment-replacement-submit-01" },
      body: JSON.stringify({ method: "bank_transfer", claimedAmountSatang: 18500, transactionReference: "BANK-REPLACEMENT-001" }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(submitted.status).toBe(201);
    const { paymentId } = await submitted.json() as { paymentId: string };
    const verified = await worker.request(`http://localhost/api/v1/staff/payments/${paymentId}/verify`, {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${managerToken}`, "X-CSRF-Token": csrfManager,
        "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, portionId: "portion-paper-existing-bill", amountSatang: 18500,
        tipSatang: 0, receivedAmountSatang: 18500 }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(verified.status).toBe(200);
    expect(sqlite.prepare("SELECT status,revision FROM bills WHERE id='paper-existing-bill'").get()).toEqual({ status: "settled", revision: 4 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_receipts WHERE bill_id='paper-existing-bill'").get()).toEqual({ count: 2 });
    expect(sqlite.prepare(`SELECT snapshot_json AS snapshot,snapshot_sha256 AS hash,receipt_reference AS reference
      FROM bill_payment_receipts WHERE payment_id='paper-existing-payment'`).get()).toEqual(beforeReceipt);
  });

  it("serializes concurrent attempts to reverse the same verified payment", async () => {
    const { db, sqlite, openedAt, originalAt, recordedAt } = database();
    seedExistingBill(sqlite, openedAt, originalAt, recordedAt);
    const body = { expectedRevision: 2, paymentId: "paper-existing-payment", reason: "Duplicate review race",
      confirmIncorrectVerification: true };
    const responses = await Promise.all([
      reversePaymentRequest(db, managerToken, csrfManager, "payment-reversal-race-a-0001", body),
      reversePaymentRequest(db, managerToken, csrfManager, "payment-reversal-race-b-0001", body),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_reversals").get()).toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT status,revision FROM bills WHERE id='paper-existing-bill'").get())
      .toEqual({ status: "outstanding", revision: 3 });
  });

  it("supports a falsely verified cash payment as a no-refund ledger correction", async () => {
    const { db, sqlite, openedAt, originalAt, recordedAt } = database();
    seedExistingBill(sqlite, openedAt, originalAt, recordedAt, true, "cash");
    issueExistingPaymentReceipt(sqlite, recordedAt, "cash");
    const beforeReceipt = sqlite.prepare(`SELECT snapshot_json AS snapshot,snapshot_sha256 AS hash,receipt_reference AS reference
      FROM bill_payment_receipts WHERE payment_id='paper-existing-payment'`).get();
    const response = await reversePaymentRequest(db, managerToken, csrfManager, "payment-reversal-cash-01", {
      expectedRevision: 2, paymentId: "paper-existing-payment", reason: "Cash verification was entered in error",
      confirmIncorrectVerification: true,
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ status: "outstanding", revision: 3, created: true });
    expect(sqlite.prepare("SELECT method,status,received_amount_satang AS received FROM bill_payments WHERE id='paper-existing-payment'").get())
      .toEqual({ method: "cash", status: "verified", received: 18500 });
    expect(sqlite.prepare("SELECT status,total_satang AS total FROM bills WHERE id='paper-existing-bill'").get())
      .toEqual({ status: "outstanding", total: 18500 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM bill_refunds WHERE payment_id='paper-existing-payment'").get()).toEqual({ count: 0 });
    expect(sqlite.prepare(`SELECT snapshot_json AS snapshot,snapshot_sha256 AS hash,receipt_reference AS reference
      FROM bill_payment_receipts WHERE payment_id='paper-existing-payment'`).get()).toEqual(beforeReceipt);
    const auditDetails = JSON.parse((sqlite.prepare(`SELECT details_json AS details FROM audit_events
      WHERE action='billing.payment.verification_reversed'`).get() as { details: string }).details) as Record<string, unknown>;
    expect(auditDetails).toMatchObject({ correctionType: "ledger_verification_reversal_no_refund",
      paymentMethod: "cash", cashRefundRecorded: false });
  });
});
