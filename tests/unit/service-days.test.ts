import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ServiceDayCloseInputSchema, ServiceDaySchema } from "../../packages/contracts/src/service-days";
import { bangkokServiceDate, getCloseBlockers } from "../../src/modules/service-days";

const databases: DatabaseSync[] = [];
function database() {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE role_permissions (role TEXT, capability TEXT, PRIMARY KEY(role, capability));
    CREATE TABLE audit_events (id TEXT PRIMARY KEY, actor_id TEXT, action TEXT, entity_type TEXT, entity_id TEXT, request_id TEXT, occurred_at TEXT, details_json TEXT);
    CREATE TABLE dining_sessions (id TEXT PRIMARY KEY, is_synthetic INTEGER, status TEXT, opened_at TEXT, closed_at TEXT);
    CREATE TABLE orders (id TEXT PRIMARY KEY, is_synthetic INTEGER, created_at TEXT);
    CREATE TABLE bills (id TEXT PRIMARY KEY, is_synthetic INTEGER, status TEXT, total_satang INTEGER, requested_at TEXT, updated_at TEXT);
    CREATE TABLE bill_tips (bill_id TEXT PRIMARY KEY REFERENCES bills(id), amount_satang INTEGER);
    CREATE TABLE bill_payments (id TEXT PRIMARY KEY, bill_id TEXT REFERENCES bills(id), status TEXT, received_amount_satang INTEGER, change_satang INTEGER, created_at TEXT, verified_at TEXT);
    CREATE TABLE bill_payment_allocations (id TEXT PRIMARY KEY, payment_id TEXT REFERENCES bill_payments(id), amount_satang INTEGER, tip_satang INTEGER);
  `);
  const migration = readFileSync(resolve(process.cwd(), "migrations/0041_service_days.sql"), "utf8");
  db.exec(migration);
  db.prepare("INSERT INTO users (id) VALUES (?)").run("manager-1");
  return db;
}

function d1(db: DatabaseSync): D1Database {
  return {
    prepare(sql: string) {
      let values: unknown[] = [];
      const statement = {
        bind(...next: unknown[]) { values = next; return statement; },
        async first<T>() { return (db.prepare(sql).get(...values as never[]) as T | undefined) ?? null; },
      };
      return statement;
    },
  } as unknown as D1Database;
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("service-day foundations", () => {
  it("derives the Bangkok date from an immutable UTC instant across midnight", () => {
    expect(bangkokServiceDate("2026-11-30T16:59:59.000Z")).toBe("2026-11-30");
    expect(bangkokServiceDate("2026-11-30T17:00:00.000Z")).toBe("2026-12-01");
  });

  it("attributes after-midnight events to the still-open day without changing their UTC time", () => {
    const db = database();
    db.prepare(`INSERT INTO service_days
      (id,business_date,status,revision,is_synthetic,opened_by,opened_at,last_operation_id,created_at,updated_at)
      VALUES ('day-1','2026-11-30','open',1,1,'manager-1','2026-11-30T05:00:00.000Z','open-1','2026-11-30T05:00:00.000Z','2026-11-30T05:00:00.000Z')`).run();
    db.prepare("INSERT INTO orders (id,is_synthetic,created_at) VALUES ('order-1',1,'2026-12-01T01:05:00.000Z')").run();
    const row = db.prepare("SELECT service_day_id, occurred_at FROM service_day_attributions WHERE entity_id='order-1'").get() as { service_day_id: string; occurred_at: string };
    expect(row).toEqual({ service_day_id: "day-1", occurred_at: "2026-12-01T01:05:00.000Z" });
  });

  it("blocks close until sessions, unsettled bills and payment reviews are resolved, then requires guarded transitions", () => {
    const db = database();
    db.prepare("INSERT INTO service_days (id,business_date,status,revision,is_synthetic,opened_by,opened_at,last_operation_id,created_at,updated_at) VALUES ('day-1','2026-11-30','open',1,1,'manager-1','2026-11-30T05:00:00.000Z','open-1','2026-11-30T05:00:00.000Z','2026-11-30T05:00:00.000Z')").run();
    db.prepare("INSERT INTO dining_sessions VALUES ('session-1',1,'active','2026-11-30T06:00:00.000Z',NULL)").run();
    db.prepare("INSERT INTO bills (id,is_synthetic,status,total_satang,requested_at,updated_at) VALUES ('bill-1',1,'outstanding',100,'2026-11-30T06:00:00.000Z','2026-11-30T06:00:00.000Z')").run();
    db.prepare("INSERT INTO bill_payments (id,bill_id,status,received_amount_satang,change_satang,created_at,verified_at) VALUES ('payment-1','bill-1','pending',NULL,0,'2026-11-30T06:00:00.000Z',NULL)").run();
    db.exec("BEGIN");
    db.prepare("UPDATE service_days SET status='closing',revision=2,closing_started_by='manager-1',closing_started_at='2026-11-30T07:00:00.000Z',last_operation_id='close-start',updated_at='2026-11-30T07:00:00.000Z' WHERE id='day-1'").run();
    expect(() => db.prepare("UPDATE service_days SET status='closed',revision=3,closed_by='manager-1',closed_at='2026-11-30T07:00:00.000Z',last_operation_id='close-final',updated_at='2026-11-30T07:00:00.000Z' WHERE id='day-1'").run()).toThrow(/service_day_has_unresolved_operations/);
    db.exec("ROLLBACK");
    expect((db.prepare("SELECT status,revision FROM service_days WHERE id='day-1'").get() as { status: string; revision: number })).toEqual({ status: "open", revision: 1 });
    db.prepare("UPDATE dining_sessions SET status='closed',closed_at='2026-11-30T07:01:00.000Z' WHERE id='session-1'").run();
    db.prepare("UPDATE bills SET status='settled' WHERE id='bill-1'").run();
    db.prepare("UPDATE bill_payments SET status='verified',received_amount_satang=100,verified_at='2026-11-30T07:01:00.000Z' WHERE id='payment-1'").run();
    db.prepare("UPDATE service_days SET status='closing',revision=2,closing_started_by='manager-1',closing_started_at='2026-11-30T07:02:00.000Z',last_operation_id='close-start',updated_at='2026-11-30T07:02:00.000Z' WHERE id='day-1'").run();
    db.prepare("UPDATE service_days SET status='closed',revision=3,closed_by='manager-1',closed_at='2026-11-30T07:02:00.000Z',last_operation_id='close-final',updated_at='2026-11-30T07:02:00.000Z' WHERE id='day-1'").run();
    expect((db.prepare("SELECT status,revision FROM service_days WHERE id='day-1'").get() as { status: string; revision: number })).toEqual({ status: "closed", revision: 3 });
    expect(() => db.prepare("UPDATE service_days SET status='open',revision=4,last_operation_id='reopen' WHERE id='day-1'").run()).toThrow(/invalid_service_day_transition/);
  });

  it("blocks service-day close for verified-payment and settled-bill allocation mismatches", async () => {
    const db = database();
    db.prepare("INSERT INTO bills (id,is_synthetic,status,total_satang,requested_at,updated_at) VALUES ('bill-1',1,'settled',100,'2026-11-30T06:00:00.000Z','2026-11-30T06:00:00.000Z')").run();
    db.prepare("INSERT INTO bill_tips (bill_id,amount_satang) VALUES ('bill-1',20)").run();
    db.prepare("INSERT INTO bill_payments (id,bill_id,status,received_amount_satang,change_satang,created_at,verified_at) VALUES ('payment-1','bill-1','verified',140,20,'2026-11-30T06:00:00.000Z','2026-11-30T06:01:00.000Z')").run();
    db.prepare("INSERT INTO bill_payment_allocations (id,payment_id,amount_satang,tip_satang) VALUES ('allocation-1','payment-1',100,20)").run();

    expect(await getCloseBlockers(d1(db))).toMatchObject({ financialReconciliationIssues: 0 });
    db.prepare("UPDATE bill_payments SET received_amount_satang=141 WHERE id='payment-1'").run();
    expect(await getCloseBlockers(d1(db))).toMatchObject({ financialReconciliationIssues: 1 });
    db.prepare("UPDATE bill_payments SET received_amount_satang=140 WHERE id='payment-1'").run();
    db.prepare("UPDATE bills SET total_satang=101 WHERE id='bill-1'").run();
    expect(await getCloseBlockers(d1(db))).toMatchObject({ financialReconciliationIssues: 1 });
    db.prepare("UPDATE bills SET total_satang=100 WHERE id='bill-1'").run();
    db.prepare("UPDATE bill_tips SET amount_satang=19 WHERE bill_id='bill-1'").run();
    expect(await getCloseBlockers(d1(db))).toMatchObject({ financialReconciliationIssues: 1 });
  });

  it("validates the close revision contract and service-day record shape", () => {
    expect(ServiceDayCloseInputSchema.safeParse({ expectedRevision: 0 }).success).toBe(false);
    expect(ServiceDayCloseInputSchema.safeParse({ expectedRevision: 1, closed: true }).success).toBe(false);
    expect(ServiceDaySchema.safeParse({
      id: "day-1", businessDate: "2026-11-30", status: "open", revision: 1,
      openedBy: "manager-1", openedAt: "2026-11-30T05:00:00.000Z",
      closingStartedBy: null, closingStartedAt: null, closedBy: null, closedAt: null,
    }).success).toBe(true);
  });
});
