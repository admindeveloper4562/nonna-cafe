import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { PaymentReceiptSnapshotSchema } from "../../packages/contracts/src";

const databases: DatabaseSync[] = [];

function database() {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE orders (id TEXT PRIMARY KEY, session_id TEXT, status TEXT, is_synthetic INTEGER);
    CREATE TABLE order_items (id TEXT PRIMARY KEY, order_id TEXT, status TEXT, is_synthetic INTEGER);
    CREATE TABLE bills (
      id TEXT PRIMARY KEY, session_id TEXT, bill_reference TEXT, currency TEXT, subtotal_satang INTEGER,
      discount_satang INTEGER, total_satang INTEGER, is_synthetic INTEGER, portion_revision INTEGER
    );
    CREATE TABLE bill_lines (
      source_order_item_id TEXT PRIMARY KEY, bill_id TEXT, item_name_snapshot TEXT, locale TEXT,
      preparation_station TEXT, quantity INTEGER, unit_price_satang INTEGER, total_satang INTEGER,
      special_instructions TEXT, takeaway INTEGER, source_status TEXT, created_at TEXT
    );
    CREATE TABLE bill_payments (
      id TEXT PRIMARY KEY, bill_id TEXT, method TEXT, status TEXT, verified_by TEXT,
      received_amount_satang INTEGER, change_satang INTEGER
    );
    CREATE TABLE bill_portion_sets (id TEXT PRIMARY KEY, bill_id TEXT, revision INTEGER);
    CREATE TABLE bill_portions (id TEXT PRIMARY KEY, portion_set_id TEXT, position INTEGER);
    CREATE TABLE bill_payment_allocations (
      id TEXT PRIMARY KEY, payment_id TEXT, portion_id TEXT, amount_satang INTEGER, tip_satang INTEGER
    );
    CREATE TABLE audit_events (
      id TEXT PRIMARY KEY, actor_id TEXT, action TEXT, entity_type TEXT, entity_id TEXT,
      request_id TEXT, occurred_at TEXT, details_json TEXT
    );
  `);
  db.exec(readFileSync(resolve(process.cwd(), "migrations/0062_billing_receipt_snapshots.sql"), "utf8"));
  db.exec(readFileSync(resolve(process.cwd(), "migrations/0063_receipt_line_completeness.sql"), "utf8"));
  db.exec(`
    INSERT INTO users VALUES ('manager');
    INSERT INTO bills VALUES ('bill-1', 'session-1', 'BILL-20261202-0001', 'THB', 1, 0, 1, 1, 1);
    INSERT INTO bill_portion_sets VALUES ('portion-set-1', 'bill-1', 1);
    INSERT INTO bill_portions VALUES ('portion-1', 'portion-set-1', 1);
    INSERT INTO bill_payments VALUES ('payment-1', 'bill-1', 'bank_transfer', 'verified', 'manager', 1, 0);
    INSERT INTO bill_payment_allocations VALUES ('allocation-1', 'payment-1', 'portion-1', 1, 0);
  `);
  const addLine = db.prepare(`INSERT INTO bill_lines
    (source_order_item_id, bill_id, item_name_snapshot, locale, preparation_station, quantity,
     unit_price_satang, total_satang, special_instructions, takeaway, source_status, created_at)
    VALUES (?, 'bill-1', ?, 'th-TH', 'food', 1, ?, ?, '', 0, 'accepted', '2026-12-02T03:00:00.000Z')`);
  for (let index = 0; index < 200; index++) {
    const amount = index === 0 ? 1 : 0;
    addLine.run(`line-${String(index).padStart(3, "0")}`, snapshotLineName(index), amount, amount);
  }
  return db;
}

function snapshotLineName(index: number) {
  return `N${String(index).padStart(3, "0")}${"N".repeat(96)}`;
}

function makeSnapshot() {
  return PaymentReceiptSnapshotSchema.parse({
    schemaVersion: 1,
    documentType: "ordinary_receipt",
    isTaxDocument: false,
    timezone: "Asia/Bangkok",
    bill: { reference: "BILL-20261202-0001", currency: "THB", subtotalSatang: 1, discountSatang: 0, totalSatang: 1 },
    lines: Array.from({ length: 200 }, (_, index) => ({
      name: snapshotLineName(index), locale: "th-TH", quantity: 1,
      unitPriceSatang: index === 0 ? 1 : 0, totalSatang: index === 0 ? 1 : 0,
      optionChoices: [{ id: "o".repeat(40), name: "O".repeat(100), addPriceSatang: 0 }],
    })),
    payment: {
      method: "bank_transfer", billAmountSatang: 1, tipSatang: 0,
      receivedAmountSatang: 1, changeSatang: 0, portionPosition: 1,
    },
  });
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("immutable payment receipt storage", () => {
  it("keeps historical ordinary receipt snapshots readable without adding tax claims", () => {
    const historical = JSON.parse(JSON.stringify(makeSnapshot())) as Record<string, unknown>;
    delete historical.issuer;
    expect(PaymentReceiptSnapshotSchema.parse(historical)).toMatchObject({
      documentType: "ordinary_receipt", isTaxDocument: false,
      issuer: { displayNameTh: null, displayNameEn: null, addressTh: null, addressEn: null, paperWidthMm: null },
    });
  });

  it("accepts a complete contract-valid 200-line snapshot with a valid REC reference", () => {
    const db = database();
    const snapshotJson = JSON.stringify(makeSnapshot());
    expect(snapshotJson.length).toBeGreaterThan(70_573);
    expect(snapshotJson.length).toBeLessThanOrEqual(80_000);

    const issuedAt = "2026-12-02T03:00:00.000Z";
    const snapshotHash = createHash("sha256").update(snapshotJson).digest("hex");
    db.prepare("INSERT INTO bill_receipt_reference_sequences (receipt_date, last_number) VALUES ('20261202', 1)").run();
    db.prepare(`INSERT INTO bill_payment_receipts
      (id, payment_id, bill_id, receipt_date, receipt_reference, issued_at, snapshot_json,
       snapshot_sha256, issued_by, request_id, created_at)
      VALUES ('receipt-1', 'payment-1', 'bill-1', '20261202', 'REC-20261202-0001', ?, ?, ?, 'manager', 'request-1', ?)`)
      .run(issuedAt, snapshotJson, snapshotHash, issuedAt);

    expect(db.prepare("SELECT receipt_reference AS reference, length(snapshot_json) AS snapshotLength FROM bill_payment_receipts")
      .get()).toEqual({ reference: "REC-20261202-0001", snapshotLength: snapshotJson.length });
    expect(db.prepare("SELECT action FROM audit_events WHERE entity_type = 'payment_receipt'").get())
      .toEqual({ action: "billing.receipt.issued" });
  });

  it("rejects an incomplete receipt snapshot and a bill above the supported line limit", () => {
    const db = database();
    const issuedAt = "2026-12-02T03:00:00.000Z";
    const snapshot = makeSnapshot();
    const incompleteJson = JSON.stringify({ ...snapshot, lines: snapshot.lines.slice(1) });
    db.prepare("INSERT INTO bill_receipt_reference_sequences (receipt_date, last_number) VALUES ('20261202', 1)").run();
    expect(() => db.prepare(`INSERT INTO bill_payment_receipts
      (id, payment_id, bill_id, receipt_date, receipt_reference, issued_at, snapshot_json,
       snapshot_sha256, issued_by, request_id, created_at)
      VALUES ('incomplete', 'payment-1', 'bill-1', '20261202', 'REC-20261202-0001', ?, ?, ?, 'manager', 'request-1', ?)`)
      .run(issuedAt, incompleteJson, createHash("sha256").update(incompleteJson).digest("hex"), issuedAt))
      .toThrow(/bill_receipt_snapshot_incomplete/);

    db.prepare("INSERT INTO orders VALUES ('order-1', 'session-1', 'accepted', 0)").run();
    const insertItem = db.prepare("INSERT INTO order_items VALUES (?, 'order-1', 'accepted', 0)");
    for (let index = 0; index < 201; index++) insertItem.run(`source-${index}`);
    expect(() => db.prepare("INSERT INTO bills (id, session_id, subtotal_satang) VALUES ('too-many-lines', 'session-1', 1)").run())
      .toThrow(/bill_snapshot_exceeds_supported_line_limit/);
  });
});
