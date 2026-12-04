import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { Hono } from "hono";
import type { RequestEnvironment } from "../../src/modules/auth";
import { resolveGuestTable } from "../../src/modules/guest-ordering";

const databases: DatabaseSync[] = [];

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
}

function requestFor(tableStatus: string, sessionStatus: string) {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec(`
    CREATE TABLE zones(id TEXT, name_th TEXT, active INTEGER, is_synthetic INTEGER);
    CREATE TABLE users(id TEXT PRIMARY KEY, is_synthetic INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE dining_tables(id TEXT, zone_id TEXT, display_id TEXT, qr_locator TEXT, is_synthetic INTEGER, operational_status TEXT);
    CREATE TABLE table_allocations(table_id TEXT, session_id TEXT, released_at TEXT, operation_id TEXT, is_synthetic INTEGER);
    CREATE TABLE dining_sessions(id TEXT, status TEXT, is_synthetic INTEGER, last_operation_id TEXT);
    CREATE TABLE settings_revisions(id TEXT PRIMARY KEY, setting_key TEXT, revision INTEGER, value_json TEXT, state TEXT,
      author_id TEXT, created_at TEXT);
    CREATE TABLE actual_service_days(id TEXT, status TEXT);
  `);
  sqlite.exec(`INSERT INTO zones VALUES ('zone-1','Synthetic',1,1);
    INSERT INTO dining_tables VALUES ('table-1','zone-1','T-1','${"a".repeat(48)}',1,'${tableStatus}');
    INSERT INTO dining_sessions VALUES ('session-1','${sessionStatus}',1,'operation-1');
    INSERT INTO table_allocations VALUES ('table-1','session-1',NULL,'operation-1',1);`);
  const db = { prepare: (sql: string) => new SqliteStatement(sqlite, sql) } as unknown as D1Database;
  const app = new Hono<RequestEnvironment>();
  app.use("*", async (context, next) => { context.set("requestId", "guest-ordering-test"); await next(); });
  app.post("/tables/:locator/resolve", resolveGuestTable);
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as unknown as Env;
  return app.request(`http://localhost/tables/${"a".repeat(48)}/resolve`, {
    method: "POST", headers: { Origin: "http://localhost" },
  }, env);
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("occupied-only guest QR resolution", () => {
  for (const status of ["available", "reserved", "paying", "paid", "needs_cleaning", "cleaning", "unavailable"]) {
    it(`does not resolve a ${status} table`, async () => {
      expect((await requestFor(status, "active")).status).toBe(404);
    });
  }

  it("does not resolve a closed session even if its table is still occupied", async () => {
    expect((await requestFor("occupied", "closed")).status).toBe(404);
  });
});
