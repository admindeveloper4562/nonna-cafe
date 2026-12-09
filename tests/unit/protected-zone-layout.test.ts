import { describe, expect, it } from "vitest";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";
import { digest } from "../../src/modules/auth";
import worker from "../../src/worker";

const host = "https://staging-nonna.example.test";
const csrf = "protected-layout-csrf-token-123456";
const zoneBody = { prefix: "DINING", nameTh: "ห้องอาหาร", nameEn: "Dining", capacity: 40 };

async function setup(options: { enabled?: boolean; cmsEnabled?: boolean; appEnv?: "staging" | "production"; role?: "owner" | "manager"; capabilities?: string[] } = {}) {
  const queries: Array<{ sql: string; values: unknown[] }> = [];
  const batches: Array<Array<{ sql: string; values: unknown[] }>> = [];
  const email = "owner@example.test";
  const session = {
    sessionId: "protected-layout-session", csrfToken: csrf, authMethod: "email_password",
    verifiedEmailHash: await digest(email), id: "owner-1", email, displayName: "Owner", role: options.role ?? "owner",
  };
  const DB = {
    prepare(sql: string) {
      const query = {
        sql, values: [] as unknown[],
        bind(...values: unknown[]) { this.values = values; return this; },
        first: async () => {
          if (sql.includes("SELECT s.id AS sessionId")) return session;
          if (sql.includes("SELECT prefix, active FROM zones")) return { prefix: "DINING", active: 1 };
          if (sql.includes("SELECT COUNT(*) AS count, MIN(first_table.zone_id)")) {
            return { count: 1, minZone: "actual-zone", maxZone: "actual-zone", available: 1 };
          }
          return null;
        },
        all: async () => {
          if (sql.includes("FROM role_permissions")) {
            return { results: (options.capabilities ?? ["*"]).map((capability) => ({ capability })) };
          }
          queries.push(query);
          if (sql.includes("FROM zones WHERE is_synthetic = 0")) {
            return { results: [{ id: "actual-zone", prefix: "DINING", nameTh: "ห้องอาหาร", nameEn: "Dining", capacity: 40, active: 1, revision: 1, synthetic: 0 }] };
          }
          if (sql.includes("FROM dining_tables table_row")) {
            return { results: [{ id: "actual-table", zoneId: "actual-zone", tableNumber: 1, displayId: "DINING-1", capacity: 4,
              layoutX: 50, layoutY: 50, qrLocator: "a".repeat(48), status: "available", revision: 1, synthetic: 0 }] };
          }
          if (sql.includes("FROM table_compatibility compatibility")) return { results: [] };
          return { results: [] };
        },
        run: async () => ({ meta: { changes: 1 } }),
      };
      queries.push(query);
      return query;
    },
    async batch(statements: Array<{ sql: string; values: unknown[] }>) {
      batches.push(statements);
      return statements.map((statement) => ({ meta: { changes: statement.sql.includes("UPDATE zones SET prefix")
        && statement.values[0] !== "DINING" ? 0 : 1 } }));
    },
  } as unknown as D1Database;
  const appEnv = options.appEnv ?? "staging";
  const env = {
    APP_ENV: appEnv,
    ...(appEnv === "staging" ? { APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging" } : {}),
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_CMS_ENABLED: options.cmsEnabled === false ? "false" : "true",
    PROTECTED_ZONE_LAYOUT_ENABLED: options.enabled === false ? "false" : "true",
    PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", ASSETS: { fetch: () => new Response() }, DB,
  } as unknown as Env;
  return { env: appEnv === "staging" && options.cmsEnabled !== false ? isolatedActualTestEnv({ ...env }) : env, queries, batches };
}

function requestHeaders(mutation = false) {
  return {
    Cookie: "nonna_session=opaque-session",
    ...(mutation ? { Origin: host, "X-CSRF-Token": csrf, "Content-Type": "application/json" } : {}),
  };
}

describe("protected actual restaurant layout", () => {
  it("requires the owner CMS for configuration without enabling floor operations", async () => {
    const fixture = await setup({ enabled: false });
    const response = await worker.request(`${host}/api/v1/admin/protected/zones`, { headers: requestHeaders() }, fixture.env);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ synthetic: false });
  });

  it("fails closed when the protected owner CMS is disabled", async () => {
    const fixture = await setup({ cmsEnabled: false });
    const response = await worker.request(`${host}/api/v1/admin/protected/zones`, { headers: requestHeaders() }, fixture.env);
    expect(response.status).toBe(404);
    expect(fixture.queries).toHaveLength(0);
  });

  it("keeps actual layout staging-only and leaves legacy synthetic administration local-only", async () => {
    const production = await setup({ appEnv: "production" });
    const protectedResponse = await worker.request(`${host}/api/v1/admin/protected/zones`, { headers: requestHeaders() }, production.env);
    expect(protectedResponse.status).toBe(404);
    expect(production.queries).toHaveLength(0);

    const staging = await setup();
    const legacyResponse = await worker.request(`${host}/api/v1/admin/zones`, { headers: requestHeaders() }, staging.env);
    expect(legacyResponse.status).toBe(404);
  });

  it("returns only actual zones, tables and compatibility with no-store caching", async () => {
    const fixture = await setup({ role: "manager", capabilities: ["zones:read"] });
    const response = await worker.request(`${host}/api/v1/admin/protected/zones`, { headers: requestHeaders() }, fixture.env);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      synthetic: false,
      zones: [{ id: "actual-zone", synthetic: false, tables: [{ id: "actual-table", synthetic: false }] }],
      compatibility: [],
    });
    const statements = fixture.queries.map(({ sql }) => sql);
    expect(statements.some((sql) => sql.includes("FROM zones WHERE is_synthetic = 0"))).toBe(true);
    expect(statements.some((sql) => sql.includes("table_row.is_synthetic = 0 AND zones.is_synthetic = 0"))).toBe(true);
    expect(statements.some((sql) => sql.includes("compatibility.is_synthetic = 0")
      && sql.includes("first_table.is_synthetic = 0") && sql.includes("second_table.is_synthetic = 0"))).toBe(true);
  });

  it("requires manager capability and same-origin CSRF before changing actual layout", async () => {
    const denied = await setup({ role: "manager", capabilities: ["zones:read"] });
    const deniedResponse = await worker.request(`${host}/api/v1/admin/protected/zones`, {
      method: "POST", headers: requestHeaders(true), body: JSON.stringify(zoneBody),
    }, denied.env);
    expect(deniedResponse.status).toBe(403);
    expect(denied.batches).toHaveLength(0);

    const fixture = await setup({ enabled: false, role: "manager", capabilities: ["zones:write"] });
    const badCsrf = await worker.request(`${host}/api/v1/admin/protected/zones`, {
      method: "POST", headers: { ...requestHeaders(true), Origin: "https://attacker.example.test" }, body: JSON.stringify(zoneBody),
    }, fixture.env);
    expect(badCsrf.status).toBe(403);
    expect(fixture.batches).toHaveLength(0);

    const response = await worker.request(`${host}/api/v1/admin/protected/zones`, {
      method: "POST", headers: requestHeaders(true), body: JSON.stringify(zoneBody),
    }, fixture.env);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ synthetic: false, revision: 1 });
    expect(fixture.batches[0]?.[0].sql).toContain("VALUES (?, ?, ?, ?, ?, 1, 0, 1, ?, ?)");
    expect(fixture.batches[0]?.[1].sql).toContain("zones WHERE id = ? AND is_synthetic = 0 AND revision = ?");
    expect(JSON.parse(String(fixture.batches[0]?.[1].values[7]))).toMatchObject({ executionScope: "protected_actual" });
  });

  it("keeps the actual zone prefix immutable after tables exist while allowing other edits", async () => {
    const renamed = await setup();
    const rejected = await worker.request(`${host}/api/v1/admin/protected/zones/actual-zone`, {
      method: "PATCH", headers: requestHeaders(true),
      body: JSON.stringify({ ...zoneBody, prefix: "NEW", expectedRevision: 1, active: true }),
    }, renamed.env);
    expect(rejected.status).toBe(409);
    expect(renamed.batches[0]?.[0].sql).toContain("prefix = ? OR NOT EXISTS");
    expect(renamed.batches[0]?.[0].sql).toContain("table_row.is_synthetic = 0");

    const edited = await setup();
    const accepted = await worker.request(`${host}/api/v1/admin/protected/zones/actual-zone`, {
      method: "PATCH", headers: requestHeaders(true),
      body: JSON.stringify({ ...zoneBody, nameTh: "ห้องใหม่", expectedRevision: 1, active: true }),
    }, edited.env);
    expect(accepted.status).toBe(200);
    expect(edited.batches[0]?.[0].values[0]).toBe("DINING");
  });

  it("keeps table writes in actual provenance with revision and parent-zone guards", async () => {
    const fixture = await setup({ role: "owner" });
    const response = await worker.request(`${host}/api/v1/admin/protected/tables/actual-table`, {
      method: "PATCH", headers: requestHeaders(true),
      body: JSON.stringify({ capacity: 6, layoutX: 30, layoutY: 40, expectedRevision: 1 }),
    }, fixture.env);
    expect(response.status).toBe(200);
    const update = fixture.batches[0]?.[0].sql ?? "";
    expect(update).toContain("id = ? AND is_synthetic = 0 AND revision = ?");
    expect(update).toContain("zones WHERE id = dining_tables.zone_id AND is_synthetic = 0");
    expect(fixture.batches[0]?.[1].sql).toContain("dining_tables WHERE id = ? AND is_synthetic = 0 AND revision = ?");
  });

  it("creates permanent table locators only under actual zones and records actual compatibility", async () => {
    const fixture = await setup({ role: "manager", capabilities: ["zones:write"] });
    const tableResponse = await worker.request(`${host}/api/v1/admin/protected/zones/actual-zone/tables`, {
      method: "POST", headers: requestHeaders(true),
      body: JSON.stringify({ tableNumber: 2, capacity: 4, layoutX: 30, layoutY: 60 }),
    }, fixture.env);
    expect(tableResponse.status).toBe(201);
    const table = await tableResponse.json() as { synthetic: boolean; qrLocator: string };
    expect(table.synthetic).toBe(false);
    expect(table.qrLocator).toMatch(/^[a-f0-9]{48}$/);
    expect(fixture.batches[0]?.[0].sql).toContain("SELECT ?, zones.id, ?, ?, ?, ?, ?, ?, 0, ?, ? FROM zones");
    expect(fixture.batches[0]?.[0].sql).toContain("zones.is_synthetic = 0 AND zones.active = 1");

    const compatibility = await worker.request(`${host}/api/v1/admin/protected/table-compatibility`, {
      method: "POST", headers: requestHeaders(true), body: JSON.stringify({ tableId: "actual-table", compatibleTableId: "actual-table-2" }),
    }, fixture.env);
    expect(compatibility.status).toBe(201);
    expect(fixture.queries.some(({ sql }) => sql.includes("first_table.is_synthetic = 0 AND second_table.is_synthetic = 0"))).toBe(true);
    const compatibilityInsert = fixture.batches[1]?.[0].sql ?? "";
    expect(compatibilityInsert).toContain("SELECT ?, first_table.id, second_table.id, 1, 1, 0");
    expect(compatibilityInsert).toContain("first_zone.is_synthetic = 0");
    expect(compatibilityInsert).toContain("second_zone.is_synthetic = 0");
  });

  it("updates compatibility only for current actual table pairs and the expected revision", async () => {
    const fixture = await setup({ role: "owner" });
    const response = await worker.request(`${host}/api/v1/admin/protected/table-compatibility/compat-1`, {
      method: "PATCH", headers: requestHeaders(true), body: JSON.stringify({ expectedRevision: 1, active: false }),
    }, fixture.env);
    expect(response.status).toBe(200);
    const update = fixture.batches[0]?.[0].sql ?? "";
    expect(update).toContain("id = ? AND is_synthetic = 0 AND revision = ?");
    expect(update).toContain("first_table.is_synthetic = 0");
    expect(update).toContain("second_table.is_synthetic = 0");
    expect(fixture.batches[0]?.[1].sql).toContain("table_compatibility WHERE id = ? AND is_synthetic = 0 AND revision = ?");
  });
});
