import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const migrationsPath = join(process.cwd(), "migrations");
const migrationFiles = readdirSync(migrationsPath).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
const databases: DatabaseSync[] = [];
const timestamp = "2026-12-03T00:00:00.000Z";

function database(through0086 = false) {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys = ON");
  for (const file of migrationFiles) {
    if (through0086 && file.startsWith("0087_")) break;
    db.exec(readFileSync(join(migrationsPath, file), "utf8"));
  }
  return db;
}

function seedOwner(db: DatabaseSync) {
  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at)
    VALUES ('scope-owner', 'scope-owner@example.test', 'Scope Owner', 'owner', 'active', 'development', ?, ?)`)
    .run(timestamp, timestamp);
}

function seedServiceDay(db: DatabaseSync, id = "synthetic-day", isSynthetic: 0 | 1 = 1) {
  db.prepare(`INSERT INTO service_days
    (id, business_date, status, revision, is_synthetic, opened_by, opened_at, last_operation_id, created_at, updated_at)
    VALUES (?, '2026-12-03', 'open', 1, ?, 'scope-owner', ?, ?, ?, ?)`)
    .run(id, isSynthetic, timestamp, `open-${id}`, timestamp, timestamp);
}

function scopeGuardDatabase() {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec(`
    CREATE TABLE service_days (id TEXT PRIMARY KEY, business_date TEXT, is_synthetic INTEGER);
    CREATE TABLE service_day_attributions (
      id TEXT PRIMARY KEY, service_day_id TEXT, event_type TEXT, entity_id TEXT,
      occurred_at TEXT, is_synthetic INTEGER, UNIQUE(event_type, entity_id)
    );
    CREATE TABLE dining_sessions (id TEXT PRIMARY KEY, is_synthetic INTEGER);
    CREATE TABLE orders (id TEXT PRIMARY KEY, session_id TEXT, is_synthetic INTEGER);
    CREATE TABLE order_items (id TEXT PRIMARY KEY, order_id TEXT, is_synthetic INTEGER);
    CREATE TABLE bills (id TEXT PRIMARY KEY, session_id TEXT, is_synthetic INTEGER);
    CREATE TABLE bill_payments (id TEXT PRIMARY KEY, bill_id TEXT);
    CREATE TABLE bill_lines (source_order_item_id TEXT PRIMARY KEY, bill_id TEXT);
  `);
  db.exec(readFileSync(join(migrationsPath, "0087_financial_scope_link_guards.sql"), "utf8"));
  return db;
}

afterAll(() => { for (const db of databases.splice(0)) db.close(); });

describe("financial provenance scope guards", () => {
  it("replays fresh and upgrade paths and preserves historical service-day evidence", () => {
    const fresh = database();
    expect(fresh.prepare("PRAGMA foreign_key_check").all()).toEqual([]);

    const upgrade = database(true);
    seedOwner(upgrade);
    seedServiceDay(upgrade);
    upgrade.prepare(`INSERT INTO service_day_attributions
      (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
      VALUES ('historical-order-event', 'synthetic-day', 'order.submitted', 'historical-order', ?, 1)`)
      .run(timestamp);
    upgrade.exec(readFileSync(join(migrationsPath, "0087_financial_scope_link_guards.sql"), "utf8"));
    expect(upgrade.prepare("SELECT service_day_id, event_type, entity_id FROM service_day_attributions").get())
      .toEqual({ service_day_id: "synthetic-day", event_type: "order.submitted", entity_id: "historical-order" });
    expect(upgrade.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(() => seedServiceDay(upgrade, "actual-day", 0)).toThrow(/invalid_service_day_open/);
  });

  it("allows only same-scope bill lines and service-day event links", () => {
    const db = scopeGuardDatabase();
    db.exec(`
      INSERT INTO service_days VALUES ('day-synthetic', '2026-12-03', 1), ('day-actual', '2026-12-03', 0);
      INSERT INTO orders VALUES ('order-synthetic', 'session-synthetic', 1),
        ('order-actual', 'session-actual', 0), ('order-cross-scope', 'session-synthetic', 0);
      INSERT INTO order_items VALUES ('item-synthetic', 'order-synthetic', 1),
        ('item-actual', 'order-actual', 0), ('item-cross-scope', 'order-cross-scope', 0);
      INSERT INTO bills VALUES ('bill-synthetic', 'session-synthetic', 1),
        ('bill-actual', 'session-actual', 0);
      INSERT INTO dining_sessions VALUES ('session-synthetic', 1), ('session-actual', 0);
      INSERT INTO bill_payments VALUES ('payment-synthetic', 'bill-synthetic'), ('payment-actual', 'bill-actual');
    `);

    db.prepare("INSERT INTO bill_lines VALUES ('item-synthetic', 'bill-synthetic')").run();
    db.prepare("INSERT INTO bill_lines VALUES ('item-actual', 'bill-actual')").run();
    expect(() => db.prepare("INSERT INTO bill_lines VALUES ('item-cross-scope', 'bill-synthetic')").run())
      .toThrow(/bill_line_provenance_mismatch/);

    db.prepare(`INSERT INTO service_day_attributions VALUES
      ('attr-synthetic', 'day-synthetic', 'order.submitted', 'order-synthetic', ?, 1)`)
      .run(timestamp);
    db.prepare(`INSERT INTO service_day_attributions VALUES
      ('attr-actual', 'day-actual', 'order.submitted', 'order-actual', ?, 0)`)
      .run(timestamp);
    expect(() => db.prepare(`INSERT INTO service_day_attributions VALUES
      ('attr-cross-scope', 'day-synthetic', 'order.submitted', 'order-actual', ?, 1)`)
      .run(timestamp)).toThrow(/service_day_attribution_provenance_mismatch/);
    expect(() => db.prepare("UPDATE service_day_attributions SET occurred_at = 'changed' WHERE id = 'attr-synthetic'").run())
      .toThrow(/immutable_service_day_attribution/);
    expect(() => db.prepare("DELETE FROM service_day_attributions WHERE id = 'attr-synthetic'").run())
      .toThrow(/immutable_service_day_attribution/);
  });
});
