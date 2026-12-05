import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { PrivateEventDepositCreateInputSchema, PrivateEventPreordersDraftInputSchema } from "../../packages/contracts/src";
import { privateEventsApi } from "../../src/modules/private-events";

const databases: DatabaseSync[] = [];
const managerToken = "private-event-manager-session-token";
const staffToken = "private-event-staff-session-token";
const ownerToken = "private-event-owner-session-token";
const csrf = "private-event-csrf-token";
const now = new Date().toISOString();
const reservationId = "00000000-0000-4000-8000-000000000501";

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values); }
  async first<T>() {
    try { return (this.db.prepare(this.sql).get(...this.values as never[]) as T | undefined) ?? null; }
    catch (error) { throw new Error(`${String(error)}; SQL: ${this.sql}`, { cause: error }); }
  }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values as never[]) as T[], success: true }; }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function createDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT, display_name TEXT, role TEXT, status TEXT, auth_provider TEXT, is_synthetic INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE sessions(id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), token_hash TEXT, csrf_token TEXT,
      issued_at TEXT, expires_at TEXT, revoked_at TEXT, last_seen_at TEXT, auth_method TEXT);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), classification TEXT, employment_status TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT PRIMARY KEY REFERENCES employee_records(id), activated_at TEXT, pin_hash TEXT);
    CREATE TABLE role_permissions(role TEXT, capability TEXT, PRIMARY KEY(role, capability));
    CREATE TABLE settings_revisions(id TEXT PRIMARY KEY, setting_key TEXT, revision INTEGER, value_json TEXT, state TEXT,
      author_id TEXT, created_at TEXT, published_at TEXT, UNIQUE(setting_key, revision));
    CREATE TABLE audit_events(id TEXT PRIMARY KEY, actor_id TEXT REFERENCES users(id), action TEXT, entity_type TEXT,
      entity_id TEXT, request_id TEXT, occurred_at TEXT, details_json TEXT);
    CREATE TABLE reservation_requests(id TEXT PRIMARY KEY, status TEXT, revision INTEGER, is_synthetic INTEGER,
      party_size INTEGER, business_date TEXT, requested_time_local TEXT, starts_at_utc TEXT, updated_at TEXT,
      guest_name TEXT, contact_value TEXT);
    CREATE TABLE reservation_allocations(id TEXT PRIMARY KEY, reservation_id TEXT REFERENCES reservation_requests(id),
      zone_id TEXT, released_at TEXT, release_reason TEXT, allocated_at TEXT);
    CREATE TABLE dining_sessions(id TEXT PRIMARY KEY, status TEXT, party_size INTEGER, revision INTEGER, is_synthetic INTEGER,
      opened_by TEXT REFERENCES users(id), opened_at TEXT, closed_by TEXT, closed_at TEXT, last_operation_id TEXT,
      reservation_id TEXT UNIQUE REFERENCES reservation_requests(id));
    CREATE TABLE menu_items(id TEXT PRIMARY KEY, is_synthetic INTEGER, archived_at TEXT, published_revision INTEGER);
    CREATE TABLE menu_categories(id TEXT PRIMARY KEY, is_synthetic INTEGER, active INTEGER, state TEXT, archived_at TEXT);
    CREATE TABLE menu_item_revisions(item_id TEXT, revision INTEGER, state TEXT, available INTEGER, sold_out INTEGER,
      category_id TEXT REFERENCES menu_categories(id), price_satang INTEGER, option_choices_json TEXT, preparation_station TEXT,
      PRIMARY KEY(item_id, revision));
    CREATE TABLE menu_translations(item_id TEXT, revision INTEGER, locale TEXT, state TEXT, name TEXT,
      PRIMARY KEY(item_id, revision, locale));
    CREATE TABLE preparation_station_controls(station TEXT, is_synthetic INTEGER, is_paused INTEGER);
    CREATE TABLE preparation_item_availability(menu_item_id TEXT, station TEXT, is_synthetic INTEGER, is_sold_out INTEGER);
    CREATE TABLE orders(id TEXT PRIMARY KEY, session_id TEXT, guest_device_session_id TEXT,
      entry_source TEXT NOT NULL DEFAULT 'guest', entered_by TEXT, idempotency_key TEXT NOT NULL UNIQUE,
      request_hash TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL, total_satang INTEGER NOT NULL,
      currency TEXT NOT NULL, locale TEXT NOT NULL, is_synthetic INTEGER NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE order_items(id TEXT PRIMARY KEY, order_id TEXT, menu_item_id TEXT, menu_revision INTEGER,
      item_name_snapshot TEXT, locale TEXT, preparation_station TEXT, unit_price_satang INTEGER,
      quantity INTEGER, line_total_satang INTEGER, special_instructions TEXT, takeaway INTEGER,
      option_snapshot_json TEXT, is_synthetic INTEGER, created_at TEXT);
    CREATE TABLE order_change_history(action TEXT, source_order_id TEXT, replacement_order_id TEXT, session_id TEXT);
    CREATE TABLE bills(id TEXT PRIMARY KEY, session_id TEXT, total_satang INTEGER);
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0055_private_events_and_preorders.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0057_private_event_deposit_policy.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0066_private_event_preorder_conversion.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0092_private_event_coordinator.sql"), "utf8"));
  let batchTail: Promise<void> = Promise.resolve();
  const db = {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      const previousBatch = batchTail;
      let release!: () => void;
      batchTail = new Promise<void>((resolve) => { release = resolve; });
      await previousBatch;
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const statement of statements as unknown as SqliteStatement[]) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      } finally {
        release();
      }
    },
  } as unknown as D1Database;

  const expiry = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
  sqlite.prepare("INSERT INTO users VALUES ('manager-1','manager@example.test','Synthetic Manager','manager','active','development',1)").run();
  sqlite.prepare("INSERT INTO users VALUES ('staff-1','staff@example.test','Synthetic Staff','staff','active','development',1)").run();
  sqlite.prepare("INSERT INTO users VALUES ('owner-1','owner@example.test','Synthetic Owner','owner','active','development',1)").run();
  for (const [id, userId, token] of [["manager-session", "manager-1", managerToken], ["staff-session", "staff-1", staffToken], ["owner-session", "owner-1", ownerToken]]) {
    sqlite.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'development')").run(id, userId, hash(token), csrf, now, expiry, now);
  }
  sqlite.prepare("INSERT INTO role_permissions VALUES ('manager','reservations:read'),('manager','reservations:write'),('staff','reservations:read'),('staff','reservations:write'),('owner','*')").run();
  sqlite.prepare(`INSERT INTO reservation_requests VALUES (?, 'confirmed', 2, 1, 3, '2026-12-01', '18:00',
      '2026-12-01T11:00:00.000Z', ?, 'Private guest contact', 'private-contact@example.test')`)
    .run(reservationId, now);
  sqlite.prepare("INSERT INTO reservation_allocations VALUES ('allocation-1', ?, 'zone-synthetic', NULL, NULL, ?)").run(reservationId, now);
  sqlite.prepare("INSERT INTO menu_categories VALUES ('category-1',1,1,'published',NULL)").run();
  sqlite.prepare("INSERT INTO menu_items VALUES ('item-noodle',1,NULL,1)").run();
  sqlite.prepare(`INSERT INTO menu_item_revisions
    (item_id,revision,state,available,sold_out,category_id,price_satang,option_choices_json,preparation_station)
    VALUES ('item-noodle',1,'published',1,0,'category-1',2200,'[]','food')`).run();
  sqlite.prepare("INSERT INTO menu_translations VALUES ('item-noodle',1,'th-TH','published','ก๋วยเตี๋ยวจำลอง')").run();
  sqlite.prepare("INSERT INTO menu_translations VALUES ('item-noodle',1,'en','published','Synthetic noodles')").run();

  const app = new Hono<{ Bindings: Env; Variables: { requestId: string } }>();
  app.use("*", async (context, next) => {
    context.set("requestId", "private-event-test");
    await next();
  });
  app.route("/api/v1", privateEventsApi);
  return { sqlite, db, app };
}

function hash(value: string) { return createHash("sha256").update(value).digest("hex"); }

let currentApp: Hono<{ Bindings: Env; Variables: { requestId: string } }>;
let currentDb: D1Database;
async function request(token: string, path: string, init: RequestInit = {}) {
  return currentApp.request(`http://localhost${path}`, {
    ...init,
    headers: {
      Origin: "http://localhost",
      Cookie: `nonna_session=${token}`,
      ...(init.method && init.method !== "GET" ? { "x-csrf-token": csrf, "content-type": "application/json" } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: currentDb } as unknown as Env);
}

afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

describe("private event reservation integration", () => {
  it("takes the deposit amount from its published policy and validates the tender reference", () => {
    expect(PrivateEventDepositCreateInputSchema.safeParse({ method: "cash" }).success).toBe(true);
    expect(PrivateEventDepositCreateInputSchema.safeParse({ method: "cash", amountSatang: 1000 }).success).toBe(false);
    expect(PrivateEventDepositCreateInputSchema.safeParse({ method: "bank_transfer" }).success).toBe(false);
    expect(PrivateEventDepositCreateInputSchema.safeParse({ method: "bank_transfer", transactionReference: "BANK-TEST-1" }).success).toBe(true);
    expect(PrivateEventDepositCreateInputSchema.safeParse({ method: "cash", transactionReference: "BANK-TEST-1" }).success).toBe(false);
  });

  it("keeps event and preorder records contact-free and non-financial through confirmed arrival", async () => {
    const fixture = createDatabase();
    currentApp = fixture.app;
    currentDb = fixture.db;
    fixture.sqlite.prepare("INSERT INTO reservation_allocations VALUES ('allocation-2', ?, 'zone-synthetic', NULL, NULL, ?)")
      .run(reservationId, new Date(Date.now() + 1_000).toISOString());
    expect(fixture.sqlite.prepare(`SELECT 1 AS found FROM sessions WHERE token_hash = ? AND expires_at > ?
      AND EXISTS (SELECT 1 FROM users WHERE users.id = sessions.user_id AND status = 'active' AND auth_provider = 'development')`)
      .get(hash(managerToken), new Date().toISOString())).toEqual({ found: 1 });
    const create = await request(managerToken, "/api/v1/admin/private-events", {
      method: "POST",
      body: JSON.stringify({ reservationId, expectedReservationRevision: 2, eventLabel: "Synthetic family gathering" }),
    });
    expect(create.status, await create.clone().text()).toBe(201);
    const event = await create.json() as { id: string; revision: number; preorderRevision: number; depositPolicyStatus: string };
    expect(event).toMatchObject({ id: expect.any(String), revision: 1, preorderRevision: 0, depositPolicyStatus: "unconfigured" });
    const duplicateEvent = await request(managerToken, "/api/v1/admin/private-events", {
      method: "POST",
      body: JSON.stringify({ reservationId, expectedReservationRevision: 2, eventLabel: "Duplicate event attempt" }),
    });
    expect(duplicateEvent.status).toBe(409);

    const draft = await request(managerToken, `/api/v1/admin/private-events/${event.id}/preorders`, {
      method: "PUT",
      body: JSON.stringify({ expectedRevision: 1, items: [{ itemId: "item-noodle", locale: "th-TH", quantity: 2 }] }),
    });
    expect(draft.status).toBe(200);
    expect(await draft.json()).toMatchObject({ event: { preorderStatus: "draft", preorderRevision: 1 }, items: [{ quantity: 2, menuRevision: 1 }] });
    const staleRetry = await request(managerToken, `/api/v1/admin/private-events/${event.id}/preorders`, {
      method: "PUT",
      body: JSON.stringify({ expectedRevision: 1, items: [{ itemId: "item-noodle", locale: "th-TH", quantity: 2 }] }),
    });
    expect(staleRetry.status).toBe(409);
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM private_event_preorders").get()).toEqual({ count: 1 });

    const approval = await request(managerToken, `/api/v1/admin/private-events/${event.id}/preorders/approve`, {
      method: "POST",
      body: JSON.stringify({ expectedRevision: 2 }),
    });
    expect(approval.status).toBe(200);
    expect(await approval.json()).toMatchObject({ event: { preorderStatus: "approved" } });

    const listed = await request(managerToken, "/api/v1/admin/private-events");
    const listText = await listed.text();
    expect(listText).not.toContain("Private guest contact");
    expect(listText).not.toContain("private-contact@example.test");
    expect(JSON.parse(listText)).toMatchObject({ events: [{ id: event.id, zoneId: "zone-synthetic" }] });
    expect((JSON.parse(listText) as { events: unknown[] }).events).toHaveLength(1);

    fixture.sqlite.exec("BEGIN IMMEDIATE");
    fixture.sqlite.prepare(`INSERT INTO dining_sessions
      (id,status,party_size,revision,is_synthetic,opened_by,opened_at,last_operation_id,reservation_id)
      VALUES ('00000000-0000-4000-8000-000000000503','active',3,1,1,'manager-1',?,'operation-arrival',?)`).run(now, reservationId);
    fixture.sqlite.prepare("UPDATE reservation_requests SET status='arrived', revision=revision+1, updated_at=? WHERE id=? AND status='confirmed'")
      .run(now, reservationId);
    fixture.sqlite.exec("COMMIT");

    const preorders = await request(managerToken, `/api/v1/admin/private-events/${event.id}/preorders`);
    expect(preorders.status).toBe(200);
    const arrivedPreorders = await preorders.json() as { event: { revision: number } };
    expect(arrivedPreorders).toMatchObject({
      event: { status: "arrived", diningSessionId: "00000000-0000-4000-8000-000000000503", preorderStatus: "pending_conversion" },
      conversionStatus: "pending_conversion",
      items: [{ itemName: "ก๋วยเตี๋ยวจำลอง", quantity: 2 }],
    });
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 0 });
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM bills").get()).toEqual({ count: 0 });
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM private_event_preorders").get()).toEqual({ count: 1 });
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM pragma_table_info('private_event_preorders') WHERE name LIKE '%price%' OR name LIKE '%amount%'").get()).toEqual({ count: 0 });

    expect(() => fixture.sqlite.prepare(`INSERT INTO dining_sessions
      (id,status,party_size,revision,is_synthetic,opened_by,opened_at,last_operation_id,reservation_id)
      VALUES ('00000000-0000-4000-8000-000000000504','active',3,1,1,'manager-1',?,'duplicate-arrival',?)`).run(now, reservationId)).toThrow();
    const persisted = fixture.sqlite.prepare("SELECT status, dining_session_id AS sessionId, preorder_status AS preorderStatus FROM private_events WHERE id = ?")
      .get(event.id) as { status: string; sessionId: string; preorderStatus: string };
    expect(persisted).toEqual({ status: "arrived", sessionId: "00000000-0000-4000-8000-000000000503", preorderStatus: "pending_conversion" });

    fixture.sqlite.prepare(`INSERT INTO menu_item_revisions
      (item_id,revision,state,available,sold_out,category_id,price_satang,option_choices_json,preparation_station)
      VALUES ('item-noodle',2,'published',1,0,'category-1',2350,'[]','food')`).run();
    fixture.sqlite.prepare("INSERT INTO menu_translations VALUES ('item-noodle',2,'th-TH','published','ก๋วยเตี๋ยวจำลองปรับปรุง')").run();
    fixture.sqlite.prepare("UPDATE menu_items SET published_revision = 2 WHERE id = 'item-noodle'").run();

    const review = await request(managerToken, `/api/v1/admin/private-events/${event.id}/preorders/convert`, {
      method: "POST", body: JSON.stringify({ expectedRevision: arrivedPreorders.event.revision }),
    });
    expect(review.status).toBe(200);
    expect(await review.json()).toMatchObject({
      event: { preorderStatus: "requires_review", preorderReviewReason: "menu_changed", preorderOrderId: null },
      conversionStatus: "manual_review_required",
    });
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 0 });

    const staffCannotConvert = await request(staffToken, `/api/v1/admin/private-events/${event.id}/preorders/convert`, {
      method: "POST", body: JSON.stringify({ expectedRevision: arrivedPreorders.event.revision + 1, acceptCurrentMenu: true }),
    });
    expect(staffCannotConvert.status).toBe(403);
    const conversion = await request(managerToken, `/api/v1/admin/private-events/${event.id}/preorders/convert`, {
      method: "POST", body: JSON.stringify({ expectedRevision: arrivedPreorders.event.revision + 1, acceptCurrentMenu: true }),
    });
    expect(conversion.status).toBe(200);
    const converted = await conversion.json() as { event: { preorderOrderId: string; revision: number } };
    expect(converted).toMatchObject({ event: { preorderStatus: "converted", preorderReviewReason: "menu_changed", preorderOrderTotalSatang: 4700 } });
    expect(fixture.sqlite.prepare(`SELECT entry_source AS entrySource, private_event_id AS privateEventId,
      guest_device_session_id AS guestDeviceSessionId, entered_by AS enteredBy, total_satang AS totalSatang
      FROM orders WHERE id = ?`).get(converted.event.preorderOrderId)).toEqual({
      entrySource: "event_preorder", privateEventId: event.id, guestDeviceSessionId: null, enteredBy: "manager-1", totalSatang: 4700,
    });
    expect(fixture.sqlite.prepare("SELECT menu_revision AS menuRevision, unit_price_satang AS unitPriceSatang FROM order_items WHERE order_id = ?")
      .get(converted.event.preorderOrderId)).toEqual({ menuRevision: 2, unitPriceSatang: 2350 });
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM bills").get()).toEqual({ count: 0 });

    const replay = await request(managerToken, `/api/v1/admin/private-events/${event.id}/preorders/convert`, {
      method: "POST", body: JSON.stringify({ expectedRevision: arrivedPreorders.event.revision + 1 }),
    });
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ event: { preorderStatus: "converted", preorderOrderId: converted.event.preorderOrderId } });
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 1 });
    expect(fixture.sqlite.prepare(`SELECT COUNT(*) AS count FROM audit_events
      WHERE action = 'private_event.preorders.converted' AND entity_id = ?`).get(event.id)).toEqual({ count: 1 });
  });

  it("assigns only active synthetic managers with revisioned, audited, contact-free visibility", async () => {
    const fixture = createDatabase();
    currentApp = fixture.app;
    currentDb = fixture.db;
    const created = await request(managerToken, "/api/v1/admin/private-events", {
      method: "POST", body: JSON.stringify({ reservationId, expectedReservationRevision: 2, eventLabel: "Synthetic coordinator test" }),
    });
    expect(created.status).toBe(201);
    const event = await created.json() as { id: string; revision: number };

    const coordinators = await request(managerToken, "/api/v1/admin/private-event-coordinators");
    const coordinatorText = await coordinators.text();
    expect(coordinators.status).toBe(200);
    expect(JSON.parse(coordinatorText)).toEqual({
      coordinators: [{ id: "manager-1", displayName: "Synthetic Manager" }], synthetic: true,
    });
    expect(coordinatorText).not.toContain("manager@example.test");

    const staffCannotAssign = await request(staffToken, `/api/v1/admin/private-events/${event.id}/coordinator`, {
      method: "PUT", body: JSON.stringify({ expectedRevision: 1, coordinatorUserId: "manager-1" }),
    });
    expect(staffCannotAssign.status).toBe(403);
    const staffCannotBeCoordinator = await request(ownerToken, `/api/v1/admin/private-events/${event.id}/coordinator`, {
      method: "PUT", body: JSON.stringify({ expectedRevision: 1, coordinatorUserId: "staff-1" }),
    });
    expect(staffCannotBeCoordinator.status).toBe(422);

    const assigned = await request(ownerToken, `/api/v1/admin/private-events/${event.id}/coordinator`, {
      method: "PUT", body: JSON.stringify({ expectedRevision: 1, coordinatorUserId: "manager-1" }),
    });
    expect(assigned.status).toBe(200);
    const assignedText = await assigned.text();
    expect(JSON.parse(assignedText)).toMatchObject({
      id: event.id, revision: 2, coordinatorUserId: "manager-1", coordinatorDisplayName: "Synthetic Manager",
    });
    expect(assignedText).not.toContain("manager@example.test");

    const stale = await request(ownerToken, `/api/v1/admin/private-events/${event.id}/coordinator`, {
      method: "PUT", body: JSON.stringify({ expectedRevision: 1, coordinatorUserId: null }),
    });
    expect(stale.status).toBe(409);

    const unassigned = await request(managerToken, `/api/v1/admin/private-events/${event.id}/coordinator`, {
      method: "PUT", body: JSON.stringify({ expectedRevision: 2, coordinatorUserId: null }),
    });
    expect(unassigned.status).toBe(200);
    expect(await unassigned.json()).toMatchObject({ id: event.id, revision: 3, coordinatorUserId: null, coordinatorDisplayName: null });
    expect(fixture.sqlite.prepare(`SELECT action, count(*) AS count FROM audit_events
      WHERE entity_type = 'private_event' AND entity_id = ? AND action IN
        ('private_event.coordinator.assigned','private_event.coordinator.unassigned') GROUP BY action ORDER BY action`)
      .all(event.id)).toEqual([
        { action: "private_event.coordinator.assigned", count: 1 },
        { action: "private_event.coordinator.unassigned", count: 1 },
      ]);
    expect(() => fixture.sqlite.prepare(`UPDATE private_events SET coordinator_user_id = 'staff-1', revision = revision + 1
      WHERE id = ?`).run(event.id)).toThrow();
  });

  it("records only the assignment that wins a concurrent revision", async () => {
    const fixture = createDatabase();
    currentApp = fixture.app;
    currentDb = fixture.db;
    const created = await request(managerToken, "/api/v1/admin/private-events", {
      method: "POST", body: JSON.stringify({ reservationId, expectedReservationRevision: 2, eventLabel: "Concurrent assignment test" }),
    });
    expect(created.status).toBe(201);
    const event = await created.json() as { id: string };

    const assignments = await Promise.all([
      request(ownerToken, `/api/v1/admin/private-events/${event.id}/coordinator`, {
        method: "PUT", body: JSON.stringify({ expectedRevision: 1, coordinatorUserId: "manager-1" }),
      }),
      request(managerToken, `/api/v1/admin/private-events/${event.id}/coordinator`, {
        method: "PUT", body: JSON.stringify({ expectedRevision: 1, coordinatorUserId: "manager-1" }),
      }),
    ]);

    expect(assignments.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(fixture.sqlite.prepare("SELECT revision, coordinator_user_id AS coordinatorUserId FROM private_events WHERE id = ?")
      .get(event.id)).toEqual({ revision: 2, coordinatorUserId: "manager-1" });
    expect(fixture.sqlite.prepare(`SELECT COUNT(*) AS count FROM audit_events
      WHERE entity_type = 'private_event' AND entity_id = ? AND action = 'private_event.coordinator.assigned'`)
      .get(event.id)).toEqual({ count: 1 });
  });

  it("captures only an owner-published deposit policy revision and keeps it through arrival", async () => {
    const fixture = createDatabase();
    currentApp = fixture.app;
    currentDb = fixture.db;
    const unset = await request(managerToken, "/api/v1/admin/private-event-policy");
    expect(await unset.json()).toMatchObject({ current: null, latest: null, latestRevision: 0 });

    const managerDraft = await request(managerToken, "/api/v1/admin/private-event-policy/drafts", {
      method: "POST", body: JSON.stringify({ expectedRevision: 0, policy: { mode: "no_deposit" } }),
    });
    expect(managerDraft.status).toBe(403);
    const explicitUnset = await request(ownerToken, "/api/v1/admin/private-event-policy/drafts", {
      method: "POST", body: JSON.stringify({ expectedRevision: 0, policy: { mode: "unconfigured" } }),
    });
    expect(explicitUnset.status).toBe(422);
    const invalidAmount = await request(ownerToken, "/api/v1/admin/private-event-policy/drafts", {
      method: "POST", body: JSON.stringify({ expectedRevision: 0, policy: { mode: "fixed", amountSatang: 0 } }),
    });
    expect(invalidAmount.status).toBe(422);

    const draft = await request(ownerToken, "/api/v1/admin/private-event-policy/drafts", {
      method: "POST", body: JSON.stringify({ expectedRevision: 0, policy: { mode: "fixed", amountSatang: 12500 } }),
    });
    expect(draft.status).toBe(201);
    expect(await draft.json()).toMatchObject({ revision: 1, state: "draft" });
    const managerView = await request(managerToken, "/api/v1/admin/private-event-policy");
    expect(await managerView.json()).toMatchObject({ current: null, latest: null, latestRevision: 0 });

    const stale = await request(ownerToken, "/api/v1/admin/private-event-policy/drafts", {
      method: "POST", body: JSON.stringify({ expectedRevision: 0, policy: { mode: "no_deposit" } }),
    });
    expect(stale.status).toBe(409);
    const prematurePublish = await request(ownerToken, "/api/v1/admin/private-event-policy/1/publish", {
      method: "POST", body: JSON.stringify({ expectedRevision: 1 }),
    });
    expect(prematurePublish.status).toBe(409);

    const verify = () => request(ownerToken, "/api/v1/admin/private-event-policy/1/verify", {
      method: "POST", body: JSON.stringify({ expectedRevision: 1 }),
    });
    const firstVerification = await verify();
    const repeatedVerification = await verify();
    expect(firstVerification.status).toBe(200);
    expect(await firstVerification.json()).toEqual(await repeatedVerification.json());
    for (const action of ["approve", "publish"]) {
      const response = await request(ownerToken, `/api/v1/admin/private-event-policy/1/${action}`, {
        method: "POST", body: JSON.stringify({ expectedRevision: 1 }),
      });
      expect(response.status, await response.clone().text()).toBe(200);
    }

    const created = await request(managerToken, "/api/v1/admin/private-events", {
      method: "POST", body: JSON.stringify({ reservationId, expectedReservationRevision: 2, eventLabel: "Synthetic deposit policy event" }),
    });
    expect(created.status, await created.clone().text()).toBe(201);
    const event = await created.json() as { id: string; depositPolicyRevision: number; depositPolicy: unknown };
    expect(event).toMatchObject({ depositPolicyRevision: 1, depositPolicy: { mode: "fixed", amountSatang: 12500 } });

    const secondDraft = await request(ownerToken, "/api/v1/admin/private-event-policy/drafts", {
      method: "POST", body: JSON.stringify({ expectedRevision: 1, policy: { mode: "no_deposit" } }),
    });
    expect(secondDraft.status).toBe(201);
    await request(ownerToken, "/api/v1/admin/private-event-policy/2/verify", {
      method: "POST", body: JSON.stringify({ expectedRevision: 2 }),
    });
    await request(ownerToken, "/api/v1/admin/private-event-policy/2/approve", {
      method: "POST", body: JSON.stringify({ expectedRevision: 2 }),
    });
    const secondPublish = await request(ownerToken, "/api/v1/admin/private-event-policy/2/publish", {
      method: "POST", body: JSON.stringify({ expectedRevision: 2 }),
    });
    expect(secondPublish.status).toBe(200);

    fixture.sqlite.prepare(`INSERT INTO dining_sessions
      (id,status,party_size,revision,is_synthetic,opened_by,opened_at,last_operation_id,reservation_id)
      VALUES ('00000000-0000-4000-8000-000000000505','active',3,1,1,'manager-1',?,'policy-arrival',?)`).run(now, reservationId);
    const loaded = await request(managerToken, `/api/v1/admin/private-events/${event.id}/preorders`);
    expect(loaded.status).toBe(200);
    expect(await loaded.json()).toMatchObject({ event: { status: "arrived", depositPolicyRevision: 1, depositPolicy: { mode: "fixed", amountSatang: 12500 } } });
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 0 });
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM bills").get()).toEqual({ count: 0 });
  });

  it("rejects unauthorized event access and client-supplied prices", async () => {
    const fixture = createDatabase();
    currentApp = fixture.app;
    currentDb = fixture.db;
    const unauthorized = await request(staffToken, "/api/v1/admin/private-events", {
      method: "POST",
      body: JSON.stringify({ reservationId, expectedReservationRevision: 2, eventLabel: "Synthetic event" }),
    });
    expect(unauthorized.status).toBe(403);
    expect(PrivateEventPreordersDraftInputSchema.safeParse({
      expectedRevision: 1, items: [{ itemId: "item-noodle", locale: "th-TH", quantity: 1, priceSatang: 1 }],
    }).success).toBe(false);
    expect(PrivateEventPreordersDraftInputSchema.safeParse({
      expectedRevision: 1, items: [
        { itemId: "item-noodle", locale: "th-TH", quantity: 1 },
        { itemId: "item-noodle", locale: "en", quantity: 1 },
      ],
    }).success).toBe(false);
  });

  it("does not create an event for an unconfirmed reservation", async () => {
    const fixture = createDatabase();
    currentApp = fixture.app;
    currentDb = fixture.db;
    fixture.sqlite.prepare("UPDATE reservation_requests SET status='pending' WHERE id=?").run(reservationId);
    const response = await request(managerToken, "/api/v1/admin/private-events", {
      method: "POST",
      body: JSON.stringify({ reservationId, expectedReservationRevision: 2, eventLabel: "Synthetic event" }),
    });
    expect(response.status).toBe(409);
    expect(fixture.sqlite.prepare("SELECT COUNT(*) AS count FROM private_events").get()).toEqual({ count: 0 });
  });
});
