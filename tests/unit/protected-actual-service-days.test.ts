import { createHash } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import worker from "../../src/worker";
import { bangkokServiceDate } from "../../src/modules/service-days";

const migrationPath = join(process.cwd(), "migrations");
const databases: DatabaseSync[] = [];
const token = "protected-actual-service-day-token";
const csrf = "protected-actual-service-day-csrf-token";
const ownerId = "actual-owner";

class SQLiteD1Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SQLiteD1Statement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true as const, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function database(through = 88) {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys=ON");
  const migrations = readdirSync(migrationPath).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
  for (const migration of migrations) {
    if (Number(migration.slice(0, 4)) > through) continue;
    db.exec(readFileSync(join(migrationPath, migration), "utf8"));
  }
  return db;
}

function asD1(db: DatabaseSync): D1Database {
  return {
    prepare(sql: string) { return new SQLiteD1Statement(db, sql) as unknown as D1PreparedStatement; },
    async batch(statements: D1PreparedStatement[]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const statement of statements as unknown as SQLiteD1Statement[]) results.push(await statement.run());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
}

function hash(value: string) { return createHash("sha256").update(value).digest("hex"); }

function seedSyntheticUser(db: DatabaseSync) {
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES ('synthetic-manager', 'synthetic@example.test', 'Synthetic manager', 'manager', 'active', 'development', ?, ?, 1)`)
    .run(now, now);
}

async function seedProtectedOwner(db: DatabaseSync) {
  const now = new Date().toISOString();
  const email = "owner@example.test";
  const emailHash = hash(email);
  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES (?, ?, 'Protected owner', 'owner', 'active', 'development', ?, ?, 0)`)
    .run(ownerId, email, now, now);
  db.prepare(`INSERT INTO account_auth_credentials
    (user_id, password_salt, password_hash, password_iterations, verified_email_hash, email_verified_at, updated_at)
    VALUES (?, ?, ?, 100000, ?, ?, ?)`)
    .run(ownerId, "a".repeat(32), "b".repeat(64), emailHash, now, now);
  db.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES (?, 'email_password', 0, ?, ?)`)
    .run(ownerId, now, now);
  db.prepare("INSERT OR IGNORE INTO role_permissions (role, capability) VALUES ('owner', '*')").run();
  db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
    VALUES ('protected-actual-service-day-session', ?, ?, ?, ?, ?, 'email_password')`)
    .run(ownerId, hash(token), csrf, now, new Date(Date.now() + 60 * 60_000).toISOString());
  return now;
}

function syntheticServiceDay(db: DatabaseSync, businessDate: string, openedAt = new Date().toISOString()) {
  db.prepare(`INSERT INTO service_days
    (id, business_date, status, revision, is_synthetic, opened_by, opened_at, last_operation_id, created_at, updated_at)
    VALUES ('synthetic-day', ?, 'open', 1, 1, 'synthetic-manager', ?, 'synthetic-day-open', ?, ?)`)
    .run(businessDate, openedAt, openedAt, openedAt);
}

function request(db: DatabaseSync, path: string, options: {
  method?: string; body?: unknown; featureEnabled?: boolean; csrfToken?: string;
} = {}) {
  const method = options.method ?? "GET";
  const headers = new Headers({ Origin: "http://localhost", Cookie: `nonna_session=${token}` });
  if (method !== "GET") {
    headers.set("Content-Type", "application/json");
    headers.set("X-CSRF-Token", options.csrfToken ?? csrf);
  }
  const env = {
    APP_ENV: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    ...(options.featureEnabled === undefined ? {} : { PROTECTED_SERVICE_DAYS_ENABLED: String(options.featureEnabled) }),
    DB: asD1(db),
  };
  return worker.request(`http://localhost/api/v1${path}`, {
    method, headers, ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  }, env as never);
}

async function openActualDay(db: DatabaseSync) {
  const response = await request(db, "/protected/actual/service-days/open", { method: "POST", body: {}, featureEnabled: true });
  expect(response.status).toBe(201);
  return response.json() as Promise<{ synthetic: false; serviceDay: { id: string; businessDate: string; revision: number } }>;
}

function actualTableAndSession(db: DatabaseSync, now: string) {
  db.prepare(`INSERT INTO zones (id, prefix, name_th, name_en, capacity, active, is_synthetic, revision, created_at, updated_at)
    VALUES ('actual-zone', 'ACT', 'ทดสอบ', 'Test', 4, 1, 0, 1, ?, ?)`)
    .run(now, now);
  db.prepare(`INSERT INTO dining_tables
    (id, zone_id, table_number, display_id, capacity, layout_x, layout_y, qr_locator, operational_status,
     revision, is_synthetic, created_at, updated_at)
    VALUES ('actual-table', 'actual-zone', 1, 'ACT-001', 4, 50, 50, ?, 'available', 1, 0, ?, ?)`)
    .run("0".repeat(48), now, now);
  db.prepare(`INSERT INTO dining_sessions (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
    VALUES ('actual-session', 'active', 2, 1, 0, ?, ?, 'actual-session-open')`)
    .run(ownerId, now);
  db.prepare(`INSERT INTO table_allocations
    (id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id)
    VALUES ('actual-allocation', 'actual-session', 'actual-table', 1, ?, ?, 0, 'actual-session-open')`)
    .run(ownerId, now);
  db.prepare("UPDATE dining_tables SET operational_status = 'occupied', revision = 2 WHERE id = 'actual-table'").run();
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

it("replays migration 0088 on fresh and upgraded schemas while preserving synthetic service-day history", async () => {
  const fresh = database();
  expect(fresh.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  expect(fresh.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('actual_service_days','actual_service_day_attributions') ORDER BY name").all())
    .toEqual([{ name: "actual_service_day_attributions" }, { name: "actual_service_days" }]);

  const upgrade = database(87);
  seedSyntheticUser(upgrade);
  const day = "2026-12-03";
  syntheticServiceDay(upgrade, day);
  upgrade.prepare(`INSERT INTO dining_sessions (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
    VALUES ('synthetic-session', 'active', 2, 1, 1, 'synthetic-manager', ?, 'synthetic-session-open')`)
    .run(new Date().toISOString());
  const attrBefore = upgrade.prepare("SELECT id, service_day_id, event_type, entity_id, is_synthetic FROM service_day_attributions").all();
  upgrade.exec(readFileSync(join(migrationPath, "0088_protected_actual_service_days.sql"), "utf8"));
  expect(upgrade.prepare("SELECT id, business_date, is_synthetic FROM service_days WHERE id='synthetic-day'").get())
    .toEqual({ id: "synthetic-day", business_date: day, is_synthetic: 1 });
  expect(upgrade.prepare("SELECT id, service_day_id, event_type, entity_id, is_synthetic FROM service_day_attributions").all()).toEqual(attrBefore);
  expect(upgrade.prepare("PRAGMA foreign_key_check").all()).toEqual([]);

  await seedProtectedOwner(upgrade);
  const actualId = "actual-upgrade-day";
  const now = new Date().toISOString();
  upgrade.prepare(`INSERT INTO actual_service_days
    (id, business_date, status, revision, opened_by, opened_at, last_operation_id, created_at, updated_at)
    VALUES (?, ?, 'open', 1, ?, ?, 'actual-upgrade-open', ?, ?)`)
    .run(actualId, day, ownerId, now, now, now);
  expect(upgrade.prepare("SELECT COUNT(*) AS count FROM service_days WHERE business_date=?").get(day))
    .toMatchObject({ count: 1 });
  expect(upgrade.prepare("SELECT COUNT(*) AS count FROM actual_service_days WHERE business_date=?").get(day))
    .toMatchObject({ count: 1 });
  expect(upgrade.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
});

it("keeps protected actual routes unavailable unless explicitly enabled", async () => {
  const db = database();
  await seedProtectedOwner(db);
  expect((await request(db, "/protected/actual/service-days/current")).status).toBe(404);
  expect((await request(db, "/protected/actual/service-days/open", { method: "POST", body: {}, featureEnabled: false })).status).toBe(404);
});

it("opens an actual service day beside the same-date synthetic day and rejects stale close replay", async () => {
  const db = database();
  seedSyntheticUser(db);
  await seedProtectedOwner(db);
  const date = bangkokServiceDate(new Date().toISOString());
  syntheticServiceDay(db, date);

  const opened = await openActualDay(db);
  expect(opened).toMatchObject({ synthetic: false, serviceDay: { businessDate: date, status: "open", revision: 1 } });
  expect(db.prepare("SELECT COUNT(*) AS count FROM service_days WHERE business_date=?").get(date)).toMatchObject({ count: 1 });
  expect(db.prepare("SELECT COUNT(*) AS count FROM actual_service_days WHERE business_date=?").get(date)).toMatchObject({ count: 1 });

  const first = await request(db, `/protected/actual/service-days/${opened.serviceDay.id}/close`, {
    method: "POST", body: { expectedRevision: 1 }, featureEnabled: true,
  });
  expect(first.status).toBe(200);
  expect(await first.json()).toMatchObject({ synthetic: false, serviceDay: { status: "closed", revision: 3 } });
  const auditsBeforeReplay = db.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE entity_id=?").get(opened.serviceDay.id);
  const replay = await request(db, `/protected/actual/service-days/${opened.serviceDay.id}/close`, {
    method: "POST", body: { expectedRevision: 1 }, featureEnabled: true,
  });
  expect(replay.status).toBe(409);
  expect(db.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE entity_id=?").get(opened.serviceDay.id)).toEqual(auditsBeforeReplay);
});

it("attributes actual sessions and orders only to actual days and isolates close blockers by scope", async () => {
  const db = database();
  seedSyntheticUser(db);
  const now = await seedProtectedOwner(db);
  const date = bangkokServiceDate(now);
  syntheticServiceDay(db, date, now);
  db.prepare(`INSERT INTO dining_sessions (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
    VALUES ('synthetic-session', 'active', 2, 1, 1, 'synthetic-manager', ?, 'synthetic-session-open')`).run(now);

  expect(() => db.prepare(`INSERT INTO dining_sessions
    (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
    VALUES ('actual-session-before-day', 'active', 2, 1, 0, ?, ?, 'actual-session-before-day-open')`).run(ownerId, now))
    .toThrow(/actual_service_day_required/);
  expect(() => db.prepare(`INSERT INTO orders
    (id, session_id, idempotency_key, request_hash, status, revision, total_satang, currency, locale,
     is_synthetic, created_at, entry_source, entered_by)
    VALUES ('actual-order-before-day', 'missing-session', 'actual-order-before-day-key', ?, 'building', 0, 0,
      'THB', 'th-TH', 0, ?, 'staff', ?)`)
    .run("d".repeat(64), now, ownerId)).toThrow(/actual_service_day_required/);

  const opened = await openActualDay(db);
  actualTableAndSession(db, now);
  const sessionAttribution = db.prepare(`SELECT service_day_id, event_type FROM actual_service_day_attributions
    WHERE entity_id='actual-session'`).get();
  expect(sessionAttribution).toEqual({ service_day_id: opened.serviceDay.id, event_type: "dining_session.opened" });

  db.prepare(`INSERT INTO orders
    (id, session_id, idempotency_key, request_hash, status, revision, total_satang, currency, locale,
     is_synthetic, created_at, entry_source, entered_by)
    VALUES ('actual-order', 'actual-session', 'actual-order-key-0001', ?, 'building', 0, 0, 'THB', 'th-TH', 0, ?, 'staff', ?)`)
    .run("c".repeat(64), now, ownerId);
  expect(db.prepare(`SELECT service_day_id, event_type FROM actual_service_day_attributions WHERE entity_id='actual-order'`).get())
    .toEqual({ service_day_id: opened.serviceDay.id, event_type: "order.submitted" });

  const activeBlocked = await request(db, `/protected/actual/service-days/${opened.serviceDay.id}/close`, {
    method: "POST", body: { expectedRevision: 1 }, featureEnabled: true,
  });
  expect(activeBlocked.status).toBe(409);
  expect(await (await request(db, "/protected/actual/service-days/current", { featureEnabled: true })).json())
    .toMatchObject({ blockers: { activeSessions: 1, unresolvedOrders: 1 } });

  db.prepare(`UPDATE dining_sessions SET status='closed', revision=2, closed_by=?, closed_at=?, last_operation_id='actual-session-close'
    WHERE id='actual-session'`).run(ownerId, now);
  expect((await request(db, `/protected/actual/service-days/${opened.serviceDay.id}/close`, {
    method: "POST", body: { expectedRevision: 1 }, featureEnabled: true,
  })).status).toBe(409);
  expect(await (await request(db, "/protected/actual/service-days/current", { featureEnabled: true })).json())
    .toMatchObject({ blockers: { activeSessions: 0, unresolvedOrders: 1 } });

  db.prepare(`UPDATE actual_service_days SET status='closing', revision=2, closing_started_by=?, closing_started_at=?,
    last_operation_id='actual-close-start', updated_at=? WHERE id=?`).run(ownerId, now, now, opened.serviceDay.id);
  expect(() => db.prepare(`UPDATE actual_service_days SET status='closed', revision=3, closed_by=?, closed_at=?,
    last_operation_id='actual-close-final', updated_at=? WHERE id=?`).run(ownerId, now, now, opened.serviceDay.id))
    .toThrow(/actual_service_day_has_unresolved_operations/);

  const crossScope = db.prepare(`INSERT INTO actual_service_day_attributions
    (id, service_day_id, event_type, entity_id, occurred_at)
    VALUES ('bad-provenance', ?, 'dining_session.opened', 'synthetic-session', ?)`);
  expect(() => crossScope.run(opened.serviceDay.id, now)).toThrow(/actual_service_day_attribution_provenance_mismatch/);
});

it("does not let synthetic active sessions block actual day closure", async () => {
  const db = database();
  seedSyntheticUser(db);
  const now = await seedProtectedOwner(db);
  syntheticServiceDay(db, bangkokServiceDate(now), now);
  const opened = await openActualDay(db);
  db.prepare(`INSERT INTO dining_sessions (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
    VALUES ('synthetic-active-session', 'active', 2, 1, 1, 'synthetic-manager', ?, 'synthetic-session-open')`).run(now);

  const closed = await request(db, `/protected/actual/service-days/${opened.serviceDay.id}/close`, {
    method: "POST", body: { expectedRevision: 1 }, featureEnabled: true,
  });
  expect(closed.status).toBe(200);
  expect(await closed.json()).toMatchObject({ serviceDay: { status: "closed" }, blockers: { activeSessions: 0, unresolvedOrders: 0 } });
  expect(db.prepare("SELECT status FROM service_days WHERE id='synthetic-day'").get()).toEqual({ status: "open" });
});
