import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BillDiscountInputSchema, BillSplitInputSchema } from "../../packages/contracts/src/billing";
import { calculateBillDiscount } from "../../src/modules/bill-adjustment";
import { buildBillPortions } from "../../src/modules/bill-split";

const databases: DatabaseSync[] = [];
function database() {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE bills (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL, bill_reference TEXT NOT NULL, status TEXT NOT NULL,
      revision INTEGER NOT NULL, portion_revision INTEGER NOT NULL, subtotal_satang INTEGER NOT NULL,
      discount_satang INTEGER NOT NULL, total_satang INTEGER NOT NULL, currency TEXT NOT NULL,
      is_synthetic INTEGER NOT NULL, idempotency_key TEXT NOT NULL, request_hash TEXT NOT NULL,
      requested_by TEXT NOT NULL, request_id TEXT NOT NULL, requested_at TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE bill_payments (id TEXT PRIMARY KEY, bill_id TEXT NOT NULL REFERENCES bills(id));
    CREATE TABLE bill_portion_sets (
      id TEXT PRIMARY KEY, bill_id TEXT NOT NULL REFERENCES bills(id), revision INTEGER NOT NULL,
      mode TEXT NOT NULL, base_bill_revision INTEGER NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL,
      UNIQUE(bill_id,revision)
    );
    CREATE TABLE bill_portions (
      id TEXT PRIMARY KEY, portion_set_id TEXT NOT NULL REFERENCES bill_portion_sets(id),
      position INTEGER NOT NULL, amount_satang INTEGER NOT NULL, label TEXT
    );
    CREATE TABLE bill_lines (source_order_item_id TEXT PRIMARY KEY, bill_id TEXT NOT NULL, quantity INTEGER NOT NULL);
    CREATE TABLE bill_portion_lines (
      id TEXT PRIMARY KEY, portion_id TEXT NOT NULL, source_order_item_id TEXT NOT NULL, quantity INTEGER NOT NULL
    );
    CREATE TABLE audit_events (
      id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL, request_id TEXT NOT NULL, occurred_at TEXT NOT NULL, details_json TEXT NOT NULL
    );
    CREATE TRIGGER bill_identity_guard BEFORE UPDATE OF id ON bills BEGIN SELECT RAISE(ABORT, 'old guard'); END;
    CREATE TRIGGER bill_revision_guard BEFORE UPDATE OF revision ON bills BEGIN SELECT RAISE(ABORT, 'old guard'); END;
    CREATE TRIGGER bill_portion_set_guard BEFORE INSERT ON bill_portion_sets BEGIN SELECT RAISE(ABORT, 'old guard'); END;
  `);
  db.exec(readFileSync(resolve(process.cwd(), "migrations/0042_audited_bill_discounts.sql"), "utf8"));
  db.prepare("INSERT INTO users(id) VALUES (?)").run("manager-1");
  db.prepare(`INSERT INTO bills(id,session_id,bill_reference,status,revision,portion_revision,subtotal_satang,
    discount_satang,total_satang,currency,is_synthetic,idempotency_key,request_hash,requested_by,request_id,
    requested_at,created_at,updated_at) VALUES ('bill-1','session-1','BILL-20261130-0001','outstanding',1,1,
    10000,0,10000,'THB',1,'request-key-00000001','${"a".repeat(64)}','manager-1','request-1',
    '2026-11-30T10:00:00.000Z','2026-11-30T10:00:00.000Z','2026-11-30T10:00:00.000Z')`).run();
  db.prepare(`INSERT INTO bill_portion_sets(id,bill_id,revision,mode,base_bill_revision,created_by,created_at)
    VALUES ('set-1','bill-1',1,'single',1,'manager-1','2026-11-30T10:00:00.000Z')`).run();
  db.prepare("INSERT INTO bill_portions(id,portion_set_id,position,amount_satang,label) VALUES ('portion-1','set-1',1,10000,NULL)").run();
  return db;
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("audited pre-payment bill discount", () => {
  it("conserves satang and leaves a positive payable balance", () => {
    expect(calculateBillDiscount({ discountBeforeSatang: 500, totalBeforeSatang: 10_000, amountSatang: 1_250 }))
      .toEqual({ discountAfterSatang: 1_750, totalAfterSatang: 8_750 });
    expect(() => calculateBillDiscount({ discountBeforeSatang: 0, totalBeforeSatang: 10_000, amountSatang: 10_000 }))
      .toThrow(/leave a payable bill balance/);
    expect(() => calculateBillDiscount({ discountBeforeSatang: 0, totalBeforeSatang: 10_000, amountSatang: 0 }))
      .toThrow(/leave a payable bill balance/);
  });

  it("validates the expected revision, positive amount and reason", () => {
    const valid = BillDiscountInputSchema.parse({ expectedRevision: 1, amountSatang: 250, reason: "Manager approved" });
    expect(valid.reason).toBe("Manager approved");
    expect(BillDiscountInputSchema.safeParse({ expectedRevision: 0, amountSatang: 250, reason: "reason" }).success).toBe(false);
    expect(BillDiscountInputSchema.safeParse({ expectedRevision: 1, amountSatang: 0, reason: "reason" }).success).toBe(false);
    expect(BillDiscountInputSchema.safeParse({ expectedRevision: 1, amountSatang: 250, reason: " " }).success).toBe(false);
  });

  it("commits a discounted bill, a new portion snapshot and immutable actor audit history", () => {
    const db = database();
    db.exec("BEGIN");
    db.prepare(`INSERT INTO bill_adjustments
      (id,bill_id,adjustment_type,amount_satang,discount_before_satang,discount_after_satang,
       total_before_satang,total_after_satang,bill_revision_before,bill_revision_after,
       portion_revision_before,portion_revision_after,idempotency_key,request_hash,reason,actor_id,request_id,created_at)
      VALUES ('adjustment-1','bill-1','discount',1500,0,1500,10000,8500,1,2,1,2,
       'discount-key-00001','${"b".repeat(64)}','Service recovery','manager-1','request-2','2026-11-30T10:05:00.000Z')`).run();
    db.prepare(`INSERT INTO bill_portion_sets(id,bill_id,revision,mode,base_bill_revision,created_by,created_at)
      VALUES ('set-2','bill-1',2,'single',1,'manager-1','2026-11-30T10:05:00.000Z')`).run();
    db.prepare("INSERT INTO bill_portions(id,portion_set_id,position,amount_satang,label) VALUES ('portion-2','set-2',1,8500,NULL)").run();
    db.prepare(`UPDATE bills SET discount_satang=1500,total_satang=8500,portion_revision=2,revision=2,
      updated_at='2026-11-30T10:05:00.000Z' WHERE id='bill-1' AND revision=1 AND portion_revision=1`).run();
    db.exec("COMMIT");
    expect(db.prepare("SELECT revision,portion_revision,discount_satang,total_satang FROM bills WHERE id='bill-1'").get())
      .toEqual({ revision: 2, portion_revision: 2, discount_satang: 1500, total_satang: 8500 });
    expect(db.prepare("SELECT amount_satang,reason,actor_id FROM bill_adjustments WHERE id='adjustment-1'").get())
      .toEqual({ amount_satang: 1500, reason: "Service recovery", actor_id: "manager-1" });
    expect(db.prepare("SELECT action,actor_id FROM audit_events WHERE entity_id='bill-1'").get())
      .toEqual({ action: "billing.bill.discounted", actor_id: "manager-1" });
    expect(db.prepare(`SELECT SUM(portion.amount_satang) AS portionTotal FROM bill_portion_sets set_row
      JOIN bill_portions portion ON portion.portion_set_id=set_row.id
      WHERE set_row.bill_id='bill-1' AND set_row.revision=(SELECT portion_revision FROM bills WHERE id='bill-1')`).get())
      .toEqual({ portionTotal: 8500 });
    const customSplit = BillSplitInputSchema.parse({ mode: "custom", expectedRevision: 2, amountsSatang: [3000, 5500] });
    expect(buildBillPortions(customSplit, [], 8500).map((portion) => portion.amountSatang)).toEqual([3000, 5500]);
    expect(() => db.prepare("UPDATE bill_adjustments SET reason='changed' WHERE id='adjustment-1'").run())
      .toThrow(/immutable_bill_adjustment/);
  });

  it("rejects unaudited bill-total changes, full discount, and discount after a payment exists", () => {
    const unaudited = database();
    expect(() => unaudited.prepare("UPDATE bills SET discount_satang=100,total_satang=9900,revision=2,portion_revision=2 WHERE id='bill-1'").run())
      .toThrow(/immutable_bill_snapshot|invalid_bill_revision/);
    expect(() => unaudited.prepare(`INSERT INTO bill_adjustments
      (id,bill_id,adjustment_type,amount_satang,discount_before_satang,discount_after_satang,total_before_satang,total_after_satang,
       bill_revision_before,bill_revision_after,portion_revision_before,portion_revision_after,idempotency_key,request_hash,reason,actor_id,request_id,created_at)
      VALUES ('full','bill-1','discount',10000,0,10000,10000,0,1,2,1,2,'discount-key-full01','${"c".repeat(64)}','Full discount','manager-1','request-3','2026-11-30T10:06:00.000Z')`).run())
      .toThrow();

    const paid = database();
    paid.prepare("INSERT INTO bill_payments(id,bill_id) VALUES ('payment-1','bill-1')").run();
    expect(() => paid.prepare(`INSERT INTO bill_adjustments
      (id,bill_id,adjustment_type,amount_satang,discount_before_satang,discount_after_satang,total_before_satang,total_after_satang,
       bill_revision_before,bill_revision_after,portion_revision_before,portion_revision_after,idempotency_key,request_hash,reason,actor_id,request_id,created_at)
      VALUES ('adjustment-2','bill-1','discount',500,0,500,10000,9500,1,2,1,2,'discount-key-paid01','${"d".repeat(64)}','Reason','manager-1','request-4','2026-11-30T10:07:00.000Z')`).run())
      .toThrow(/invalid_bill_adjustment/);
  });
});
