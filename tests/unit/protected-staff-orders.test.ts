import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import worker from "../../src/worker";
import { digest } from "../../src/modules/auth";
import { bangkokServiceDate } from "../../src/modules/service-days";

const databases: DatabaseSync[] = [];
const migrationsPath = join(process.cwd(), "migrations");

class SQLiteD1Statement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly values: SQLInputValue[] = [],
    private readonly parameterLimit = Number.POSITIVE_INFINITY,
  ) {}
  bind(...values: SQLInputValue[]) {
    if (values.length > this.parameterLimit) throw new Error("D1 query parameter limit exceeded");
    return new SQLiteD1Statement(this.db, this.sql, values, this.parameterLimit);
  }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true as const, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

async function createFixture(options: {
  role?: "manager" | "staff";
  classification?: "M" | "R" | "C";
  feature?: boolean;
  serviceDaysFeature?: boolean;
  floorOperationsFeature?: boolean;
  occupied?: boolean;
  d1ParameterLimit?: number;
} = {}) {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys = ON");
  for (const migration of readdirSync(migrationsPath).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort()) {
    db.exec(readFileSync(join(migrationsPath, migration), "utf8"));
  }

  const now = new Date().toISOString();
  const role = options.role ?? "manager";
  const classification = options.classification ?? (role === "manager" ? "M" : "R");
  const userId = `protected-${classification.toLowerCase()}`;
  const email = `${userId}@example.test`;
  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES (?, ?, 'Protected Operator', ?, 'active', 'development', ?, ?, 0)`)
    .run(userId, email, role, now, now);
  if (role === "manager") {
    db.prepare(`INSERT INTO account_auth_credentials
      (user_id, verified_email_hash, email_verified_at, updated_at) VALUES (?, ?, ?, ?)`)
      .run(userId, await digest(email), now, now);
  }
  const employeeId = `employee-${classification.toLowerCase()}`;
  db.prepare(`INSERT INTO employee_records
    (id, user_id, employee_id, classification, full_name, email, position, employment_status,
     revision, created_at, updated_at, is_synthetic)
    VALUES (?, ?, ?, ?, 'Synthetic Test Operator', ?, 'Test', 'active', 1, ?, ?, 0)`)
    .run(employeeId, userId, `${classification}001`, classification, email, now, now);
  db.prepare(`INSERT INTO employee_id_history (id, employee_record_id, display_id, classification, assigned_at)
    VALUES (?, ?, ?, ?, ?)`)
    .run(`${employeeId}-history`, employeeId, `${classification}001`, classification, now);
  db.prepare(`INSERT INTO employee_auth_credentials
    (employee_record_id, setup_expires_at, activated_at, pin_salt, pin_hash, pin_iterations, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 100000, ?, ?)`)
    .run(employeeId, new Date(Date.now() + 60 * 60_000).toISOString(), now,
      "a".repeat(32), "b".repeat(64), now, now);
  db.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES (?, 'employee_pin', 0, ?, ?)`)
    .run(userId, now, now);

  let dayOpenedBy = userId;
  if (role === "staff") {
    dayOpenedBy = "protected-service-day-owner";
    const ownerEmail = `${dayOpenedBy}@example.test`;
    db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
      VALUES (?, ?, 'Service-day owner', 'owner', 'active', 'development', ?, ?, 0)`)
      .run(dayOpenedBy, ownerEmail, now, now);
    db.prepare(`INSERT INTO account_auth_credentials
      (user_id, password_salt, password_hash, password_iterations, verified_email_hash, email_verified_at, updated_at)
      VALUES (?, ?, ?, 100000, ?, ?, ?)`)
      .run(dayOpenedBy, "c".repeat(32), "d".repeat(64), await digest(ownerEmail), now, now);
    db.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
      VALUES (?, 'email_password', 0, ?, ?)`)
      .run(dayOpenedBy, now, now);
  }
  if (role === "manager") {
    db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
      VALUES ('protected-emergency-owner', 'emergency-owner@example.test', 'Emergency owner', 'owner', 'active', 'development', ?, ?, 0)`)
      .run(now, now);
  }
  db.prepare(`INSERT INTO settings_revisions
    (id, setting_key, revision, value_json, state, author_id, created_at, published_at)
    VALUES ('actual-operational-emergency', 'operational_emergency_suspension', 1,
      '{"suspendedModules":[],"reasonCode":null}', 'published', ?, ?, ?)`)
    .run(role === "staff" ? dayOpenedBy : "protected-emergency-owner", now, now);
  const businessDate = bangkokServiceDate(now);
  db.prepare(`INSERT INTO actual_service_days
    (id, business_date, status, revision, opened_by, opened_at, last_operation_id, created_at, updated_at)
    VALUES ('fixture-actual-service-day', ?, 'open', 1, ?, ?, 'fixture-actual-service-day-open', ?, ?)`)
    .run(businessDate, dayOpenedBy, now, now, now);

  const sessionToken = "protected-staff-order-session-token";
  const csrfToken = "protected-staff-order-csrf-token-1234567890";
  db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
    VALUES ('protected-session', ?, ?, ?, ?, ?, 'employee_pin')`)
    .run(userId, await digest(sessionToken), csrfToken, now, new Date(Date.now() + 60 * 60_000).toISOString());

  db.prepare(`INSERT INTO zones (id, prefix, name_th, name_en, capacity, active, is_synthetic, revision, created_at, updated_at)
    VALUES ('actual-zone', 'ACT', 'ทดสอบ', 'Test', 8, 1, 0, 1, ?, ?)`)
    .run(now, now);
  db.prepare(`INSERT INTO dining_tables
    (id, zone_id, table_number, display_id, capacity, layout_x, layout_y, qr_locator, operational_status,
     revision, is_synthetic, created_at, updated_at)
    VALUES ('actual-table', 'actual-zone', 1, 'ACT-001', 4, 50, 50, ?, 'available', 1, 0, ?, ?)`)
    .run("0".repeat(48), now, now);
  db.prepare(`INSERT INTO dining_sessions (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
    VALUES ('actual-session', 'active', 2, 1, 0, ?, ?, 'actual-operation')`)
    .run(userId, now);
  db.prepare(`INSERT INTO table_allocations
    (id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id)
    VALUES ('actual-allocation', 'actual-session', 'actual-table', 1, ?, ?, 0, 'actual-operation')`)
    .run(userId, now);
  if (options.occupied !== false) {
    db.prepare("UPDATE dining_tables SET operational_status = 'occupied', revision = 2 WHERE id = 'actual-table'").run();
  }

  db.prepare(`INSERT INTO menu_categories (id, slug, sort_order, active, state, revision, is_synthetic, created_at, updated_at, published_revision)
    VALUES ('actual-category', 'actual-food', 0, 1, 'published', 1, 0, ?, ?, 1)`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_items
    (id, slug, category_id, price_satang, currency, available, sold_out, sort_order, revision, published_revision, is_synthetic, created_at, updated_at)
    VALUES ('actual-item', 'actual-meal', 'actual-category', 12345, 'THB', 1, 0, 0, 1, 1, 0, ?, ?)`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_item_revisions
    (item_id, revision, category_id, price_satang, currency, available, sold_out, state, created_at, published_at,
     preparation_station, option_choices_json)
    VALUES ('actual-item', 1, 'actual-category', 12345, 'THB', 1, 0, 'published', ?, ?, 'food', ?)`)
    .run(now, now, JSON.stringify([{ id: "extra-side", nameTh: "เครื่องเคียง", nameEn: "Side", addPriceSatang: 250 }]));
  db.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, state)
    VALUES ('actual-item', 1, 'en', 'Actual meal', 'published')`)
    .run();
  db.prepare(`INSERT INTO menu_categories (id, slug, sort_order, active, state, revision, is_synthetic, created_at, updated_at, published_revision)
    VALUES ('synthetic-category', 'synthetic-food', 0, 1, 'published', 1, 1, ?, ?, 1)`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_items
    (id, slug, category_id, price_satang, currency, available, sold_out, sort_order, revision, published_revision, is_synthetic, created_at, updated_at)
    VALUES ('synthetic-item', 'synthetic-meal', 'synthetic-category', 12345, 'THB', 1, 0, 0, 1, 1, 1, ?, ?)`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_item_revisions
    (item_id, revision, category_id, price_satang, currency, available, sold_out, state, created_at, published_at,
     preparation_station, option_choices_json)
    VALUES ('synthetic-item', 1, 'synthetic-category', 12345, 'THB', 1, 0, 'published', ?, ?, 'food', '[]')`)
    .run(now, now);
  db.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, state)
    VALUES ('synthetic-item', 1, 'en', 'Synthetic meal', 'published')`)
    .run();

  const DB = {
    prepare(sql: string) { return new SQLiteD1Statement(db, sql, [], options.d1ParameterLimit); },
    async batch(statements: SQLiteD1Statement[]) {
      const result: Array<{ success: true; meta: { changes: number; last_row_id: number } }> = [];
      db.exec("BEGIN");
      try {
        for (const statement of statements) result.push(await statement.run());
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", DB,
    PROTECTED_CMS_ENABLED: "true", PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true",
    PROTECTED_ZONE_LAYOUT_ENABLED: options.floorOperationsFeature === false ? "false" : "true",
    ...(options.feature === false ? {} : { PROTECTED_STAFF_ORDERING_ENABLED: "true" }),
    ...(options.serviceDaysFeature === false ? {} : { PROTECTED_SERVICE_DAYS_ENABLED: "true" }),
  } as unknown as Env;
  return { db, env, userId, sessionToken, csrfToken, origin: "https://staging-nonna.example.test" };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

function orderRequest(fixture: Awaited<ReturnType<typeof createFixture>>, options: {
  itemId?: string; key?: string; origin?: string; csrf?: string;
} = {}) {
  return worker.request(`${fixture.origin}/api/v1/protected/staff/dining-sessions/actual-session/orders`, {
    method: "POST",
    headers: {
      Cookie: `nonna_session=${fixture.sessionToken}`,
      Origin: options.origin ?? fixture.origin,
      "X-CSRF-Token": options.csrf ?? fixture.csrfToken,
      "Content-Type": "application/json",
      "Idempotency-Key": options.key ?? crypto.randomUUID(),
    },
    body: JSON.stringify({ locale: "en", items: [{ itemId: options.itemId ?? "actual-item", quantity: 2, optionChoiceIds: ["extra-side"] }] }),
  }, fixture.env);
}

function sessionsRequest(fixture: Awaited<ReturnType<typeof createFixture>>) {
  return worker.request(`${fixture.origin}/api/v1/protected/staff/dining-sessions`, {
    headers: { Cookie: `nonna_session=${fixture.sessionToken}` },
  }, fixture.env);
}

it("fails closed when protected staff-ordering is not configured", async () => {
  const fixture = await createFixture({ feature: false });
  const response = await orderRequest(fixture);
  expect(response.status).toBe(404);
  expect(fixture.db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 0 });
});

it("fails closed when either protected staff ordering or actual service days is disabled", async () => {
  const orderingOff = await createFixture({ feature: false });
  expect((await sessionsRequest(orderingOff)).status).toBe(404);
  const serviceDaysOff = await createFixture({ serviceDaysFeature: false });
  expect((await sessionsRequest(serviceDaysOff)).status).toBe(404);
  const floorOperationsOff = await createFixture({ floorOperationsFeature: false });
  expect((await sessionsRequest(floorOperationsOff)).status).toBe(404);
  expect((await orderRequest(floorOperationsOff)).status).toBe(404);
});

it("returns only open, occupied actual sessions and identifies the response as actual", async () => {
  const fixture = await createFixture({ role: "staff", classification: "R" });
  const response = await sessionsRequest(fixture);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    synthetic: false,
    sessions: [{ id: "actual-session", partySize: 2, openedAt: expect.any(String), revision: 1,
      tables: [{ displayId: "ACT-001", zoneName: "ทดสอบ" }] }],
  });

  const unoccupiedFixture = await createFixture({ role: "staff", classification: "R", occupied: false });
  const unoccupied = await sessionsRequest(unoccupiedFixture);
  expect(unoccupied.status).toBe(200);
  expect(await unoccupied.json()).toEqual({ synthetic: false, sessions: [] });
});

it("lists more than 100 actual sessions without exceeding D1's bind limit", async () => {
  const fixture = await createFixture({ d1ParameterLimit: 100 });
  const now = new Date().toISOString();
  for (let number = 2; number <= 121; number++) {
    const suffix = String(number).padStart(3, "0");
    const tableId = `actual-table-${suffix}`;
    const sessionId = `actual-session-${suffix}`;
    const operationId = `actual-operation-${suffix}`;
    fixture.db.prepare(`INSERT INTO dining_tables
      (id, zone_id, table_number, display_id, capacity, layout_x, layout_y, qr_locator, operational_status,
       revision, is_synthetic, created_at, updated_at)
      VALUES (?, 'actual-zone', ?, ?, 4, 50, 50, ?, 'available', 1, 0, ?, ?)`)
      .run(tableId, number, `ACT-${suffix}`, number.toString(16).padStart(48, "0"), now, now);
    fixture.db.prepare(`INSERT INTO dining_sessions (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
      VALUES (?, 'active', 2, 1, 0, ?, ?, ?)`)
      .run(sessionId, fixture.userId, now, operationId);
    fixture.db.prepare(`INSERT INTO table_allocations
      (id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id)
      VALUES (?, ?, ?, 1, ?, ?, 0, ?)`)
      .run(`actual-allocation-${suffix}`, sessionId, tableId, fixture.userId, now, operationId);
    fixture.db.prepare("UPDATE dining_tables SET operational_status = 'occupied', revision = 2 WHERE id = ?")
      .run(tableId);
  }

  const response = await sessionsRequest(fixture);
  expect(response.status).toBe(200);
  const body = await response.json() as { synthetic: boolean; sessions: Array<{ id: string; tables: unknown[] }> };
  expect(body.synthetic).toBe(false);
  expect(body.sessions).toHaveLength(121);
  expect(body.sessions.every((session) => session.tables.length === 1)).toBe(true);
});

it("requires a qualified protected operator and same-origin CSRF token", async () => {
  const cook = await createFixture({ role: "staff", classification: "C" });
  expect((await orderRequest(cook)).status).toBe(403);
  expect(cook.db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 0 });

  const manager = await createFixture();
  expect((await orderRequest(manager, { origin: "https://attacker.example.test" })).status).toBe(403);
  expect((await orderRequest(manager, { csrf: "wrong-token" })).status).toBe(403);
  expect(manager.db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 0 });
});

it("submits and idempotently replays an actual receptionist order at integer-satang prices", async () => {
  const fixture = await createFixture({ role: "staff", classification: "R" });
  const key = crypto.randomUUID();
  const response = await orderRequest(fixture, { key });
  expect(response.status).toBe(201);
  const receipt = await response.json() as { id: string; totalSatang: number; synthetic: boolean };
  expect(receipt).toMatchObject({ totalSatang: 25_190, synthetic: false });
  const replay = await orderRequest(fixture, { key });
  expect(replay.status).toBe(200);
  expect(await replay.json()).toMatchObject({ id: receipt.id, totalSatang: 25_190, synthetic: false });
  expect(fixture.db.prepare(`SELECT entry_source AS entrySource, entered_by AS enteredBy,
      guest_device_session_id AS guestDeviceSessionId, total_satang AS totalSatang, is_synthetic AS synthetic
    FROM orders WHERE id = ?`).get(receipt.id)).toEqual({
    entrySource: "staff", enteredBy: fixture.userId, guestDeviceSessionId: null,
    totalSatang: 25_190, synthetic: 0,
  });
  expect(fixture.db.prepare(`SELECT unit_price_satang AS unitPriceSatang, quantity, line_total_satang AS lineTotalSatang,
      option_snapshot_json AS optionsJson, is_synthetic AS synthetic FROM order_items WHERE order_id = ?`).get(receipt.id))
    .toMatchObject({ unitPriceSatang: 12_595, quantity: 2, lineTotalSatang: 25_190, synthetic: 0 });
});

it("returns a conflict directing staff to open the actual service day before ordering", async () => {
  const fixture = await createFixture({ role: "staff", classification: "R" });
  fixture.db.exec("DROP TRIGGER actual_service_day_attribution_immutable_delete");
  fixture.db.prepare("DELETE FROM actual_service_day_attributions WHERE service_day_id = 'fixture-actual-service-day'").run();
  fixture.db.prepare("DELETE FROM actual_service_days WHERE id = 'fixture-actual-service-day'").run();

  const response = await orderRequest(fixture);
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({
    code: "CONFLICT",
    message: "Open the actual service day before taking staff orders.",
  });
  expect(fixture.db.prepare("SELECT COUNT(*) AS count FROM orders WHERE is_synthetic=0").get()).toEqual({ count: 0 });
});

it("does not resolve synthetic menu records into actual orders", async () => {
  const fixture = await createFixture();
  expect((await orderRequest(fixture, { itemId: "synthetic-item" })).status).toBe(422);
  expect(fixture.db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 0 });
});

it("does not order against an unoccupied actual session", async () => {
  const fixture = await createFixture({ occupied: false });
  expect((await orderRequest(fixture)).status).toBe(404);
  expect(fixture.db.prepare("SELECT COUNT(*) AS count FROM orders").get()).toEqual({ count: 0 });
});
