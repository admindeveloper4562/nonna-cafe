import { createHash } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import worker from "../../src/worker";
import { RestaurantSettingsSchema } from "../../packages/contracts/src";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";

const migrationPath = join(process.cwd(), "migrations");
const databases: DatabaseSync[] = [];
const origin = "https://staging-nonna.example.test";
const locator = "0".repeat(48);
const actualGuestToken = "a".repeat(64);
const syntheticGuestToken = "b".repeat(64);
const ownerId = "actual-order-owner";
const now = "2026-12-03T10:00:00.000Z";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

class SQLiteD1Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SQLiteD1Statement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const statement = this.db.prepare(this.sql);
    if (/\bRETURNING\b/i.test(this.sql)) {
      const results = statement.all(...this.values) as Array<Record<string, unknown>>;
      return { success: true as const, results, meta: { changes: results.length, last_row_id: 0 } };
    }
    const result = statement.run(...this.values);
    return { success: true as const, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function database(through = 89) {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys = ON");
  const migrations = readdirSync(migrationPath).filter((file) => file.endsWith(".sql") && Number.isFinite(Number(file.slice(0, 4)))).sort();
  for (const migration of migrations) if (Number(migration.slice(0, 4)) <= through) {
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
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
  } as unknown as D1Database;
}

function profile(deviceLimit = 20) {
  return RestaurantSettingsSchema.parse({
    displayNameTh: null, displayNameEn: null, phone: null, email: null, addressTh: null, addressEn: null,
    directionsUrl: null, openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown", opensAt: null, closesAt: null })),
    dateOverrides: [], socialLinks: { facebook: null, instagram: null, tiktok: null, line: null }, enabledLanguages: ["th", "en"],
    orderingDeviceLimit: deviceLimit, reservationRequestsEnabled: false,
    paymentPolicy: { acceptedMethods: [], destination: { bankName: null, accountHolderName: null,
      accountNumber: null, promptPayIdentifier: null, instructionsTh: null, instructionsEn: null },
      tax: { registrationStatus: "unconfigured", treatment: "unconfigured", registeredNameTh: null, registeredNameEn: null,
        registeredAddressTh: null, registeredAddressEn: null, taxpayerId: null, branchCode: null, taxInvoiceIssuance: false },
      receipt: { displayNameTh: null, displayNameEn: null, addressTh: null, addressEn: null, paperWidthMm: null,
        printerModel: null, manualFallbackEnabled: null, manualFallbackInstructionsTh: null, manualFallbackInstructionsEn: null,
        numberFormat: "REC-YYYYMMDD-XXXX" } },
    emailNotificationsEnabled: false, lineNotificationsEnabled: false, privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  });
}

function seedOwner(db: DatabaseSync, withQrSafety = true, withOperationalSafety = true) {
  db.prepare(`INSERT INTO users (id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
    VALUES (?, 'owner@example.test', 'Test owner', 'owner', 'active', 'development', ?, ?, 0)`).run(ownerId, now, now);
  db.prepare(`INSERT INTO account_auth_credentials
    (user_id,password_salt,password_hash,password_iterations,verified_email_hash,email_verified_at,updated_at)
    VALUES (?, ?, ?, 100000, ?, ?, ?)`).run(ownerId, "a".repeat(32), "b".repeat(64), "c".repeat(64), now, now);
  db.prepare(`INSERT INTO protected_auth_identities (user_id,auth_method,is_synthetic,created_at,activated_at)
    VALUES (?, 'email_password', 0, ?, ?)`).run(ownerId, now, now);
  db.prepare(`INSERT INTO actual_service_days
    (id,business_date,status,revision,opened_by,opened_at,last_operation_id,created_at,updated_at)
    VALUES ('actual-day','2026-12-03','open',1,?,?,'actual-day-open',?,?)`).run(ownerId, now, now, now);
  if (withQrSafety) {
    db.prepare(`INSERT INTO settings_revisions (id,setting_key,revision,value_json,state,author_id,created_at,published_at)
      VALUES ('actual-qr-setting','qr_ordering_emergency',1,'{"suspended":false}','published',?,?,?)`).run(ownerId, now, now);
  }
  if (withOperationalSafety) {
    db.prepare(`INSERT INTO settings_revisions (id,setting_key,revision,value_json,state,author_id,created_at,published_at)
      VALUES ('actual-operational-emergency','operational_emergency_suspension',1,
        '{"suspendedModules":[],"reasonCode":null}','published',?,?,?)`).run(ownerId, now, now);
  }
  db.prepare(`INSERT INTO settings_revisions (id,setting_key,revision,value_json,state,author_id,created_at,published_at)
    VALUES ('actual-profile','restaurant_profile',1,?,'published',?,?,?)`).run(JSON.stringify(profile()), ownerId, now, now);
}

function seedActualTable(db: DatabaseSync, occupied = true) {
  db.prepare(`INSERT INTO zones (id,prefix,name_th,name_en,capacity,active,is_synthetic,revision,created_at,updated_at)
    VALUES ('actual-zone','A','จริง','Actual',10,1,0,1,?,?)`).run(now, now);
  db.prepare(`INSERT INTO dining_tables
    (id,zone_id,table_number,display_id,capacity,layout_x,layout_y,qr_locator,operational_status,revision,is_synthetic,created_at,updated_at)
    VALUES ('actual-table','actual-zone',1,'A-01',4,50,50,?,'available',1,0,?,?)`).run(locator, now, now);
  db.prepare(`INSERT INTO dining_sessions
    (id,status,party_size,revision,is_synthetic,opened_by,opened_at,last_operation_id)
    VALUES ('actual-session','active',2,1,0,?,?,'actual-session-open')`).run(ownerId, now);
  db.prepare(`INSERT INTO table_allocations
    (id,session_id,table_id,table_revision,allocated_by,allocated_at,is_synthetic,operation_id)
    VALUES ('actual-allocation','actual-session','actual-table',1,?,?,0,'actual-session-open')`).run(ownerId, now);
  if (occupied) db.prepare("UPDATE dining_tables SET operational_status='occupied',revision=2 WHERE id='actual-table'").run();
}

function seedActualMenu(db: DatabaseSync) {
  db.prepare(`INSERT INTO menu_categories (id,slug,sort_order,active,state,revision,is_synthetic,created_at,updated_at,published_revision)
    VALUES ('actual-category','actual-food',0,1,'published',1,0,?,?,1)`).run(now, now);
  db.prepare(`INSERT INTO menu_category_revisions (category_id,revision,slug,sort_order,active,state,created_at,published_at)
    VALUES ('actual-category',1,'actual-food',0,1,'published',?,?)`).run(now, now);
  db.prepare(`INSERT INTO menu_category_translations (category_id,locale,revision,name,state)
    VALUES ('actual-category','en',1,'Actual food','published')`).run();
  db.prepare(`INSERT INTO menu_items (id,slug,category_id,price_satang,available,sold_out,sort_order,revision,published_revision,is_synthetic,created_at,updated_at)
    VALUES ('actual-item','actual-dish','actual-category',1234,1,0,0,1,1,0,?,?)`).run(now, now);
  const options = [{ id: "extra", nameTh: "พิเศษ", nameEn: "Extra", addPriceSatang: 66 }];
  db.prepare(`INSERT INTO menu_item_revisions (item_id,revision,category_id,price_satang,available,sold_out,state,created_at,published_at,preparation_station,option_choices_json)
    VALUES ('actual-item',1,'actual-category',1234,1,0,'published',?,?, 'food',?)`).run(now, now, JSON.stringify(options));
  db.prepare(`INSERT INTO menu_translations (item_id,revision,locale,name,description,state)
    VALUES ('actual-item',1,'en','Actual dish','', 'published')`).run();
}

function env(db: DatabaseSync, overrides: Record<string, unknown> = {}) {
  return isolatedActualTestEnv({ PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_ZONE_LAYOUT_ENABLED: "true",
    PROTECTED_SERVICE_DAYS_ENABLED: "true", PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED: "true", DB: asD1(db), ...overrides });
}

async function resolve(db: DatabaseSync, options: { env?: Record<string, unknown>; origin?: string; cookie?: string } = {}) {
  return worker.request(`${origin}/api/v1/public/tables/${locator}/resolve`, {
    method: "POST", headers: { Origin: options.origin ?? origin, ...(options.cookie ? { Cookie: options.cookie } : {}) },
  }, env(db, options.env));
}

function insertSyntheticSession(db: DatabaseSync) {
  db.prepare(`INSERT INTO users (id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
    VALUES ('synthetic-owner','synthetic@example.test','Synthetic owner','owner','active','development',?,?,1)`).run(now, now);
  db.prepare(`INSERT INTO zones (id,prefix,name_th,name_en,capacity,active,is_synthetic,revision,created_at,updated_at)
    VALUES ('synthetic-zone','S','ตัวอย่าง','Synthetic',4,1,1,1,?,?)`).run(now, now);
  db.prepare(`INSERT INTO dining_tables
    (id,zone_id,table_number,display_id,capacity,layout_x,layout_y,qr_locator,operational_status,revision,is_synthetic,created_at,updated_at)
    VALUES ('synthetic-table','synthetic-zone',1,'S-01',4,50,50,?,'available',1,1,?,?)`)
    .run("1".repeat(48), now, now);
  db.prepare(`INSERT INTO dining_sessions (id,status,party_size,revision,is_synthetic,opened_by,opened_at,last_operation_id)
    VALUES ('synthetic-session','active',2,1,1,'synthetic-owner',?,'synthetic-open')`).run(now);
  db.prepare(`INSERT INTO table_allocations (id,session_id,table_id,table_revision,allocated_by,allocated_at,is_synthetic,operation_id)
    VALUES ('synthetic-allocation','synthetic-session','synthetic-table',1,'synthetic-owner',?,1,'synthetic-open')`).run(now);
  db.prepare("UPDATE dining_tables SET operational_status='occupied',revision=2 WHERE id='synthetic-table'").run();
  db.prepare(`INSERT INTO guest_device_sessions
    (id,session_id,table_id,token_hash,device_limit,created_at,last_seen_at,is_synthetic)
    VALUES ('synthetic-guest','synthetic-session','synthetic-table',?,20,?,?,1)`).run(hash(syntheticGuestToken), now, now);
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

it("fails closed without protected staging flags and requires an occupied actual QR and same origin", async () => {
  const db = database(); seedOwner(db); seedActualTable(db, false);
  expect((await resolve(db, { env: { PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED: "false" } })).status).toBe(404);
  expect((await resolve(db, { origin: "https://attacker.example.test" })).status).toBe(403);
  expect((await resolve(db)).status).toBe(404);
});

it("fails closed when actual floor or service-day activation prerequisites are missing", async () => {
  const db = database(); seedOwner(db); seedActualTable(db, true);
  expect((await resolve(db, { env: { PROTECTED_ZONE_LAYOUT_ENABLED: "false" } })).status).toBe(404);
  expect((await resolve(db, { env: { PROTECTED_SERVICE_DAYS_ENABLED: "false" } })).status).toBe(404);
});

it("requires an open actual service day and enforces the actual profile device limit", async () => {
  const db = database(); seedOwner(db);
  db.prepare("UPDATE actual_service_days SET status='closing',revision=revision+1,closing_started_by=?,closing_started_at=?,last_operation_id='close-op',updated_at=? WHERE id='actual-day'")
    .run(ownerId, now, now);
  db.prepare("UPDATE actual_service_days SET status='closed',revision=revision+1,closed_by=?,closed_at=?,last_operation_id='closed-op',updated_at=? WHERE id='actual-day'")
    .run(ownerId, now, now);
  // Simulate an inconsistent stale session to verify the runtime path still fails closed.
  db.exec("DROP TRIGGER actual_service_day_required_for_session");
  seedActualTable(db);
  expect((await resolve(db)).status).toBe(404);
  expect(db.prepare("SELECT COUNT(*) AS count FROM guest_device_sessions WHERE is_synthetic=0").get()).toEqual({ count: 0 });

  const limited = database(); seedOwner(limited); seedActualTable(limited);
  const profileJson = JSON.stringify(profile(1));
  limited.prepare("UPDATE settings_revisions SET value_json=? WHERE id='actual-profile'").run(profileJson);
  const first = await resolve(limited); expect(first.status).toBe(200);
  expect((await resolve(limited)).status).toBe(429);

  const unconfigured = database(); seedOwner(unconfigured); seedActualTable(unconfigured);
  const actualProfile = profile() as Record<string, unknown>;
  delete actualProfile.orderingDeviceLimit;
  unconfigured.prepare("UPDATE settings_revisions SET value_json=? WHERE id='actual-profile'")
    .run(JSON.stringify(actualProfile));
  expect((await resolve(unconfigured)).status).toBe(503);
  expect(unconfigured.prepare("SELECT COUNT(*) AS count FROM guest_device_sessions WHERE is_synthetic=0").get())
    .toEqual({ count: 0 });
});

it("suspends new guest orders while keeping an existing guest session readable", async () => {
  const db = database(); seedOwner(db); seedActualTable(db);
  db.prepare("UPDATE settings_revisions SET value_json=? WHERE id='actual-operational-emergency'")
    .run(JSON.stringify({ suspendedModules: ["guest_ordering"], reasonCode: "safety_incident" }));
  db.prepare(`INSERT INTO guest_device_sessions
    (id,session_id,table_id,token_hash,device_limit,created_at,last_seen_at,is_synthetic)
    VALUES ('actual-guest-session','actual-session','actual-table',?,20,?,?,0)`)
    .run(hash(actualGuestToken), now, now);

  const current = await worker.request(`${origin}/api/v1/public/dining/current`, {
    headers: { Origin: origin, Cookie: `nonna_guest=${actualGuestToken}` },
  }, env(db));
  expect(current.status, await current.clone().text()).toBe(200);
  expect(await current.json()).toMatchObject({ synthetic: false, orders: [] });

  const newOrder = await worker.request(`${origin}/api/v1/public/orders`, {
    method: "POST", headers: { Origin: origin, Cookie: `nonna_guest=${actualGuestToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ locale: "en", items: [] }),
  }, env(db));
  expect(newOrder.status).toBe(503);
});

it("initializes protected actual QR safety through the owner API before QR resolution", async () => {
  const db = database();
  seedOwner(db, false, false);
  seedActualTable(db);
  db.prepare(`INSERT INTO users (id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
    VALUES ('synthetic-qr-owner','synthetic@example.test','Synthetic owner','owner','active','development',?,?,1)`).run(now, now);
  db.prepare(`INSERT INTO settings_revisions (id,setting_key,revision,value_json,state,author_id,created_at,published_at)
    VALUES ('synthetic-qr-safety','qr_ordering_emergency',1,'{"suspended":true}','published','synthetic-qr-owner',?,?)`).run(now, now);

  const ownerToken = "c".repeat(64);
  const csrf = "actual-qr-safety-owner-csrf";
  const sessionNow = new Date().toISOString();
  db.prepare("UPDATE account_auth_credentials SET verified_email_hash=? WHERE user_id=?")
    .run(hash("owner@example.test"), ownerId);
  db.prepare(`INSERT INTO sessions (id,user_id,token_hash,csrf_token,issued_at,expires_at,auth_method)
    VALUES ('actual-qr-owner-session',?,?,?,?,?,'email_password')`)
    .run(ownerId, hash(ownerToken), csrf, sessionNow, new Date(Date.now() + 60 * 60_000).toISOString());
  const protectedEnv = env(db, { PROTECTED_CMS_ENABLED: "true" });
  const adminHeaders = { Origin: origin, Cookie: `nonna_session=${ownerToken}` };
  const status = await worker.request(`${origin}/api/v1/admin/protected/qr-ordering-suspension`,
    { headers: adminHeaders }, protectedEnv);
  const statusBody = await status.json();
  expect(status.status, JSON.stringify(statusBody)).toBe(200);
  expect(statusBody).toEqual({ configured: false, suspended: null, revision: 0 });

  expect((await resolve(db)).status).toBe(503);
  const initialized = await worker.request(`${origin}/api/v1/admin/protected/qr-ordering-suspension`, {
    method: "PATCH",
    headers: { ...adminHeaders, "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ suspended: false, expectedRevision: 0 }),
  }, protectedEnv);
  expect(initialized.status).toBe(200);
  expect(await initialized.json()).toEqual({ configured: true, suspended: false, revision: 1 });

  const actualSetting = db.prepare(`SELECT author_id AS authorId, value_json AS valueJson FROM settings_revisions
    WHERE setting_key='operational_emergency_suspension' AND revision=1`).get() as { authorId: string; valueJson: string };
  expect(actualSetting).toEqual({ authorId: ownerId, valueJson: "{\"suspendedModules\":[],\"reasonCode\":null}" });
  expect(db.prepare("SELECT value_json AS valueJson FROM settings_revisions WHERE id='synthetic-qr-safety'").get())
    .toEqual({ valueJson: "{\"suspended\":true}" });

  const resolved = await resolve(db);
  expect(resolved.status).toBe(200);
  expect(await resolved.json()).toMatchObject({ table: { displayId: "A-01" }, synthetic: false });
});

it("prices only the actual published menu, replays idempotently, edits/cancels before preparation, and hides preparation state", async () => {
  const db = database(); seedOwner(db); seedActualTable(db); seedActualMenu(db);
  const resolved = await resolve(db); expect(resolved.status).toBe(200);
  expect(await resolved.json()).toMatchObject({ table: { displayId: "A-01" }, synthetic: false });
  const cookie = resolved.headers.get("Set-Cookie")?.split(";")[0]; expect(cookie).toMatch(/^nonna_guest=[a-f0-9]{64}$/);
  const token = cookie!.slice("nonna_guest=".length);
  const input = { locale: "en", items: [{ itemId: "actual-item", quantity: 2,
    specialInstructions: "", takeaway: false, optionChoiceIds: ["extra"] }] };
  const key = "00000000-0000-4000-8000-000000000001";
  const first = await worker.request(`${origin}/api/v1/public/orders`, {
    method: "POST", headers: { Origin: origin, Cookie: `nonna_guest=${token}`, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(input),
  }, env(db));
  expect(first.status).toBe(201);
  const receipt = await first.json() as { id: string; totalSatang: number; synthetic: boolean };
  expect(receipt).toMatchObject({ totalSatang: 2600, synthetic: false });
  expect(db.prepare(`SELECT COUNT(*) AS count FROM actual_service_day_attributions
    WHERE event_type='order.submitted' AND entity_id=?`).get(receipt.id)).toEqual({ count: 1 });
  const replay = await worker.request(`${origin}/api/v1/public/orders`, {
    method: "POST", headers: { Origin: origin, Cookie: `nonna_guest=${token}`, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(input),
  }, env(db));
  expect(replay.status).toBe(200); expect(await replay.json()).toMatchObject({ id: receipt.id, totalSatang: 2600, synthetic: false });
  const duplicateKeyDifferentRequest = await worker.request(`${origin}/api/v1/public/orders`, {
    method: "POST", headers: { Origin: origin, Cookie: `nonna_guest=${token}`, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify({ ...input, items: [{ ...input.items[0], quantity: 1 }] }),
  }, env(db));
  expect(duplicateKeyDifferentRequest.status).toBe(409);
  expect(db.prepare("SELECT COUNT(*) AS count FROM orders WHERE is_synthetic=0").get()).toEqual({ count: 1 });

  const current = await worker.request(`${origin}/api/v1/public/dining/current`, {
    headers: { Cookie: `nonna_guest=${token}`, "X-Nonna-Guest-Request": "same-origin" },
  }, env(db));
  const currentBody = await current.json() as { synthetic: boolean; orders: Array<{ items: Array<Record<string, unknown>> }> };
  expect(currentBody.synthetic).toBe(false);
  expect(currentBody.orders[0]?.items[0]).not.toHaveProperty("status");
  expect(currentBody.orders[0]?.items[0]).not.toHaveProperty("preparationStatus");

  const editKey = "00000000-0000-4000-8000-000000000002";
  const edit = await worker.request(`${origin}/api/v1/public/orders/${receipt.id}/edit`, {
    method: "POST", headers: { Origin: origin, Cookie: `nonna_guest=${token}`, "Content-Type": "application/json", "Idempotency-Key": editKey },
    body: JSON.stringify({ expectedRevision: 1, items: [{ ...input.items[0], quantity: 1 }] }),
  }, env(db));
  expect(edit.status).toBe(201); const changed = await edit.json() as { replacementOrderId: string; totalSatang: number; synthetic: boolean };
  expect(changed).toMatchObject({ totalSatang: 1300, synthetic: false });
  expect(db.prepare("SELECT status,is_synthetic FROM orders WHERE id=?").get(receipt.id)).toEqual({ status: "cancelled", is_synthetic: 0 });
  expect(db.prepare("SELECT is_synthetic FROM orders WHERE id=?").get(changed.replacementOrderId)).toEqual({ is_synthetic: 0 });
  expect(db.prepare(`SELECT COUNT(*) AS count FROM actual_service_day_attributions
    WHERE event_type='order.submitted' AND entity_id=?`).get(changed.replacementOrderId)).toEqual({ count: 1 });
  expect(db.prepare("SELECT COUNT(*) AS count FROM order_change_history WHERE source_order_id=?").get(receipt.id)).toEqual({ count: 1 });

  const cancel = await worker.request(`${origin}/api/v1/public/orders/${changed.replacementOrderId}/cancel`, {
    method: "POST", headers: { Origin: origin, Cookie: `nonna_guest=${token}`, "Content-Type": "application/json", "Idempotency-Key": "00000000-0000-4000-8000-000000000003" },
    body: JSON.stringify({ expectedRevision: 1 }),
  }, env(db));
  expect(cancel.status).toBe(201); expect(await cancel.json()).toMatchObject({ operation: "cancelled", synthetic: false });
});

it("does not accept synthetic guest cookies in protected actual scope", async () => {
  const db = database(); seedOwner(db); seedActualTable(db); insertSyntheticSession(db);
  const response = await worker.request(`${origin}/api/v1/public/dining/current`, {
    headers: { Cookie: `nonna_guest=${syntheticGuestToken}`, "X-Nonna-Guest-Request": "same-origin" },
  }, env(db));
  expect(response.status).toBe(404);
});

it("replays migration 0089 on an existing database without changing synthetic order provenance", () => {
  const db = database(88); seedOwner(db); seedActualTable(db); insertSyntheticSession(db);
  const guestDeviceId = "actual-upgrade-guest";
  db.prepare(`INSERT INTO guest_device_sessions
    (id,session_id,table_id,token_hash,device_limit,created_at,last_seen_at,is_synthetic)
    VALUES (?,'actual-session','actual-table',?,20,?,?,0)`)
    .run(guestDeviceId, hash(actualGuestToken), now, now);
  db.prepare(`INSERT INTO orders
    (id,session_id,guest_device_session_id,entry_source,entered_by,idempotency_key,request_hash,status,revision,
     total_satang,currency,locale,is_synthetic,created_at)
    VALUES ('legacy-synthetic-order','synthetic-session','synthetic-guest','guest',NULL,
      'legacy-synthetic-key-0001',?,'building',0,0,'THB','en',1,?)`).run("d".repeat(64), now);
  const legacyBefore = db.prepare("SELECT id,session_id,guest_device_session_id,entry_source,is_synthetic FROM orders WHERE id='legacy-synthetic-order'").get();
  expect(() => db.prepare(`INSERT INTO orders
    (id,session_id,guest_device_session_id,entry_source,entered_by,idempotency_key,request_hash,status,revision,
     total_satang,currency,locale,is_synthetic,created_at)
    VALUES ('actual-upgrade-order','actual-session',?,'guest',NULL,'actual-upgrade-key-0001',?,'building',0,0,'THB','en',0,?)`)
    .run(guestDeviceId, "e".repeat(64), now)).toThrow(/order_session_not_available/);

  db.exec(readFileSync(join(migrationPath, "0089_protected_actual_guest_orders.sql"), "utf8"));
  db.prepare(`INSERT INTO orders
    (id,session_id,guest_device_session_id,entry_source,entered_by,idempotency_key,request_hash,status,revision,
     total_satang,currency,locale,is_synthetic,created_at)
    VALUES ('actual-upgrade-order','actual-session',?,'guest',NULL,'actual-upgrade-key-0001',?,'building',0,0,'THB','en',0,?)`)
    .run(guestDeviceId, "e".repeat(64), now);
  expect(db.prepare("SELECT id,session_id,guest_device_session_id,entry_source,is_synthetic FROM orders WHERE id='legacy-synthetic-order'").get())
    .toEqual(legacyBefore);
  expect(db.prepare("SELECT entry_source,is_synthetic FROM orders WHERE id='actual-upgrade-order'").get())
    .toEqual({ entry_source: "guest", is_synthetic: 0 });
  expect(db.prepare(`SELECT COUNT(*) AS count FROM actual_service_day_attributions
    WHERE event_type='order.submitted' AND entity_id='actual-upgrade-order'`).get()).toEqual({ count: 1 });
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
});
