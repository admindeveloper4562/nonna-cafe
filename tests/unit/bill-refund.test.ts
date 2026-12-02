import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { BillRefundInputSchema } from "../../packages/contracts/src/billing";
import { PaymentPolicySchema, RestaurantSettingsSchema } from "../../packages/contracts/src/settings";
import { calculateRefundStatus } from "../../src/modules/bill-refund";
import worker from "../../src/worker";

const databases: DatabaseSync[] = [];

function restaurantSettings(acceptedMethods: Array<"cash" | "bank_transfer" | "promptpay"> = []) {
  return RestaurantSettingsSchema.parse({
    displayNameTh: "ร้านทดสอบ", displayNameEn: "Test Café", phone: null, email: null,
    addressTh: "ที่อยู่ธุรกิจ", addressEn: "Business address", directionsUrl: null,
    openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "closed", opensAt: null, closesAt: null })),
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null }, enabledLanguages: ["th", "en"],
    orderingDeviceLimit: 20, reservationRequestsEnabled: false, paymentPolicy: PaymentPolicySchema.parse({
      acceptedMethods,
      destination: acceptedMethods.includes("bank_transfer") || acceptedMethods.includes("promptpay") ? {
        bankName: "Synthetic Bank", accountHolderName: "Synthetic Owner", accountNumber: "1234567890",
        promptPayIdentifier: acceptedMethods.includes("promptpay") ? "0812345678" : null,
        instructionsTh: null, instructionsEn: null,
      } : undefined,
      receipt: { displayNameTh: "ชื่อบนใบเสร็จ", displayNameEn: null, addressTh: null, addressEn: "Receipt address",
        paperWidthMm: 80, printerModel: null, manualFallbackEnabled: false, numberFormat: "REC-YYYYMMDD-XXXX" },
    }), emailNotificationsEnabled: false, lineNotificationsEnabled: false, privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  });
}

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

function database(includeVerifiedPayment = true) {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys=ON;");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,status TEXT,auth_provider TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,csrf_token TEXT,issued_at TEXT,expires_at TEXT,last_seen_at TEXT,revoked_at TEXT,auth_method TEXT);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY,user_id TEXT,employment_status TEXT,classification TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT,user_id TEXT,activated_at TEXT,pin_hash TEXT);
    CREATE TABLE role_permissions(role TEXT,capability TEXT,PRIMARY KEY(role,capability));
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,request_id TEXT,occurred_at TEXT,details_json TEXT);
    CREATE TABLE settings_revisions(id TEXT PRIMARY KEY,setting_key TEXT,revision INTEGER,value_json TEXT,state TEXT);
    CREATE TABLE zones(id TEXT PRIMARY KEY,prefix TEXT,name_th TEXT);
    CREATE TABLE dining_sessions(id TEXT PRIMARY KEY,is_synthetic INTEGER,status TEXT,last_operation_id TEXT,
      revision INTEGER,party_size INTEGER,opened_at TEXT);
    CREATE TABLE dining_tables(id TEXT PRIMARY KEY,zone_id TEXT,display_id TEXT,table_number INTEGER,
      operational_status TEXT,revision INTEGER,updated_at TEXT);
    CREATE TABLE table_allocations(id TEXT PRIMARY KEY,session_id TEXT,table_id TEXT,released_at TEXT,operation_id TEXT);
    CREATE TABLE bills(id TEXT PRIMARY KEY,session_id TEXT,bill_reference TEXT,status TEXT,revision INTEGER,portion_revision INTEGER,
      subtotal_satang INTEGER,discount_satang INTEGER,total_satang INTEGER,currency TEXT,is_synthetic INTEGER,
      idempotency_key TEXT,request_hash TEXT,requested_by TEXT,request_id TEXT,requested_at TEXT,created_at TEXT,updated_at TEXT);
    CREATE TABLE bill_payments(id TEXT PRIMARY KEY,bill_id TEXT,method TEXT,status TEXT,revision INTEGER,
      idempotency_key TEXT,request_hash TEXT,transaction_reference TEXT,claimed_amount_satang INTEGER,
      received_amount_satang INTEGER,change_satang INTEGER,submitted_by TEXT,verified_by TEXT,
      rejection_reason TEXT,created_at TEXT,verified_at TEXT,private_event_deposit_id TEXT);
    CREATE TABLE private_event_deposits(id TEXT PRIMARY KEY,private_event_id TEXT,received_amount_satang INTEGER,change_satang INTEGER);
    CREATE TABLE bill_portion_sets(id TEXT PRIMARY KEY,bill_id TEXT,revision INTEGER,mode TEXT,base_bill_revision INTEGER,created_by TEXT,created_at TEXT,UNIQUE(bill_id,revision));
    CREATE TABLE bill_portions(id TEXT PRIMARY KEY,portion_set_id TEXT,position INTEGER,amount_satang INTEGER,label TEXT,private_event_id TEXT);
    CREATE TABLE orders(id TEXT PRIMARY KEY,private_event_id TEXT);
    CREATE TABLE order_items(id TEXT PRIMARY KEY,order_id TEXT,option_snapshot_json TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE bill_lines(source_order_item_id TEXT PRIMARY KEY,bill_id TEXT,item_name_snapshot TEXT,locale TEXT,preparation_station TEXT,
      quantity INTEGER,unit_price_satang INTEGER,total_satang INTEGER,special_instructions TEXT,takeaway INTEGER,source_status TEXT,created_at TEXT);
    CREATE TABLE bill_portion_lines(id TEXT PRIMARY KEY,portion_id TEXT,source_order_item_id TEXT,quantity INTEGER,amount_satang INTEGER);
    CREATE TABLE bill_payment_allocations(id TEXT PRIMARY KEY,payment_id TEXT,portion_id TEXT,amount_satang INTEGER,tip_satang INTEGER,created_at TEXT);
    CREATE TABLE bill_tips(bill_id TEXT PRIMARY KEY,amount_satang INTEGER,revision INTEGER,bill_revision INTEGER,updated_by TEXT,updated_at TEXT);
    CREATE TABLE bill_reopen_requests(bill_id TEXT,status TEXT);
    CREATE TRIGGER bill_identity_guard BEFORE UPDATE OF id ON bills BEGIN SELECT RAISE(ABORT,'old identity guard'); END;
    CREATE TRIGGER bill_revision_guard BEFORE UPDATE OF revision ON bills BEGIN SELECT RAISE(ABORT,'old revision guard'); END;
    CREATE TRIGGER bill_portion_set_guard BEFORE INSERT ON bill_portion_sets BEGIN SELECT RAISE(ABORT,'old portion guard'); END;
    CREATE TRIGGER bill_payment_allocation_guard BEFORE INSERT ON bill_payment_allocations BEGIN SELECT RAISE(ABORT,'old allocation guard'); END;
    CREATE TRIGGER bill_payment_allocation_update_bill AFTER INSERT ON bill_payment_allocations BEGIN SELECT 1; END;
    CREATE TRIGGER bill_settled_tables_paid AFTER UPDATE OF status ON bills
      WHEN OLD.status <> 'settled' AND NEW.status = 'settled'
      BEGIN UPDATE dining_tables SET operational_status='paid',revision=revision+1,updated_at=NEW.updated_at WHERE id IN
        (SELECT table_id FROM table_allocations WHERE session_id=NEW.session_id AND released_at IS NULL) AND operational_status='paying'; END;
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0042_audited_bill_discounts.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0044_audited_bill_refunds.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0062_billing_receipt_snapshots.sql"), "utf8"));
  sqlite.exec(`CREATE TABLE bill_payment_reversals (id TEXT PRIMARY KEY,bill_id TEXT,payment_id TEXT,allocation_id TEXT,
    portion_id TEXT,amount_satang INTEGER,tip_satang INTEGER,reason TEXT,actor_id TEXT,created_at TEXT,
    bill_revision_before INTEGER,bill_revision_after INTEGER,status_before TEXT,status_after TEXT,
    idempotency_key TEXT,request_hash TEXT)`);

  const now = new Date().toISOString();
  const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  for (const [id, email, display, role] of [
    ["owner-1", "owner@example.test", "Owner", "owner"],
    ["manager-1", "manager@example.test", "Manager", "manager"],
    ["staff-1", "staff@example.test", "Staff", "staff"],
  ]) sqlite.prepare("INSERT INTO users VALUES (?,?,?,?,?,'development')").run(id, email, display, role, "active");
  sqlite.prepare("INSERT INTO role_permissions VALUES ('manager','billing:read'),('manager','payments:verify'),('manager','payments:submit'),('staff','billing:read')").run();
  const tokens = { manager: "refund-manager-token", staff: "refund-staff-token" };
  for (const [userId, token, csrf] of [["manager-1", tokens.manager, "csrf-manager"], ["staff-1", tokens.staff, "csrf-staff"]]) {
    sqlite.prepare(`INSERT INTO sessions VALUES (?,?,?,?,?,?,?,NULL,'development')`).run(
      `session-${userId}`, userId, createHash("sha256").update(token).digest("hex"), csrf, now, expiry, now,
    );
  }
  sqlite.prepare("INSERT INTO zones VALUES ('zone-1','T','Synthetic test zone')").run();
  sqlite.prepare("INSERT INTO dining_sessions VALUES ('session-1',1,'active','operation-1',1,1,?)").run(now);
  sqlite.prepare("INSERT INTO dining_tables VALUES ('table-1','zone-1','T1',1,'paying',1,?)").run(now);
  sqlite.prepare("INSERT INTO table_allocations VALUES ('table-allocation-1','session-1','table-1',NULL,'operation-1')").run();
  sqlite.prepare(`INSERT INTO bills VALUES ('bill-1','session-1','BILL-20261130-0001','outstanding',1,1,10000,0,10000,
    'THB',1,'bill-request-key-00001','${"a".repeat(64)}','manager-1','request-1',?,?,?)`).run(now, now, now);
  sqlite.prepare("INSERT INTO bill_portion_sets VALUES ('set-1','bill-1',1,'single',1,'manager-1',?)").run(now);
  sqlite.prepare("INSERT INTO bill_portions VALUES ('portion-1','set-1',1,10000,NULL,NULL)").run();
  sqlite.prepare("INSERT INTO bill_tips VALUES ('bill-1',0,1,1,'manager-1',?)").run(now);
  sqlite.prepare("INSERT INTO orders VALUES ('order-1',NULL)").run();
  sqlite.prepare("INSERT INTO order_items VALUES ('line-1','order-1','[]')").run();
  sqlite.prepare("INSERT INTO bill_lines VALUES ('line-1','bill-1','Synthetic dish','th-TH','food',1,10000,10000,'',0,'accepted',?)").run(now);
  if (includeVerifiedPayment) {
    sqlite.prepare(`INSERT INTO bill_payments VALUES ('payment-1','bill-1','cash','verified',2,'payment-key-00001','${"b".repeat(64)}',NULL,
      10000,10000,0,'staff-1','manager-1',NULL,?,?,NULL)`).run(now, now);
    sqlite.prepare("INSERT INTO bill_payment_allocations VALUES ('allocation-1','payment-1','portion-1',10000,0,?)").run(now);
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
  return { db, sqlite, tokens };
}

function publishPaymentPolicy(sqlite: DatabaseSync, revision: number, acceptedMethods: Array<"cash" | "bank_transfer" | "promptpay">,
  verifyTransfer = true) {
  const id = `profile-${revision}`;
  const now = new Date(Date.now() + revision * 1000).toISOString();
  const transfers = acceptedMethods.filter((method): method is "bank_transfer" | "promptpay" => method !== "cash").sort();
  sqlite.prepare("UPDATE settings_revisions SET state='archived' WHERE setting_key='restaurant_profile' AND state='published'").run();
  sqlite.prepare("INSERT INTO settings_revisions VALUES (?,?,?,?, 'published')")
    .run(id, "restaurant_profile", revision, JSON.stringify(restaurantSettings(acceptedMethods)));
  const audit = sqlite.prepare(`INSERT INTO audit_events
    (id,actor_id,action,entity_type,entity_id,request_id,occurred_at,details_json) VALUES (?,?,?,?,?,?,?,?)`);
  audit.run(`verified-${revision}`, "owner-1", "settings.restaurant_profile.verified", "setting", id,
    `request-${revision}`, now, JSON.stringify({ revision, basis: "owner_review", environment: "synthetic" }));
  audit.run(`published-${revision}`, "owner-1", "settings.restaurant.published", "setting", String(revision),
    `request-${revision}`, now, JSON.stringify({ revision }));
  if (transfers.length && verifyTransfer) audit.run(`destination-${revision}`, "owner-1", "settings.restaurant_profile.payment_destination.verified",
    "setting", id, `request-${revision}`, now, JSON.stringify({ revision, verifiedMethods: transfers, verification: "owner_attested_external_check" }));
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("audited manual bill refunds", () => {
  it("calculates conservative reopened status and validates bounded refund contracts", () => {
    expect(calculateRefundStatus({ totalSatang: 10000, tipTotalSatang: 500, paidSatang: 10000, tipPaidSatang: 500, amountSatang: 2500, tipSatang: 100 }))
      .toBe("partially_paid");
    expect(calculateRefundStatus({ totalSatang: 10000, tipTotalSatang: 0, paidSatang: 10000, tipPaidSatang: 0, amountSatang: 10000, tipSatang: 0 }))
      .toBe("outstanding");
    expect(() => calculateRefundStatus({ totalSatang: 10000, tipTotalSatang: 0, paidSatang: 10000, tipPaidSatang: 0, amountSatang: 10001, tipSatang: 0 }))
      .toThrow(/exceeds the verified balance/);
    expect(BillRefundInputSchema.safeParse({ expectedRevision: 1, paymentId: "payment-1", amountSatang: 1, method: "cash", reason: "Correction", confirmCompleted: true }).success).toBe(true);
    expect(BillRefundInputSchema.safeParse({ expectedRevision: 1, paymentId: "payment-1", amountSatang: 1, method: "cash", reason: "Correction", confirmCompleted: false }).success).toBe(false);
    expect(BillRefundInputSchema.safeParse({ expectedRevision: 1, paymentId: "payment-1", amountSatang: 1, method: "bank_transfer", reason: "Correction", confirmCompleted: true }).success).toBe(false);
  });

  it("snapshots published issuer details on ordinary receipts without tax claims", async () => {
    const { db, sqlite, tokens } = database(false);
    publishPaymentPolicy(sqlite, 1, ["cash"]);

    const submitted = await worker.request("http://localhost/api/v1/staff/billing/bill-1/payments", {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${tokens.manager}`, "X-CSRF-Token": "csrf-manager",
        "Content-Type": "application/json", "Idempotency-Key": "receipt-settings-pay-01" },
      body: JSON.stringify({ method: "cash", claimedAmountSatang: 10000, transactionReference: null }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(submitted.status).toBe(201);
    const pending = await submitted.json() as { paymentId: string };
    const verified = await worker.request(`http://localhost/api/v1/staff/payments/${pending.paymentId}/verify`, {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${tokens.manager}`, "X-CSRF-Token": "csrf-manager",
        "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, portionId: "portion-1", amountSatang: 10000, tipSatang: 0, receivedAmountSatang: 10000 }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(verified.status).toBe(200);

    const receiptUrl = `http://localhost/api/v1/staff/payments/${pending.paymentId}/receipt`;
    const receiptResponse = await worker.request(receiptUrl, { headers: { Cookie: `nonna_session=${tokens.manager}` } }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(receiptResponse.status).toBe(200);
    const issued = await receiptResponse.json() as { snapshot: { documentType: string; isTaxDocument: boolean; issuer: unknown } };
    expect(issued.snapshot).toMatchObject({
      documentType: "ordinary_receipt", isTaxDocument: false,
      issuer: { displayNameTh: "ชื่อบนใบเสร็จ", displayNameEn: "Test Café", addressTh: "ที่อยู่ธุรกิจ",
        addressEn: "Receipt address", paperWidthMm: 80 },
    });
    expect(issued.snapshot).not.toHaveProperty("tax");
    expect(issued.snapshot).not.toHaveProperty("issuer.taxpayerId");

    const changed = restaurantSettings();
    sqlite.prepare("INSERT INTO settings_revisions VALUES ('profile-2','restaurant_profile',2,?,'published')")
      .run(JSON.stringify({ ...changed, displayNameEn: "Changed Café" }));
    const retrieved = await worker.request(receiptUrl, { headers: { Cookie: `nonna_session=${tokens.manager}` } }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(await retrieved.json()).toEqual(issued);
  });

  it("propagates owner-published payment methods and preserves settled history across disable and re-enable", async () => {
    const { db, sqlite, tokens } = database(false);
    publishPaymentPolicy(sqlite, 1, ["cash", "bank_transfer"], false);
    const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never;
    const readMethods = async () => {
      const response = await worker.request("http://localhost/api/v1/staff/billing/sessions", {
        headers: { Cookie: `nonna_session=${tokens.manager}` },
      }, env);
      expect(response.status).toBe(200);
      return response.json() as Promise<{ acceptedPaymentMethods: Array<"cash" | "bank_transfer">; sessions: unknown[] }>;
    };
    const submitTransfer = (key: string) => worker.request("http://localhost/api/v1/staff/billing/bill-1/payments", {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${tokens.manager}`, "X-CSRF-Token": "csrf-manager",
        "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ method: "bank_transfer", claimedAmountSatang: 10000, transactionReference: `BANK-${key}` }),
    }, env);
    const unverifiedPolicy = await readMethods();
    expect(unverifiedPolicy.acceptedPaymentMethods).toEqual(["cash"]);
    expect(JSON.stringify(unverifiedPolicy)).not.toContain("Synthetic Bank");
    expect((await submitTransfer("unverified-transfer-0001")).status).toBe(422);

    publishPaymentPolicy(sqlite, 2, ["cash", "bank_transfer"]);
    expect((await readMethods()).acceptedPaymentMethods).toEqual(["cash", "bank_transfer"]);
    const pending = await submitTransfer("enabled-transfer-0002");
    expect(pending.status).toBe(201);
    const payment = await pending.json() as { paymentId: string };

    publishPaymentPolicy(sqlite, 3, ["cash"]);
    expect((await readMethods()).acceptedPaymentMethods).toEqual(["cash"]);
    expect((await submitTransfer("disabled-transfer-0003")).status).toBe(422);
    const disabledVerify = await worker.request(`http://localhost/api/v1/staff/payments/${payment.paymentId}/verify`, {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${tokens.manager}`, "X-CSRF-Token": "csrf-manager",
        "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, portionId: "portion-1", amountSatang: 10000, tipSatang: 0, receivedAmountSatang: 10000 }),
    }, env);
    expect(disabledVerify.status).toBe(409);
    expect(sqlite.prepare("SELECT status FROM bill_payments WHERE id = ?").get(payment.paymentId)).toEqual({ status: "pending" });

    publishPaymentPolicy(sqlite, 4, ["cash", "bank_transfer"]);
    expect((await readMethods()).acceptedPaymentMethods).toEqual(["cash", "bank_transfer"]);
    const verified = await worker.request(`http://localhost/api/v1/staff/payments/${payment.paymentId}/verify`, {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${tokens.manager}`, "X-CSRF-Token": "csrf-manager",
        "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, portionId: "portion-1", amountSatang: 10000, tipSatang: 0, receivedAmountSatang: 10000 }),
    }, env);
    expect(verified.status).toBe(200);
    const receiptUrl = `http://localhost/api/v1/staff/payments/${payment.paymentId}/receipt`;
    const beforeDisable = await worker.request(receiptUrl, { headers: { Cookie: `nonna_session=${tokens.manager}` } }, env);
    expect(beforeDisable.status).toBe(200);
    const historicalReceipt = await beforeDisable.json();

    publishPaymentPolicy(sqlite, 5, ["cash"]);
    expect((await readMethods()).acceptedPaymentMethods).toEqual(["cash"]);
    const afterDisable = await worker.request(receiptUrl, { headers: { Cookie: `nonna_session=${tokens.manager}` } }, env);
    expect(await afterDisable.json()).toEqual(historicalReceipt);
    expect(sqlite.prepare("SELECT status,method FROM bill_payments WHERE id = ?").get(payment.paymentId))
      .toEqual({ status: "verified", method: "bank_transfer" });
  });

  it("reopens a settled synthetic bill and table, preserves immutable payment history, and safely replays the same refund", async () => {
    const { db, sqlite, tokens } = database();
    const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db };
    const post = (token: string, csrf: string, key: string, body: unknown) => worker.request(
      "http://localhost/api/v1/staff/billing/bill-1/refunds",
      { method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${token}`, "X-CSRF-Token": csrf,
        "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(body) }, env as never,
    );
    expect(sqlite.prepare("SELECT status,revision FROM bills WHERE id='bill-1'").get()).toEqual({ status: "settled", revision: 2 });
    expect(sqlite.prepare("SELECT operational_status FROM dining_tables WHERE id='table-1'").get()).toEqual({ operational_status: "paid" });
    const request = { expectedRevision: 2, paymentId: "payment-1", amountSatang: 2500, method: "cash", reason: "Manager-approved correction", confirmCompleted: true };
    const first = await post(tokens.manager, "csrf-manager", "refund-request-00001", request);
    expect(first.status).toBe(201);
    expect(await first.json()).toMatchObject({ billId: "bill-1", status: "partially_paid", revision: 3, created: true });
    expect(sqlite.prepare("SELECT status,revision FROM bills WHERE id='bill-1'").get()).toEqual({ status: "partially_paid", revision: 3 });
    expect(sqlite.prepare("SELECT operational_status FROM dining_tables WHERE id='table-1'").get()).toEqual({ operational_status: "paying" });
    expect(sqlite.prepare("SELECT status,received_amount_satang FROM bill_payments WHERE id='payment-1'").get()).toEqual({ status: "verified", received_amount_satang: 10000 });
    expect(sqlite.prepare("SELECT amount_satang,reason,actor_id,status_before,status_after FROM bill_refunds").get())
      .toEqual({ amount_satang: 2500, reason: "Manager-approved correction", actor_id: "manager-1", status_before: "settled", status_after: "partially_paid" });
    expect(() => sqlite.prepare(`INSERT INTO bill_refunds
      (id,bill_id,payment_id,allocation_id,portion_id,amount_satang,tip_satang,method,transaction_reference,
       bill_revision_before,bill_revision_after,portion_revision,status_before,status_after,idempotency_key,request_hash,
       reason,actor_id,request_id,created_at)
      VALUES ('refund-overflow','bill-1','payment-1','allocation-1','portion-1',7501,0,'cash',NULL,
       3,4,1,'partially_paid','outstanding','overflow-refund-0001','${"c".repeat(64)}','Exceeds allocation','manager-1','request-overflow',?)`)
      .run(new Date().toISOString())).toThrow(/invalid_bill_refund/);
    expect(sqlite.prepare("SELECT revision,status FROM bills WHERE id='bill-1'").get()).toEqual({ revision: 3, status: "partially_paid" });
    expect(sqlite.prepare("SELECT action,actor_id FROM audit_events WHERE entity_id='bill-1' AND action='billing.bill.refunded'").get())
      .toEqual({ action: "billing.bill.refunded", actor_id: "manager-1" });
    expect(() => sqlite.prepare("UPDATE bill_refunds SET reason='rewritten' WHERE bill_id='bill-1'").run()).toThrow(/immutable_bill_refund/);
    expect(() => sqlite.prepare("DELETE FROM bill_refunds WHERE bill_id='bill-1'").run()).toThrow(/immutable_bill_refund/);

    const replay = await post(tokens.manager, "csrf-manager", "refund-request-00001", request);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ status: "partially_paid", revision: 3, created: false });
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM bill_refunds").get() as { count: number }).count).toBe(1);
    expect((await post(tokens.manager, "csrf-manager", "refund-request-00001", { ...request, amountSatang: 100 })).status).toBe(409);
    expect((await post(tokens.manager, "csrf-manager", "refund-stale-revision-01", { ...request, amountSatang: 100 })).status).toBe(409);
    expect((await post(tokens.manager, "csrf-manager", "refund-request-00002", { ...request, expectedRevision: 3, amountSatang: 8000 })).status).toBe(409);

    const detail = await worker.request("http://localhost/api/v1/staff/billing/bill-1", { headers: { Cookie: `nonna_session=${tokens.manager}` } }, env as never);
    expect(await detail.json()).toMatchObject({ bill: { status: "partially_paid", revision: 3, paidSatang: 7500, outstandingSatang: 2500 },
      refunds: [{ amountSatang: 2500, actorId: "manager-1", reason: "Manager-approved correction" }] });
    const staffDetail = await worker.request("http://localhost/api/v1/staff/billing/bill-1", { headers: { Cookie: `nonna_session=${tokens.staff}` } }, env as never);
    expect((await staffDetail.json() as { refunds: unknown[] }).refunds).toEqual([]);
    expect((await post(tokens.staff, "csrf-staff", "refund-request-00002", { ...request, expectedRevision: 3 })).status).toBe(403);

    const submitted = await worker.request("http://localhost/api/v1/staff/billing/bill-1/payments", {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${tokens.manager}`, "X-CSRF-Token": "csrf-manager",
        "Content-Type": "application/json", "Idempotency-Key": "replacement-payment-01" },
      body: JSON.stringify({ method: "cash", claimedAmountSatang: 2500, transactionReference: null }),
    }, env as never);
    expect(submitted.status).toBe(201);
    const pending = await submitted.json() as { paymentId: string };
    const pendingReceipt = await worker.request(`http://localhost/api/v1/staff/payments/${pending.paymentId}/receipt`, {
      headers: { Cookie: `nonna_session=${tokens.manager}` },
    }, env as never);
    expect(pendingReceipt.status).toBe(404);
    const verified = await worker.request(`http://localhost/api/v1/staff/payments/${pending.paymentId}/verify`, {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${tokens.manager}`, "X-CSRF-Token": "csrf-manager",
        "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, portionId: "portion-1", amountSatang: 2500, tipSatang: 0, receivedAmountSatang: 2500 }),
    }, env as never);
    expect(verified.status).toBe(200);
    const verifiedResult = await verified.json() as { receiptReference: string };
    expect(verifiedResult.receiptReference).toMatch(/^REC-\d{8}-0001$/);
    const receiptResponse = await worker.request(`http://localhost/api/v1/staff/payments/${pending.paymentId}/receipt`, {
      headers: { Cookie: `nonna_session=${tokens.manager}` },
    }, env as never);
    expect(receiptResponse.status).toBe(200);
    expect(await receiptResponse.json()).toMatchObject({
      receiptReference: verifiedResult.receiptReference,
      snapshot: {
        documentType: "ordinary_receipt", isTaxDocument: false, timezone: "Asia/Bangkok",
        bill: { reference: "BILL-20261130-0001", totalSatang: 10000 },
        lines: [{ name: "Synthetic dish", quantity: 1, totalSatang: 10000 }],
        payment: { method: "cash", billAmountSatang: 2500, receivedAmountSatang: 2500, changeSatang: 0 },
      },
    });
    const staffReceipt = await worker.request(`http://localhost/api/v1/staff/payments/${pending.paymentId}/receipt`, {
      headers: { Cookie: `nonna_session=${tokens.staff}` },
    }, env as never);
    expect(staffReceipt.status).toBe(200);
    const replayVerification = await worker.request(`http://localhost/api/v1/staff/payments/${pending.paymentId}/verify`, {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${tokens.manager}`, "X-CSRF-Token": "csrf-manager",
        "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 1, portionId: "portion-1", amountSatang: 2500, tipSatang: 0, receivedAmountSatang: 2500 }),
    }, env as never);
    expect(await replayVerification.json()).toMatchObject({ receiptReference: verifiedResult.receiptReference, created: false });
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM bill_payment_receipts").get() as { count: number }).count).toBe(1);
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='billing.receipt.issued'").get() as { count: number }).count).toBe(1);
    expect(() => sqlite.prepare("UPDATE bill_payment_receipts SET snapshot_json='{}'").run()).toThrow(/immutable_bill_payment_receipt/);
    expect(() => sqlite.prepare("DELETE FROM bill_payment_receipts").run()).toThrow(/immutable_bill_payment_receipt/);
    const billDetail = await worker.request("http://localhost/api/v1/staff/billing/bill-1", {
      headers: { Cookie: `nonna_session=${tokens.manager}` },
    }, env as never);
    expect((await billDetail.json() as { payments: Array<{ id: string; receiptReference: string | null }> }).payments)
      .toContainEqual(expect.objectContaining({ id: pending.paymentId, receiptReference: verifiedResult.receiptReference }));
    expect(sqlite.prepare("SELECT status,revision FROM bills WHERE id='bill-1'").get()).toEqual({ status: "settled", revision: 4 });
    expect(sqlite.prepare("SELECT operational_status FROM dining_tables WHERE id='table-1'").get()).toEqual({ operational_status: "paid" });
  });

  it("rejects refunds after the session closes and disallows direct ledger edits", async () => {
    const { db, sqlite, tokens } = database();
    sqlite.prepare("UPDATE dining_sessions SET status='closed' WHERE id='session-1'").run();
    const response = await worker.request("http://localhost/api/v1/staff/billing/bill-1/refunds", {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${tokens.manager}`, "X-CSRF-Token": "csrf-manager",
        "Content-Type": "application/json", "Idempotency-Key": "refund-request-00003" },
      body: JSON.stringify({ expectedRevision: 2, paymentId: "payment-1", amountSatang: 100, method: "cash", reason: "Correction", confirmCompleted: true }),
    }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as never);
    expect(response.status).toBe(409);
    expect((sqlite.prepare("SELECT COUNT(*) AS count FROM bill_refunds").get() as { count: number }).count).toBe(0);
  });
});
