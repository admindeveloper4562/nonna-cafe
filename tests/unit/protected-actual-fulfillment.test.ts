import { describe, expect, it } from "vitest";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";
import { digest } from "../../src/modules/auth";
import worker from "../../src/worker";

const host = "https://staging-nonna.example.test";
const csrf = "protected-actual-operations-csrf-token-123";
const itemId = "50b12483-33d5-4ee8-9cf9-58eb0ef23f22";

async function setup(options: { fulfillment?: boolean; tables?: boolean; serviceDay?: boolean; kitchen?: boolean;
  capabilities?: string[]; status?: string; revision?: number } = {}) {
  const queries: Array<{ sql: string; values: unknown[] }> = [];
  const batches: Array<Array<{ sql: string; values: unknown[] }>> = [];
  const email = "owner@example.test";
  const session = {
    sessionId: "protected-operations-session", csrfToken: csrf, authMethod: "email_password",
    verifiedEmailHash: await digest(email), id: "owner-1", email, displayName: "Owner", role: "owner",
  };
  const DB = {
    prepare(sql: string) {
      const query = {
        sql, values: [] as unknown[],
        bind(...values: unknown[]) { this.values = values; return this; },
        first: async () => {
          queries.push(query);
          if (sql.includes("SELECT s.id AS sessionId")) return session;
          if (sql.includes("SELECT 1 FROM actual_service_days")) return { 1: 1 };
          if (sql.includes("SELECT item.id, item.order_id AS orderId")) return {
            id: itemId, orderId: "actual-order-1", itemStatus: "ready", itemRevision: 2, quantity: 2,
            revision: 3, pickedUpQuantity: 0, deliveredQuantity: 0,
          };
          if (sql.includes("SELECT table_row.operational_status AS status")) return {
            status: options.status ?? "needs_cleaning", revision: options.revision ?? 4,
          };
          return null;
        },
        all: async () => {
          queries.push(query);
          if (sql.includes("FROM role_permissions")) {
            return { results: (options.capabilities ?? ["fulfillment:read", "fulfillment:write", "tables:clean", "tables:manage"]).map((capability) => ({ capability })) };
          }
          if (sql.includes("FROM order_items item JOIN order_item_fulfillment")) return { results: [{
            id: itemId, itemName: "ข้าวผัด", quantity: 2, specialInstructions: "", takeaway: 0,
            optionSnapshotJson: "[]", locale: "th-TH", status: "ready", pickedUpQuantity: 0,
            deliveredQuantity: 0, revision: 3, createdAt: "2026-12-04T01:00:00.000Z", tableDisplay: "A-1", zoneNames: "ห้องอาหาร",
          }] };
          if (sql.includes("FROM dining_tables table_row JOIN zones zone")) return { results: [{
            id: "actual-table", zoneId: "actual-zone", zoneName: "ห้องอาหาร", displayId: "A-1", capacity: 4,
            layoutX: 50, layoutY: 50, status: "needs_cleaning", revision: 4,
          }] };
          return { results: [] };
        },
        run: async () => ({ meta: { changes: 1 } }),
      };
      return query;
    },
    async batch(statements: Array<{ sql: string; values: unknown[] }>) {
      batches.push(statements);
      return statements.map(() => ({ meta: { changes: 1 } }));
    },
  } as unknown as D1Database;
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_CMS_ENABLED: "true",
    PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_ZONE_LAYOUT_ENABLED: "true",
    PROTECTED_STAFF_ORDERING_ENABLED: "true", PROTECTED_SERVICE_DAYS_ENABLED: options.serviceDay === false ? "false" : "true",
    PROTECTED_ACTUAL_KITCHEN_ENABLED: options.kitchen === false ? "false" : "true",
    PROTECTED_ACTUAL_FULFILLMENT_ENABLED: options.fulfillment === false ? "false" : "true",
    PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED: options.tables === false ? "false" : "true",
    PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", ASSETS: { fetch: () => new Response() }, DB,
  } as unknown as Env;
  return { env: options.fulfillment === false || options.serviceDay === false ? env
    : isolatedActualTestEnv({ ...env, PUBLIC_ORIGIN: host }), queries, batches };
}

function headers(mutation = false, origin = host) {
  return {
    Cookie: "nonna_session=opaque-session",
    ...(mutation ? { Origin: origin, "X-CSRF-Token": csrf, "Content-Type": "application/json" } : {}),
  };
}

describe("protected actual food fulfillment and table cleaning", () => {
  it("fails closed when protected actual fulfillment is disabled", async () => {
    const fixture = await setup({ fulfillment: false });
    const response = await worker.request(`${host}/api/v1/staff/protected/actual/fulfillment/orders`, { headers: headers() }, fixture.env);
    expect(response.status).toBe(404);
    expect(fixture.queries).toHaveLength(0);
  });

  it("fails closed when a declared service-day prerequisite is disabled", async () => {
    const fixture = await setup({ serviceDay: false });
    const response = await worker.request(`${host}/api/v1/staff/protected/actual/fulfillment/orders`, { headers: headers() }, fixture.env);
    expect(response.status).toBe(404);
    expect(fixture.queries).toHaveLength(0);
  });

  it("lists only actual orders attributed to an open actual service day", async () => {
    const fixture = await setup();
    const response = await worker.request(`${host}/api/v1/staff/protected/actual/fulfillment/orders`, { headers: headers() }, fixture.env);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ synthetic: false, items: [{ id: itemId, tableDisplay: "A-1" }] });
    const sql = fixture.queries.map(({ sql }) => sql).join("\n");
    expect(sql).toContain("item.is_synthetic = 0");
    expect(sql).toContain("order_row.is_synthetic = 0");
    expect(sql).toContain("session.is_synthetic = 0");
    expect(sql).toContain("allocation.is_synthetic = 0");
    expect(sql).toContain("actual_service_day_attributions");
    expect(sql).toContain("day.status = 'open'");
  });

  it("records an actual pickup with scoped state changes and audited provenance", async () => {
    const fixture = await setup();
    const response = await worker.request(`${host}/api/v1/staff/protected/actual/fulfillment/items/${itemId}/action`, {
      method: "POST", headers: headers(true), body: JSON.stringify({ expectedRevision: 3, action: "pickup", quantity: 1 }),
    }, fixture.env);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: itemId, pickedUpQuantity: 1, deliveredQuantity: 0, revision: 4 });
    expect(fixture.batches).toHaveLength(1);
    const statements = fixture.batches[0] ?? [];
    expect(statements[0]?.sql).toContain("item.is_synthetic = 0");
    expect(statements[0]?.sql).toContain("day.status = 'open'");
    expect(statements.at(-1)?.values.some((value) => typeof value === "string" && value.includes('"executionScope":"protected_actual"'))).toBe(true);
  });

  it("requires actual scope, cleaning capability, CSRF and a current table revision", async () => {
    const disabled = await setup({ tables: false });
    const hidden = await worker.request(`${host}/api/v1/staff/protected/actual/tables/cleaning`, { headers: headers() }, disabled.env);
    expect(hidden.status).toBe(404);
    expect(disabled.queries).toHaveLength(0);

    const badOrigin = await setup();
    const rejected = await worker.request(`${host}/api/v1/staff/protected/actual/tables/actual-table/status`, {
      method: "POST", headers: headers(true, "https://attacker.example.test"),
      body: JSON.stringify({ expectedRevision: 4, nextStatus: "cleaning", reasonCode: "cleaning_started" }),
    }, badOrigin.env);
    expect(rejected.status).toBe(403);
    expect(badOrigin.batches).toHaveLength(0);

    const conflict = await setup({ revision: 5 });
    const stale = await worker.request(`${host}/api/v1/staff/protected/actual/tables/actual-table/status`, {
      method: "POST", headers: headers(true),
      body: JSON.stringify({ expectedRevision: 4, nextStatus: "cleaning", reasonCode: "cleaning_started" }),
    }, conflict.env);
    expect(stale.status).toBe(409);
    expect(conflict.batches).toHaveLength(0);
  });

  it("moves an actual table through its audited cleaning transition", async () => {
    const fixture = await setup();
    const response = await worker.request(`${host}/api/v1/staff/protected/actual/tables/actual-table/status`, {
      method: "POST", headers: headers(true),
      body: JSON.stringify({ expectedRevision: 4, nextStatus: "cleaning", reasonCode: "cleaning_started" }),
    }, fixture.env);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "cleaning", revision: 5 });
    expect(fixture.batches[0]?.[0]?.sql).toContain("dining_tables SET operational_status = ?");
    expect(fixture.batches[0]?.[0]?.sql).toContain("is_synthetic = 0");
    expect(fixture.batches[0]?.[1]?.values.some((value) => typeof value === "string" && value.includes('"executionScope":"protected_actual"'))).toBe(true);
  });
});
