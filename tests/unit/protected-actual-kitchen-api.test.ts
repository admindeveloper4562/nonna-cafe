import { createHash } from "node:crypto";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import worker from "../../src/worker";

const migrationPath = join(process.cwd(), "migrations");
const databases: DatabaseSync[] = [];
const tokens = { owner: "protected-kitchen-owner-token", cook: "protected-kitchen-cook-token", beverageStaff: "protected-kitchen-beverage-token" };
const csrf = { owner: "protected-kitchen-owner-csrf-token", cook: "protected-kitchen-cook-csrf-token", beverageStaff: "protected-kitchen-beverage-csrf-token" };
const ids = {
  owner: "00000000-0000-4000-8000-000000000001",
  cook: "00000000-0000-4000-8000-000000000002",
  order: "00000000-0000-4000-8000-000000000003",
  item: "00000000-0000-4000-8000-000000000004",
  session: "00000000-0000-4000-8000-000000000005",
  table: "00000000-0000-4000-8000-000000000006",
  beverageOrder: "00000000-0000-4000-8000-000000000009",
  beverageItem: "00000000-0000-4000-8000-000000000010",
  beverageStaff: "00000000-0000-4000-8000-000000000011",
  beverageEmployee: "00000000-0000-4000-8000-000000000012",
};

class SQLiteD1Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SQLiteD1Statement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true as const, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid ?? 0) } };
  }
}

function hash(value: string) { return createHash("sha256").update(value).digest("hex"); }

async function fixture() {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys = ON");
  for (const file of readdirSync(migrationPath).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) {
    db.exec(readFileSync(join(migrationPath, file), "utf8"));
  }
  const now = new Date().toISOString();
  const ownerEmail = "owner-kitchen@example.test";
  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES (?, ?, 'Protected owner', 'owner', 'active', 'development', ?, ?, 0)`).run(ids.owner, ownerEmail, now, now);
  db.prepare(`INSERT INTO account_auth_credentials
    (user_id, password_salt, password_hash, password_iterations, verified_email_hash, email_verified_at, updated_at)
    VALUES (?, ?, ?, 100000, ?, ?, ?)`).run(ids.owner, "a".repeat(32), "b".repeat(64), hash(ownerEmail), now, now);
  db.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES (?, 'email_password', 0, ?, ?)`).run(ids.owner, now, now);

  const cookEmail = "cook-kitchen@example.test";
  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES (?, ?, 'Protected cook', 'staff', 'active', 'development', ?, ?, 0)`).run(ids.cook, cookEmail, now, now);
  const employeeId = "00000000-0000-4000-8000-000000000020";
  db.prepare(`INSERT INTO employee_records
    (id, user_id, employee_id, classification, full_name, email, position, employment_status,
     revision, created_at, updated_at, is_synthetic)
    VALUES (?, ?, 'C001', 'C', 'Protected cook', ?, 'Cook', 'active', 1, ?, ?, 0)`)
    .run(employeeId, ids.cook, cookEmail, now, now);
  db.prepare(`INSERT INTO employee_auth_credentials
    (employee_record_id, setup_expires_at, activated_at, pin_salt, pin_hash, pin_iterations, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 100000, ?, ?)`)
    .run(employeeId, now, now, "c".repeat(32), "d".repeat(64), now, now);
  db.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES (?, 'employee_pin', 0, ?, ?)`).run(ids.cook, now, now);
  db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
    VALUES ('protected-kitchen-owner-session', ?, ?, ?, ?, ?, 'email_password')`)
    .run(ids.owner, hash(tokens.owner), csrf.owner, now, new Date(Date.now() + 60 * 60_000).toISOString());
  db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
    VALUES ('protected-kitchen-cook-session', ?, ?, ?, ?, ?, 'employee_pin')`)
    .run(ids.cook, hash(tokens.cook), csrf.cook, now, new Date(Date.now() + 60 * 60_000).toISOString());

  const beverageEmail = "beverage-kitchen@example.test";
  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES (?, ?, 'Protected receptionist', 'staff', 'active', 'development', ?, ?, 0)`)
    .run(ids.beverageStaff, beverageEmail, now, now);
  db.prepare(`INSERT INTO employee_records
    (id, user_id, employee_id, classification, full_name, email, position, employment_status,
     revision, created_at, updated_at, is_synthetic)
    VALUES (?, ?, 'R001', 'R', 'Protected receptionist', ?, 'Receptionist', 'active', 1, ?, ?, 0)`)
    .run(ids.beverageEmployee, ids.beverageStaff, beverageEmail, now, now);
  db.prepare(`INSERT INTO employee_auth_credentials
    (employee_record_id, setup_expires_at, activated_at, pin_salt, pin_hash, pin_iterations, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 100000, ?, ?)`)
    .run(ids.beverageEmployee, now, now, "e".repeat(32), "f".repeat(64), now, now);
  db.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES (?, 'employee_pin', 0, ?, ?)`).run(ids.beverageStaff, now, now);
  db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
    VALUES ('protected-kitchen-beverage-session', ?, ?, ?, ?, ?, 'employee_pin')`)
    .run(ids.beverageStaff, hash(tokens.beverageStaff), csrf.beverageStaff, now, new Date(Date.now() + 60 * 60_000).toISOString());

  db.prepare(`INSERT INTO actual_service_days
    (id, business_date, status, revision, opened_by, opened_at, last_operation_id, created_at, updated_at)
    VALUES ('actual-kitchen-service-day', '2026-12-03', 'open', 1, ?, ?, 'actual-kitchen-open', ?, ?)`)
    .run(ids.owner, now, now, now);
  db.prepare(`INSERT INTO zones (id, prefix, name_th, name_en, capacity, active, is_synthetic, revision, created_at, updated_at)
    VALUES ('actual-kitchen-zone', 'ACTK', 'ครัวทดสอบ', 'Kitchen test', 8, 1, 0, 1, ?, ?)`)
    .run(now, now);
  db.prepare(`INSERT INTO dining_tables
    (id, zone_id, table_number, display_id, capacity, layout_x, layout_y, qr_locator, operational_status,
     revision, is_synthetic, created_at, updated_at)
    VALUES (?, 'actual-kitchen-zone', 1, 'ACTK-001', 4, 50, 50, ?, 'available', 1, 0, ?, ?)`)
    .run(ids.table, "9".repeat(48), now, now);
  db.prepare(`INSERT INTO dining_sessions (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
    VALUES (?, 'active', 2, 1, 0, ?, ?, 'actual-kitchen-session-open')`)
    .run(ids.session, ids.owner, now);
  db.prepare(`INSERT INTO table_allocations
    (id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id)
    VALUES ('actual-kitchen-allocation', ?, ?, 1, ?, ?, 0, 'actual-kitchen-session-open')`)
    .run(ids.session, ids.table, ids.owner, now);
  db.prepare("UPDATE dining_tables SET operational_status = 'occupied', revision = 2 WHERE id = ?").run(ids.table);

  db.prepare(`INSERT INTO menu_categories (id, slug, sort_order, active, state, revision, is_synthetic, created_at, updated_at, published_revision)
    VALUES ('actual-kitchen-category', 'actual-kitchen', 0, 1, 'published', 1, 0, ?, ?, 1)`).run(now, now);
  db.prepare(`INSERT INTO menu_items
    (id, slug, category_id, price_satang, currency, available, sold_out, sort_order, revision, published_revision, is_synthetic, created_at, updated_at)
    VALUES ('actual-kitchen-food', 'actual-kitchen-food', 'actual-kitchen-category', 10000, 'THB', 1, 0, 0, 1, 1, 0, ?, ?)`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_item_revisions
    (item_id, revision, category_id, price_satang, currency, available, sold_out, state, created_at, published_at,
     preparation_station, option_choices_json)
    VALUES ('actual-kitchen-food', 1, 'actual-kitchen-category', 10000, 'THB', 1, 0, 'published', ?, ?, 'food', '[]')`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, state)
    VALUES ('actual-kitchen-food', 1, 'en', 'Actual food', 'published')`).run();
  db.prepare(`INSERT INTO menu_items
    (id, slug, category_id, price_satang, currency, available, sold_out, sort_order, revision, published_revision, is_synthetic, created_at, updated_at)
    VALUES ('actual-kitchen-beverage', 'actual-kitchen-beverage', 'actual-kitchen-category', 5000, 'THB', 1, 0, 1, 1, 1, 0, ?, ?)`).run(now, now);
  db.prepare(`INSERT INTO menu_item_revisions
    (item_id, revision, category_id, price_satang, currency, available, sold_out, state, created_at, published_at,
     preparation_station, option_choices_json)
    VALUES ('actual-kitchen-beverage', 1, 'actual-kitchen-category', 5000, 'THB', 1, 0, 'published', ?, ?, 'beverage', '[]')`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, state)
    VALUES ('actual-kitchen-beverage', 1, 'en', 'Actual beverage', 'published')`).run();
  db.prepare(`INSERT INTO menu_categories (id, slug, sort_order, active, state, revision, is_synthetic, created_at, updated_at, published_revision)
    VALUES ('synthetic-kitchen-category', 'synthetic-kitchen', 99, 1, 'published', 1, 1, ?, ?, 1)`).run(now, now);
  db.prepare(`INSERT INTO menu_items
    (id, slug, category_id, price_satang, currency, available, sold_out, sort_order, revision, published_revision, is_synthetic, created_at, updated_at)
    VALUES ('synthetic-kitchen-food', 'synthetic-kitchen-food', 'synthetic-kitchen-category', 9000, 'THB', 1, 0, 99, 1, 1, 1, ?, ?)`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_item_revisions
    (item_id, revision, category_id, price_satang, currency, available, sold_out, state, created_at, published_at,
     preparation_station, option_choices_json)
    VALUES ('synthetic-kitchen-food', 1, 'synthetic-kitchen-category', 9000, 'THB', 1, 0, 'published', ?, ?, 'food', '[]')`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, state)
    VALUES ('synthetic-kitchen-food', 1, 'en', 'Synthetic food', 'published')`).run();
  db.prepare(`INSERT INTO orders
    (id, session_id, guest_device_session_id, idempotency_key, request_hash, status, revision, total_satang, currency,
     locale, is_synthetic, created_at, entry_source, entered_by)
    VALUES (?, ?, NULL, 'actual-kitchen-order-key', ?, 'building', 0, 10000, 'THB', 'en', 0, ?, 'staff', ?)`)
    .run(ids.order, ids.session, "e".repeat(64), now, ids.owner);
  db.prepare(`INSERT INTO order_items
    (id, order_id, menu_item_id, menu_revision, item_name_snapshot, locale, preparation_station,
     unit_price_satang, quantity, line_total_satang, option_snapshot_json, status, revision, is_synthetic, created_at)
    VALUES (?, ?, 'actual-kitchen-food', 1, 'Actual food', 'en', 'food', 10000, 1, 10000, '[]', 'submitted', 1, 0, ?)`)
    .run(ids.item, ids.order, now);
  db.prepare("UPDATE orders SET status = 'submitted', revision = 1 WHERE id = ?").run(ids.order);
  db.prepare(`INSERT INTO orders
    (id, session_id, guest_device_session_id, idempotency_key, request_hash, status, revision, total_satang, currency,
     locale, is_synthetic, created_at, entry_source, entered_by)
    VALUES (?, ?, NULL, 'actual-kitchen-beverage-order-key', ?, 'building', 0, 5000, 'THB', 'en', 0, ?, 'staff', ?) `)
    .run(ids.beverageOrder, ids.session, "a".repeat(64), now, ids.owner);
  db.prepare(`INSERT INTO order_items
    (id, order_id, menu_item_id, menu_revision, item_name_snapshot, locale, preparation_station,
     unit_price_satang, quantity, line_total_satang, option_snapshot_json, status, revision, is_synthetic, created_at)
    VALUES (?, ?, 'actual-kitchen-beverage', 1, 'Actual beverage', 'en', 'beverage', 5000, 1, 5000, '[]', 'submitted', 1, 0, ?) `)
    .run(ids.beverageItem, ids.beverageOrder, now);
  db.prepare("UPDATE orders SET status = 'submitted', revision = 1 WHERE id = ?").run(ids.beverageOrder);

  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES ('synthetic-kitchen-user', 'synthetic-kitchen@example.test', 'Synthetic', 'manager', 'active', 'development', ?, ?, 1)`)
    .run(now, now);
  db.prepare(`INSERT INTO preparation_station_controls
    (station, is_synthetic, is_paused, revision, updated_by, last_request_id, updated_at)
    VALUES ('food', 1, 1, 1, 'synthetic-kitchen-user', 'synthetic-kitchen-control', ?)`)
    .run(now);
  db.prepare(`INSERT INTO preparation_item_availability
    (menu_item_id, station, is_synthetic, is_sold_out, revision, updated_by, last_request_id, updated_at)
    VALUES ('synthetic-kitchen-food', 'food', 1, 1, 1, 'synthetic-kitchen-user', 'synthetic-kitchen-availability', ?)`)
    .run(now);
  const d1 = {
    prepare(sql: string) { return new SQLiteD1Statement(db, sql) as unknown as D1PreparedStatement; },
    async batch(statements: D1PreparedStatement[]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = [];
        for (const statement of statements as unknown as SQLiteD1Statement[]) result.push(await statement.run());
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  return { db, DB: d1 };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

function request(fixture: Fixture, path: string, options: {
  actor?: "owner" | "cook" | "beverageStaff"; method?: string; body?: unknown; flag?: string; csrfToken?: string; origin?: string;
  requestOrigin?: string; appEnv?: "staging" | "production"; idempotencyKey?: string; staffOrderingEnabled?: boolean;
} = {}) {
  const actor = options.actor ?? "owner";
  const method = options.method ?? "GET";
  const origin = options.origin ?? "https://staging-nonna.example.test";
  const headers = new Headers({ Origin: options.requestOrigin ?? origin, Cookie: `nonna_session=${tokens[actor]}` });
  if (method !== "GET") {
    headers.set("Content-Type", "application/json");
    headers.set("X-CSRF-Token", options.csrfToken ?? csrf[actor]);
    headers.set("Idempotency-Key", options.idempotencyKey ?? crypto.randomUUID());
  }
  const appEnv = options.appEnv ?? "staging";
  const env = {
    APP_ENV: appEnv,
    ...(appEnv === "staging" ? { APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging" } : {}),
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_CMS_ENABLED: "true", PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_ZONE_LAYOUT_ENABLED: "true",
    PROTECTED_SERVICE_DAYS_ENABLED: "true",
    PROTECTED_STAFF_ORDERING_ENABLED: options.staffOrderingEnabled === false ? "false" : "true",
    ...(options.flag === undefined ? {} : { PROTECTED_ACTUAL_KITCHEN_ENABLED: options.flag }),
    DB: fixture.DB,
  };
  return worker.request(`${origin}/api/v1${path}`, {
    method, headers, ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  }, appEnv === "staging" && options.flag === "true" && options.staffOrderingEnabled !== false
    ? isolatedActualTestEnv(env) : env as never);
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

it("keeps protected kitchen routes absent unless the staging feature flag is exactly true", async () => {
  const f = await fixture();
  expect((await request(f, "/protected/staff/kitchen/orders")).status).toBe(404);
  expect((await request(f, "/protected/staff/kitchen/orders", { flag: "false" })).status).toBe(404);
  expect((await request(f, "/protected/staff/kitchen/orders", { flag: "true" })).status).toBe(200);
  expect((await request(f, "/protected/staff/kitchen/orders", { flag: "true", appEnv: "production" })).status).toBe(404);
});

it("keeps actual kitchen routes unavailable while their staff-ordering prerequisite is inactive", async () => {
  const f = await fixture();
  const response = await request(f, "/protected/staff/kitchen/orders", { flag: "true", staffOrderingEnabled: false });
  expect(response.status).toBe(404);
});

it("enforces station capabilities and same-origin CSRF before mutations", async () => {
  const f = await fixture();
  expect((await request(f, "/protected/staff/beverages/orders", { flag: "true", actor: "cook" })).status).toBe(403);
  expect((await request(f, "/protected/admin/kitchen/issues", { flag: "true", actor: "cook" })).status).toBe(403);
  expect((await request(f, "/protected/staff/kitchen/pause", { flag: "true", method: "PATCH", body: { expectedRevision: 0, paused: true }, csrfToken: "wrong" })).status).toBe(403);
  expect((await request(f, "/protected/staff/kitchen/pause", { flag: "true", method: "PATCH", body: { expectedRevision: 0, paused: true }, requestOrigin: "https://attacker.example.test" })).status).toBe(403);
  expect(f.db.prepare("SELECT COUNT(*) AS count FROM preparation_station_controls WHERE is_synthetic = 0").get())
    .toEqual({ count: 0 });
});

it("keeps queues, controls and availability in actual provenance scope and enforces pause/sold-out triggers", async () => {
  const f = await fixture();
  const queue = await request(f, "/protected/staff/kitchen/orders", { flag: "true", actor: "cook" });
  expect(queue.status).toBe(200);
  expect(await queue.json()).toMatchObject({ synthetic: false, items: [{ id: ids.item, orderId: ids.order, status: "submitted" }] });
  const initialOps = await request(f, "/protected/staff/kitchen/operations", { flag: "true", actor: "cook" });
  expect(await initialOps.json()).toMatchObject({ synthetic: false, paused: false, items: [{ id: "actual-kitchen-food", soldOut: false, revision: 0 }] });

  const pause = await request(f, "/protected/staff/kitchen/pause", { flag: "true", method: "PATCH", body: { expectedRevision: 0, paused: true } });
  expect(pause.status).toBe(200);
  expect(await pause.json()).toMatchObject({ station: "food", paused: true, revision: 1 });
  expect((await request(f, "/protected/staff/kitchen/pause", { flag: "true", method: "PATCH", body: { expectedRevision: 0, paused: false } })).status).toBe(409);
  expect(f.db.prepare("SELECT is_paused AS paused FROM preparation_station_controls WHERE station='food' AND is_synthetic=1").get())
    .toEqual({ paused: 1 });
  expect(f.db.prepare("SELECT is_paused AS paused FROM preparation_station_controls WHERE station='food' AND is_synthetic=0").get())
    .toEqual({ paused: 1 });

  const resume = await request(f, "/protected/staff/kitchen/pause", { flag: "true", method: "PATCH", body: { expectedRevision: 1, paused: false } });
  expect(resume.status).toBe(200);
  const soldOut = await request(f, "/protected/staff/kitchen/items/actual-kitchen-food/availability", {
    flag: "true", method: "PATCH", actor: "cook", body: { expectedRevision: 0, soldOut: true },
  });
  expect(soldOut.status).toBe(200);
  expect(await soldOut.json()).toMatchObject({ soldOut: true, revision: 1 });
  const ops = await request(f, "/protected/staff/kitchen/operations", { flag: "true", actor: "cook" });
  expect(await ops.json()).toMatchObject({ items: [{ id: "actual-kitchen-food", soldOut: true, revision: 1 }] });

  f.db.prepare(`INSERT INTO orders
    (id, session_id, guest_device_session_id, idempotency_key, request_hash, status, revision, total_satang, currency,
     locale, is_synthetic, created_at, entry_source, entered_by)
    VALUES ('00000000-0000-4000-8000-000000000007', ?, NULL, 'actual-kitchen-order-two', ?, 'building', 0, 10000, 'THB', 'en', 0, ?, 'staff', ?)`)
    .run(ids.session, "f".repeat(64), new Date().toISOString(), ids.owner);
  expect(() => f.db.prepare(`INSERT INTO order_items
    (id, order_id, menu_item_id, menu_revision, item_name_snapshot, locale, preparation_station,
     unit_price_satang, quantity, line_total_satang, option_snapshot_json, status, revision, is_synthetic, created_at)
    VALUES ('00000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000007',
      'actual-kitchen-food', 1, 'Actual food', 'en', 'food', 10000, 1, 10000, '[]', 'submitted', 1, 0, ?)`)
    .run(new Date().toISOString())).toThrow(/preparation_station_unavailable/);
});

it("uses revision guarded transitions and keeps manager issue reports scoped to actual staff records", async () => {
  const f = await fixture();
  const transition = (body: unknown) => request(f, `/protected/staff/kitchen/items/${ids.item}/transition`, {
    flag: "true", actor: "cook", method: "POST", body,
  });
  expect((await transition({ expectedRevision: 1, action: "accept" })).status).toBe(200);
  expect((await transition({ expectedRevision: 1, action: "accept" })).status).toBe(409);
  expect((await transition({ expectedRevision: 2, action: "start" })).status).toBe(200);
  const report = await request(f, `/protected/staff/kitchen/items/${ids.item}/issues`, {
    flag: "true", actor: "cook", method: "POST", idempotencyKey: "actual-kitchen-issue-report-0001",
    body: { expectedRevision: 3, issueCode: "delay" },
  });
  expect(report.status).toBe(201);
  const reported = await report.json() as { issue: { id: string } };
  const reportReplay = await request(f, `/protected/staff/kitchen/items/${ids.item}/issues`, {
    flag: "true", actor: "cook", method: "POST", idempotencyKey: "actual-kitchen-issue-report-0001",
    body: { expectedRevision: 3, issueCode: "delay" },
  });
  expect(reportReplay.status).toBe(200);
  expect(await reportReplay.json()).toMatchObject({ issue: { id: reported.issue.id }, created: false });
  expect(f.db.prepare("SELECT json_extract(details_json, '$.isSynthetic') AS synthetic, json_extract(details_json, '$.executionScope') AS scope FROM audit_events WHERE id=?")
    .get(reported.issue.id)).toEqual({ synthetic: 0, scope: "protected_actual" });

  f.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES ('synthetic-kitchen-issue', 'synthetic-kitchen-user', 'kitchen.issue.reported', 'order_item', ?, 'synthetic-request', ?, ?)`)
    .run(ids.item, new Date().toISOString(), JSON.stringify({ station: "food", issueCode: "delay", requestHash: "synthetic" , isSynthetic: true }));
  const inbox = await request(f, "/protected/admin/kitchen/issues", { flag: "true" });
  expect(inbox.status).toBe(200);
  expect(await inbox.json()).toMatchObject({ synthetic: false, issues: [{ id: reported.issue.id }] });
  expect((await request(f, "/protected/admin/kitchen/issues", { flag: "true", actor: "cook" })).status).toBe(403);
  const ack = await request(f, `/protected/admin/kitchen/issues/${reported.issue.id}/acknowledge`, {
    flag: "true", method: "POST", idempotencyKey: "actual-kitchen-issue-ack-0001", body: {},
  });
  expect(ack.status).toBe(201);
  const ackReplay = await request(f, `/protected/admin/kitchen/issues/${reported.issue.id}/acknowledge`, {
    flag: "true", method: "POST", idempotencyKey: "actual-kitchen-issue-ack-0001", body: {},
  });
  expect(ackReplay.status).toBe(200);
  expect(await ackReplay.json()).toMatchObject({ issueId: reported.issue.id, created: false });
  const cleared = await request(f, "/protected/admin/kitchen/issues", { flag: "true" });
  expect(await cleared.json()).toMatchObject({ synthetic: false, issues: [] });
});

it("lets an active receptionist report a protected beverage equipment issue", async () => {
  const f = await fixture();
  const queue = await request(f, "/protected/staff/beverages/orders", { flag: "true", actor: "beverageStaff" });
  expect(queue.status).toBe(200);
  expect(await queue.json()).toMatchObject({
    synthetic: false,
    items: [{ id: ids.beverageItem, orderId: ids.beverageOrder, status: "submitted" }],
  });
  expect((await request(f, "/protected/staff/beverages/orders", { flag: "true", actor: "cook" })).status).toBe(403);

  const accepted = await request(f, `/protected/staff/beverages/items/${ids.beverageItem}/transition`, {
    flag: "true", actor: "beverageStaff", method: "POST", body: { expectedRevision: 1, action: "accept" },
  });
  expect(accepted.status).toBe(200);
  const started = await request(f, `/protected/staff/beverages/items/${ids.beverageItem}/transition`, {
    flag: "true", actor: "beverageStaff", method: "POST", body: { expectedRevision: 2, action: "start" },
  });
  expect(started.status).toBe(200);

  const report = await request(f, `/protected/staff/beverages/items/${ids.beverageItem}/issues`, {
    flag: "true", actor: "beverageStaff", method: "POST", idempotencyKey: "actual-beverage-issue-0001",
    body: { expectedRevision: 3, issueCode: "equipment" },
  });
  expect(report.status).toBe(201);
  expect(await report.json()).toMatchObject({
    created: true,
    issue: { itemId: ids.beverageItem, orderId: ids.beverageOrder, issueCode: "equipment", itemStatus: "preparing" },
  });
  const managerInbox = await request(f, "/protected/admin/kitchen/issues", { flag: "true" });
  expect(await managerInbox.json()).toMatchObject({
    synthetic: false,
    issues: [{ itemId: ids.beverageItem, orderId: ids.beverageOrder, issueCode: "equipment" }],
  });
});
