import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import { aggregateOrderStatus } from "../../src/modules/order-state";

const databases: DatabaseSync[] = [];

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values); }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(result.changes) } };
  }
}

function database(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec(`
    CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT NOT NULL, revision INTEGER NOT NULL, is_synthetic INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE order_items (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, status TEXT NOT NULL, is_synthetic INTEGER NOT NULL DEFAULT 1);
    INSERT INTO orders (id, status, revision) VALUES ('order-1', 'preparing', 1);
    INSERT INTO order_items (id, order_id, status) VALUES ('item-ready', 'order-1', 'ready');
    INSERT INTO order_items (id, order_id, status) VALUES ('item-preparing', 'order-1', 'preparing');
  `);
  return db;
}

afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

it("persists partial readiness while another food item is still preparing", async () => {
  const sqlite = database();
  const db = { prepare: (sql: string) => new SqliteStatement(sqlite, sql) } as unknown as D1Database;

  await aggregateOrderStatus(db, "order-1").run();
  expect(sqlite.prepare("SELECT status, revision FROM orders WHERE id = 'order-1'").get()).toEqual({
    status: "partially_ready",
    revision: 2,
  });

  await aggregateOrderStatus(db, "order-1").run();
  expect(sqlite.prepare("SELECT revision FROM orders WHERE id = 'order-1'").get()).toEqual({ revision: 2 });

  sqlite.prepare("UPDATE order_items SET status = 'ready' WHERE id = 'item-preparing'").run();
  await aggregateOrderStatus(db, "order-1").run();
  expect(sqlite.prepare("SELECT status, revision FROM orders WHERE id = 'order-1'").get()).toEqual({
    status: "ready",
    revision: 3,
  });
});

it("aggregates order state within the requested synthetic or actual provenance", async () => {
  const sqlite = database();
  sqlite.exec(`
    INSERT INTO orders VALUES ('actual-order', 'submitted', 1, 0), ('synthetic-order', 'submitted', 1, 1);
    INSERT INTO order_items VALUES
      ('actual-item-preparing', 'actual-order', 'preparing', 0),
      ('synthetic-item-ready', 'actual-order', 'ready', 1),
      ('synthetic-item-ready-only', 'synthetic-order', 'ready', 1),
      ('actual-item-preparing-only', 'synthetic-order', 'preparing', 0);
  `);
  const db = { prepare: (sql: string) => new SqliteStatement(sqlite, sql) } as unknown as D1Database;

  await aggregateOrderStatus(db, "actual-order", false).run();
  await aggregateOrderStatus(db, "synthetic-order", true).run();

  expect(sqlite.prepare("SELECT id, status FROM orders WHERE id IN ('actual-order', 'synthetic-order') ORDER BY id").all())
    .toEqual([{ id: "actual-order", status: "preparing" }, { id: "synthetic-order", status: "ready" }]);
});
