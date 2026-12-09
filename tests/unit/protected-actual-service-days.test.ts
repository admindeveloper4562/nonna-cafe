import { createHash } from "node:crypto";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";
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
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly values: SQLInputValue[] = [],
    private readonly includeTriggerChanges = false,
    private readonly changeCounts?: Array<{ sql: string; changes: number }>,
  ) {}
  bind(...values: SQLInputValue[]) { return new SQLiteD1Statement(this.db, this.sql, values, this.includeTriggerChanges, this.changeCounts); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const before = this.includeTriggerChanges
      ? Number((this.db.prepare("SELECT total_changes() AS count").get() as { count: number }).count)
      : 0;
    const hasReturning = /\bRETURNING\b/i.test(this.sql);
    const statement = this.db.prepare(this.sql);
    const result = hasReturning ? statement.all(...this.values) : statement.run(...this.values);
    const after = this.includeTriggerChanges
      ? Number((this.db.prepare("SELECT total_changes() AS count").get() as { count: number }).count)
      : 0;
    const changes = this.includeTriggerChanges ? after - before
      : hasReturning ? (result as Record<string, unknown>[]).length : Number((result as { changes: number }).changes);
    this.changeCounts?.push({ sql: this.sql, changes });
    return {
      success: true as const,
      ...(hasReturning ? { results: result as Record<string, unknown>[] } : {}),
      meta: { changes, last_row_id: hasReturning ? 0 : Number((result as { lastInsertRowid: number }).lastInsertRowid ?? 0) },
    };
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

function asD1(db: DatabaseSync, includeTriggerChanges = false, changeCounts?: Array<{ sql: string; changes: number }>,
  beforeBatch?: () => void): D1Database {
  return {
    prepare(sql: string) { return new SQLiteD1Statement(db, sql, [], includeTriggerChanges, changeCounts) as unknown as D1PreparedStatement; },
    async batch(statements: D1PreparedStatement[]) {
      beforeBatch?.();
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
  db.prepare(`INSERT INTO settings_revisions
    (id, setting_key, revision, value_json, state, author_id, created_at, published_at)
    VALUES ('actual-operational-emergency', 'operational_emergency_suspension', 1,
      '{"suspendedModules":[],"reasonCode":null}', 'published', ?, ?, ?)`)
    .run(ownerId, now, now);
  return now;
}

function syntheticServiceDay(db: DatabaseSync, businessDate: string, openedAt = new Date().toISOString()) {
  db.prepare(`INSERT INTO service_days
    (id, business_date, status, revision, is_synthetic, opened_by, opened_at, last_operation_id, created_at, updated_at)
    VALUES ('synthetic-day', ?, 'open', 1, 1, 'synthetic-manager', ?, 'synthetic-day-open', ?, ?)`)
    .run(businessDate, openedAt, openedAt, openedAt);
}

function request(db: DatabaseSync, path: string, options: {
  method?: string; body?: unknown; featureEnabled?: boolean; csrfToken?: string; arrivalFeatureEnabled?: boolean; layoutFeatureEnabled?: boolean;
  includeTriggerChanges?: boolean; changeCounts?: Array<{ sql: string; changes: number }>; beforeBatch?: () => void;
} = {}) {
  const method = options.method ?? "GET";
  const headers = new Headers({ Origin: "http://localhost", Cookie: `nonna_session=${token}` });
  if (method !== "GET") {
    headers.set("Content-Type", "application/json");
    headers.set("X-CSRF-Token", options.csrfToken ?? csrf);
  }
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_CMS_ENABLED: "true", PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true",
    ...(options.featureEnabled === undefined ? {} : { PROTECTED_SERVICE_DAYS_ENABLED: String(options.featureEnabled) }),
    ...(options.arrivalFeatureEnabled === undefined ? {} : { PROTECTED_ACTUAL_ARRIVALS_ENABLED: String(options.arrivalFeatureEnabled) }),
    ...(options.arrivalFeatureEnabled === true ? { PROTECTED_ACTUAL_RESERVATIONS_ENABLED: "true" } : {}),
    PROTECTED_ZONE_LAYOUT_ENABLED: String(options.layoutFeatureEnabled ?? options.featureEnabled === true),
    DB: asD1(db, options.includeTriggerChanges, options.changeCounts, options.beforeBatch),
  };
  return worker.request(`http://localhost/api/v1${path}`, {
    method, headers, ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  }, options.featureEnabled === true || options.arrivalFeatureEnabled === true || options.layoutFeatureEnabled === true
    ? isolatedActualTestEnv(env) : env as never);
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

function actualReservation(db: DatabaseSync, now: string, businessDate: string) {
  const zoneId = "actual-arrival-zone";
  const tableId = "actual-arrival-table";
  const reservationId = "00000000-0000-4000-8000-000000008001";
  const startsAtUtc = new Date(`${businessDate}T19:00:00+07:00`).toISOString();
  const endsAtUtc = new Date(`${businessDate}T20:30:00+07:00`).toISOString();
  const weekday = new Date(`${businessDate}T12:00:00+07:00`).getUTCDay();
  db.prepare(`INSERT INTO zones (id, prefix, name_th, name_en, capacity, active, is_synthetic, revision, created_at, updated_at)
    VALUES (?, 'ACTARR', 'ทดสอบ', 'Arrival test', 4, 1, 0, 1, ?, ?)`).run(zoneId, now, now);
  db.prepare(`INSERT INTO dining_tables
    (id, zone_id, table_number, display_id, capacity, layout_x, layout_y, qr_locator, operational_status,
     revision, is_synthetic, created_at, updated_at)
    VALUES (?, ?, 1, 'ACTARR-001', 4, 50, 50, ?, 'available', 1, 0, ?, ?)`).run(tableId, zoneId, "1".repeat(48), now, now);
  db.prepare(`INSERT INTO reservation_service_windows (id, zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active, is_synthetic)
    VALUES ('actual-arrival-window', ?, ?, '19:00', '21:00', 90, 1, 0)`).run(zoneId, weekday);
  db.prepare(`INSERT INTO reservation_requests
    (id, public_reference, locale, business_date, requested_time_local, starts_at_utc, party_size,
     seating_preference, guest_name, contact_type, contact_value, special_request, consent_notice_version,
     status, revision, status_token_hash, status_token_expires_at, is_synthetic, created_at, updated_at)
    VALUES (?, 'NNA-TEST-ARRIVAL', 'en', ?, '19:00', ?, 2, ?, 'Arrival Guest', 'phone', '+66812345678', NULL,
      'privacy-v1', 'confirmed', 2, ?, ?, 0, ?, ?)`)
    .run(reservationId, businessDate, startsAtUtc, zoneId, hash("actual-arrival-status-token"),
      new Date(Date.now() + 24 * 60 * 60_000).toISOString(), now, now);
  db.prepare(`INSERT INTO reservation_allocations
    (id, reservation_id, zone_id, guest_count, starts_at_utc, ends_at_utc, allocated_by, allocated_at)
    VALUES ('actual-arrival-capacity', ?, ?, 2, ?, ?, ?, ?)`).run(reservationId, zoneId, startsAtUtc, endsAtUtc, ownerId, now);
  return { reservationId, tableId };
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

it("accepts a protected reservation arrival when D1 changes include the migration 0088 attribution trigger", async () => {
  const db = database();
  const now = await seedProtectedOwner(db);
  const opened = await openActualDay(db);
  const { reservationId, tableId } = actualReservation(db, now, opened.serviceDay.businessDate);
  const triggerInclusiveChanges: Array<{ sql: string; changes: number }> = [];

  const response = await request(db, `/staff/protected/reservations/${reservationId}/arrive`, {
    method: "POST",
    body: { expectedRevision: 2, tableIds: [tableId] },
    arrivalFeatureEnabled: true,
    includeTriggerChanges: true,
    changeCounts: triggerInclusiveChanges,
  });

  expect(response.status, await response.clone().text()).toBe(200);
  const result = await response.json() as { synthetic: false; status: string; diningSessionId: string };
  expect(result).toMatchObject({ synthetic: false, status: "arrived" });
  expect(triggerInclusiveChanges.find(({ sql }) => sql.includes("INSERT INTO dining_sessions"))?.changes).toBeGreaterThan(1);
  expect(db.prepare("SELECT id, reservation_id, is_synthetic FROM dining_sessions WHERE id=?").get(result.diningSessionId))
    .toEqual({ id: result.diningSessionId, reservation_id: reservationId, is_synthetic: 0 });
  expect(db.prepare(`SELECT service_day_id, event_type, entity_id FROM actual_service_day_attributions WHERE entity_id=?`)
    .get(result.diningSessionId)).toEqual({
      service_day_id: opened.serviceDay.id,
      event_type: "dining_session.opened",
      entity_id: result.diningSessionId,
    });
  expect(db.prepare("SELECT status FROM reservation_requests WHERE id=?").get(reservationId)).toEqual({ status: "arrived" });
  expect(db.prepare("SELECT operational_status FROM dining_tables WHERE id=?").get(tableId)).toEqual({ operational_status: "occupied" });
});

it("rejects a stale zone prefix before creating a permanent table identifier", async () => {
  const db = database();
  const now = await seedProtectedOwner(db);
  db.prepare(`INSERT INTO zones (id, prefix, name_th, name_en, capacity, active, is_synthetic, revision, created_at, updated_at)
    VALUES ('empty-zone', 'OLD', 'ทดสอบ', 'Test', 8, 1, 0, 1, ?, ?)`).run(now, now);
  const path = "/admin/protected/zones/empty-zone/tables";
  const options = { method: "POST", layoutFeatureEnabled: true, body: { tableNumber: 1, capacity: 4, layoutX: 30, layoutY: 60 } };
  const stale = await request(db, path, { ...options, beforeBatch: () => {
    db.exec("UPDATE zones SET prefix = 'NEW', revision = revision + 1 WHERE id = 'empty-zone'");
  } });
  expect(stale.status, await stale.clone().text()).toBe(409);
  expect(db.prepare("SELECT display_id FROM dining_tables WHERE zone_id = 'empty-zone'").all()).toEqual([]);
  const retry = await request(db, path, options);
  expect(retry.status, await retry.clone().text()).toBe(201);
  expect(await retry.json()).toMatchObject({ displayId: "NEW-1" });
});

it("rejects arrival without writes if another actual day opens before the reservation batch", async () => {
  const db = database();
  const now = await seedProtectedOwner(db);
  const { serviceDay } = await openActualDay(db);
  const { reservationId, tableId } = actualReservation(db, now, serviceDay.businessDate);
  const nextDate = new Date(Date.parse(serviceDay.businessDate) + 86_400_000).toISOString().slice(0, 10);

  const response = await request(db, `/staff/protected/reservations/${reservationId}/arrive`, {
    method: "POST", body: { expectedRevision: 2, tableIds: [tableId] }, arrivalFeatureEnabled: true,
    beforeBatch: () => {
      db.prepare(`UPDATE actual_service_days SET status = 'closing', revision = revision + 1,
        closing_started_by = ?, closing_started_at = ?, last_operation_id = 'race-closing' WHERE id = ?`)
        .run(ownerId, now, serviceDay.id);
      db.prepare(`UPDATE actual_service_days SET status = 'closed', revision = revision + 1,
        closed_by = ?, closed_at = ?, last_operation_id = 'race-closed' WHERE id = ?`)
        .run(ownerId, now, serviceDay.id);
      db.prepare(`INSERT INTO actual_service_days
        (id, business_date, status, revision, opened_by, opened_at, last_operation_id, created_at, updated_at)
        VALUES ('next-day', ?, 'open', 1, ?, ?, 'race-next-open', ?, ?)`).run(nextDate, ownerId, now, now, now);
    },
  });

  expect(response.status, await response.clone().text()).toBe(409);
  expect(db.prepare("SELECT id FROM actual_service_days WHERE status = 'open'").get()).toEqual({ id: "next-day" });
  expect(db.prepare("SELECT id FROM dining_sessions WHERE reservation_id = ?").get(reservationId)).toBeUndefined();
  expect(db.prepare("SELECT id FROM actual_service_day_attributions").all()).toEqual([]);
  expect(db.prepare("SELECT status, revision FROM reservation_requests WHERE id = ?").get(reservationId))
    .toEqual({ status: "confirmed", revision: 2 });
  expect(db.prepare("SELECT operational_status, revision FROM dining_tables WHERE id = ?").get(tableId))
    .toEqual({ operational_status: "available", revision: 1 });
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
