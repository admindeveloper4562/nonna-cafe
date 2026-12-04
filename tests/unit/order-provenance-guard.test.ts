import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const database = new DatabaseSync(":memory:");
const migrationsPath = join(process.cwd(), "migrations");
const timestamp = "2026-12-03T00:00:00.000Z";

function replayMigrations() {
  database.exec("PRAGMA foreign_keys = ON");
  const migrations = readdirSync(migrationsPath)
    .filter((file) => /^\d{4}_.+\.sql$/.test(file))
    .sort();
  for (const migration of migrations) {
    database.exec(readFileSync(join(migrationsPath, migration), "utf8"));
  }
}

function seedScope(isSynthetic: 0 | 1) {
  const suffix = isSynthetic ? "synthetic" : "actual";
  const operationId = `operation-${suffix}`;
  const sessionId = `session-${suffix}`;
  const tableId = `table-${suffix}`;

  database.prepare(`INSERT INTO zones
    (id, prefix, name_th, name_en, capacity, active, is_synthetic, created_at, updated_at)
    VALUES (?, ?, ?, ?, 4, 1, ?, ?, ?)`)
    .run(`zone-${suffix}`, isSynthetic ? "SYN" : "ACT", "ทดสอบ", "Test", isSynthetic, timestamp, timestamp);
  database.prepare(`INSERT INTO dining_tables
    (id, zone_id, table_number, display_id, capacity, qr_locator, is_synthetic, created_at, updated_at)
    VALUES (?, ?, 1, ?, 4, ?, ?, ?, ?)`)
    .run(tableId, `zone-${suffix}`, `T-${suffix}`, (isSynthetic ? "1" : "0").repeat(48), isSynthetic, timestamp, timestamp);
  database.prepare(`INSERT INTO dining_sessions
    (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
    VALUES (?, 'active', 2, 1, ?, ?, ?, ?)`)
    .run(sessionId, isSynthetic, isSynthetic ? 'test-owner' : 'actual-owner', timestamp, operationId);
  database.prepare(`INSERT INTO table_allocations
    (id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id)
    VALUES (?, ?, ?, 1, ?, ?, ?, ?)`)
    .run(`allocation-${suffix}`, sessionId, tableId, isSynthetic ? 'test-owner' : 'actual-owner', timestamp, isSynthetic, operationId);
  database.prepare(`UPDATE dining_tables SET operational_status = 'occupied', revision = 2 WHERE id = ?`)
    .run(tableId);
  database.prepare(`INSERT INTO guest_device_sessions
    (id, session_id, table_id, token_hash, device_limit, created_at, last_seen_at, is_synthetic)
    VALUES (?, ?, ?, ?, 20, ?, ?, ?)`)
    .run(`guest-${suffix}`, sessionId, tableId, (isSynthetic ? "1" : "0").repeat(64), timestamp, timestamp, isSynthetic);

  return { sessionId, guestSessionId: `guest-${suffix}`, isSynthetic };
}

function insertOrder(orderId: string, scope: ReturnType<typeof seedScope>) {
  database.prepare(`INSERT INTO orders
    (id, session_id, guest_device_session_id, entry_source, entered_by, idempotency_key, request_hash, status, revision,
     total_satang, currency, locale, is_synthetic, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'building', 0, 0, 'THB', 'en', ?, ?)`)
    .run(orderId, scope.sessionId, scope.isSynthetic ? scope.guestSessionId : null,
      scope.isSynthetic ? 'guest' : 'staff', scope.isSynthetic ? null : 'actual-owner',
      `idempotency-${orderId}`, "a".repeat(64), scope.isSynthetic, timestamp);
}

function seedMenu() {
  database.prepare(`INSERT INTO users
    (id, email, display_name, role, status, auth_provider, created_at, updated_at)
    VALUES ('test-owner', 'owner@example.test', 'Test Owner', 'owner', 'active', 'development', ?, ?)`)
    .run(timestamp, timestamp);
  database.prepare(`INSERT INTO users
    (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES ('actual-owner', 'actual-owner@example.test', 'Actual Owner', 'owner', 'active', 'development', ?, ?, 0)`)
    .run(timestamp, timestamp);
  database.prepare(`INSERT INTO account_auth_credentials
    (user_id, password_salt, password_hash, password_iterations, verified_email_hash, email_verified_at, updated_at)
    VALUES ('actual-owner', ?, ?, 100000, ?, ?, ?)`)
    .run('a'.repeat(32), 'b'.repeat(64), 'c'.repeat(64), timestamp, timestamp);
  database.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES ('actual-owner', 'email_password', 0, ?, ?)`)
    .run(timestamp, timestamp);
  database.prepare(`INSERT INTO actual_service_days
    (id, business_date, status, revision, opened_by, opened_at, last_operation_id, created_at, updated_at)
    VALUES ('actual-service-day', '2026-12-03', 'open', 1, 'actual-owner', ?, 'actual-service-day-open', ?, ?)`)
    .run(timestamp, timestamp, timestamp);

  const categories = [
    { id: "category-synthetic", slug: "synthetic-category", synthetic: 1 as const },
    { id: "category-actual", slug: "actual-category", synthetic: 0 as const },
  ];
  for (const category of categories) {
    database.prepare(`INSERT INTO menu_categories
      (id, slug, sort_order, active, state, revision, is_synthetic, created_at, updated_at, published_revision)
      VALUES (?, ?, 0, 1, 'published', 1, ?, ?, ?, 1)`)
      .run(category.id, category.slug, category.synthetic, timestamp, timestamp);
  }

  const items = [
    { id: "item-synthetic", slug: "synthetic-item", categoryId: "category-synthetic", synthetic: 1 as const },
    { id: "item-actual", slug: "actual-item", categoryId: "category-actual", synthetic: 0 as const },
    { id: "item-actual-synthetic-category", slug: "actual-item-synthetic-category", categoryId: "category-synthetic", synthetic: 0 as const },
    { id: "item-synthetic-actual-category", slug: "synthetic-item-actual-category", categoryId: "category-actual", synthetic: 1 as const },
  ];
  for (const item of items) {
    database.prepare(`INSERT INTO menu_items
      (id, slug, category_id, price_satang, available, sold_out, revision, published_revision,
       is_synthetic, created_at, updated_at)
      VALUES (?, ?, ?, 10000, 1, 0, 1, 1, ?, ?, ?)`)
      .run(item.id, item.slug, item.categoryId, item.synthetic, timestamp, timestamp);
    database.prepare(`INSERT INTO menu_item_revisions
      (item_id, revision, category_id, price_satang, available, sold_out, state, created_at,
       published_at, preparation_station)
      VALUES (?, 1, ?, 10000, 1, 0, 'published', ?, ?, 'food')`)
      .run(item.id, item.categoryId, timestamp, timestamp);
    database.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, state)
      VALUES (?, 1, 'en', ?, 'published')`)
      .run(item.id, `Menu item ${item.id}`);
  }
}

function insertOrderItem(orderId: string, menuItemId: string, isSynthetic: 0 | 1) {
  database.prepare(`INSERT INTO order_items
    (id, order_id, menu_item_id, menu_revision, item_name_snapshot, locale, preparation_station,
     unit_price_satang, quantity, line_total_satang, is_synthetic, created_at)
    VALUES (?, ?, ?, 1, ?, 'en', 'food', 10000, 1, 10000, ?, ?)`)
    .run(`order-item-${orderId}`, orderId, menuItemId, `Menu item ${menuItemId}`, isSynthetic, timestamp);
}

describe("order item provenance migration", () => {
  let syntheticScope: ReturnType<typeof seedScope>;
  let actualScope: ReturnType<typeof seedScope>;

  beforeAll(() => {
    replayMigrations();
    seedMenu();
    syntheticScope = seedScope(1);
    actualScope = seedScope(0);
  });
  afterAll(() => database.close());

  it.each([
    ["synthetic", "item-synthetic", 1],
    ["actual", "item-actual", 0],
  ] as const)("accepts matching %s order, item, and category provenance", (_name, menuItemId, provenance) => {
    const scope = provenance ? syntheticScope : actualScope;
    const orderId = `matching-${_name}`;
    insertOrder(orderId, scope);
    insertOrderItem(orderId, menuItemId, provenance);
    expect(database.prepare("SELECT is_synthetic FROM order_items WHERE id = ?").get(`order-item-${orderId}`))
      .toEqual({ is_synthetic: provenance });
  });

  it("accepts actual guest-origin orders only with an actual occupied-session device", () => {
    database.prepare(`INSERT INTO orders
      (id, session_id, guest_device_session_id, entry_source, entered_by, idempotency_key, request_hash,
       status, revision, total_satang, currency, locale, is_synthetic, created_at)
      VALUES ('actual-guest-order', ?, ?, 'guest', NULL, 'actual-guest-order-key', ?, 'building', 0, 0, 'THB', 'en', 0, ?)`)
      .run(actualScope.sessionId, actualScope.guestSessionId, "a".repeat(64), timestamp);
    expect(database.prepare("SELECT entry_source, is_synthetic FROM orders WHERE id='actual-guest-order'").get())
      .toEqual({ entry_source: "guest", is_synthetic: 0 });
    expect(() => database.prepare(`INSERT INTO orders
      (id, session_id, guest_device_session_id, entry_source, entered_by, idempotency_key, request_hash,
       status, revision, total_satang, currency, locale, is_synthetic, created_at)
      VALUES ('actual-guest-cross-scope', ?, ?, 'guest', NULL, 'actual-guest-cross-scope-key', ?, 'building', 0, 0, 'THB', 'en', 0, ?)`)
      .run(actualScope.sessionId, syntheticScope.guestSessionId, "b".repeat(64), timestamp))
      .toThrow(/order_session_not_available/);
  });

  it.each([
    ["synthetic order with actual item and synthetic category", "synthetic", "item-actual-synthetic-category", 1],
    ["actual order with synthetic item and actual category", "actual", "item-synthetic-actual-category", 0],
    ["synthetic order with synthetic item and actual category", "synthetic", "item-synthetic-actual-category", 1],
    ["actual order with actual item and synthetic category", "actual", "item-actual-synthetic-category", 0],
  ] as const)("rejects %s", (label, scopeName, menuItemId, orderProvenance) => {
    const scope = scopeName === "synthetic" ? syntheticScope : actualScope;
    const orderId = `mixed-${label.replaceAll(" ", "-")}`;
    insertOrder(orderId, scope);
    expect(() => insertOrderItem(orderId, menuItemId, orderProvenance))
      .toThrow(/menu_item_not_available_for_order/);
  });
});
