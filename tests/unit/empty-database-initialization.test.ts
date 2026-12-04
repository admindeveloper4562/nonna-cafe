import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { join, resolve } from "node:path";

const migrationDirectory = resolve(process.cwd(), "migrations");
const databases: DatabaseSync[] = [];
const restaurantTables = [
  "users",
  "sessions",
  "audit_events",
  "content_page_revisions",
  "pages",
  "page_publications",
  "media_asset_records",
  "menu_categories",
  "menu_items",
  "reservation_requests",
  "employee_records",
  "dining_sessions",
  "orders",
  "bills",
  "bill_payments",
  "service_days",
  "private_events",
];

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("empty database initialization", () => {
  it("replays numbered schema migrations without inserting restaurant or synthetic fixture records", () => {
    const database = new DatabaseSync(":memory:");
    databases.push(database);
    database.exec("PRAGMA foreign_keys = ON");

    const migrations = readdirSync(migrationDirectory)
      .filter((file) => /^\d{4}_.+\.sql$/.test(file))
      .sort();
    expect(migrations.length).toBeGreaterThan(0);

    for (const migration of migrations) {
      database.exec(readFileSync(join(migrationDirectory, migration), "utf8"));
    }

    const tables = new Set(database.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    ).all().map((row) => (row as { name: string }).name));

    for (const table of restaurantTables) {
      expect(tables.has(table), `${table} is part of the initialized schema`).toBe(true);
      const count = database.prepare(`SELECT count(*) AS count FROM "${table}"`).get() as { count: number };
      expect(count.count, `${table} must remain empty without setup data`).toBe(0);
    }
    expect(database.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(database.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });
  });
});
