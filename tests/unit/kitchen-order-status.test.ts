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
    CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT NOT NULL, revision INTEGER NOT NULL);
    CREATE TABLE order_items (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, status TEXT NOT NULL);
    INSERT INTO orders VALUES ('order-1', 'preparing', 1);
    INSERT INTO order_items VALUES ('item-ready', 'order-1', 'ready');
    INSERT INTO order_items VALUES ('item-preparing', 'order-1', 'preparing');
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
