import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, expect, it } from "vitest";

const databases: DatabaseSync[] = [];

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

it("allows at most one bill portion allocation for a payment", () => {
  const database = new DatabaseSync(":memory:");
  databases.push(database);
  database.exec(`CREATE TABLE bill_payment_allocations (
    id TEXT PRIMARY KEY, payment_id TEXT NOT NULL, portion_id TEXT NOT NULL,
    amount_satang INTEGER NOT NULL, tip_satang INTEGER NOT NULL, created_at TEXT NOT NULL,
    UNIQUE (payment_id, portion_id)
  )`);
  database.exec(readFileSync(resolve(process.cwd(), "migrations/0049_single_payment_allocation.sql"), "utf8"));

  const insert = database.prepare(`INSERT INTO bill_payment_allocations
    (id, payment_id, portion_id, amount_satang, tip_satang, created_at) VALUES (?, ?, ?, 500, 0, ?)`);
  insert.run("allocation-1", "payment-1", "portion-1", "2026-11-30T00:00:00.000Z");
  expect(() => insert.run("allocation-2", "payment-1", "portion-2", "2026-11-30T00:00:01.000Z"))
    .toThrow(/UNIQUE constraint failed: bill_payment_allocations\.payment_id/);
  insert.run("allocation-3", "payment-2", "portion-2", "2026-11-30T00:00:02.000Z");
  expect(database.prepare("SELECT COUNT(*) AS count FROM bill_payment_allocations").get()).toMatchObject({ count: 2 });
});
