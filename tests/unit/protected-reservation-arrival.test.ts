import { describe, expect, it } from "vitest";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";
import { digest } from "../../src/modules/auth";
import worker from "../../src/worker";

const host = "https://staging-nonna.example.test";
const csrf = "protected-arrival-csrf-token-123456";
const reservationId = "00000000-0000-4000-8000-000000000501";
const tableId = "00000000-0000-4000-8000-000000000601";
const now = "2026-12-03T12:00:00.000Z";

async function setup(options: { enabled?: boolean; appEnv?: "staging" | "production"; capabilities?: string[]; changesAt?: number;
  openActualServiceDay?: boolean; batchError?: string; sessionInsertChanges?: number; sessionInsertMissing?: boolean } = {}) {
  const queries: Array<{ sql: string; values: unknown[] }> = [];
  const batches: Array<Array<{ sql: string; values: unknown[] }>> = [];
  const email = "owner@example.test";
  const session = { sessionId: "protected-arrival-session", csrfToken: csrf, authMethod: "email_password",
    verifiedEmailHash: await digest(email), id: "owner-1", email, displayName: "Owner", role: "owner" };
  const table = { id: tableId, zoneId: "actual-zone", displayId: "DINING-1", capacity: 4, status: "available", revision: 1, zoneActive: 1 };
  const reservation = { id: reservationId, reference: "NNA-20261203-0001", locale: "en", businessDate: "2026-12-03",
    requestedTimeLocal: "19:00", partySize: 3, status: "confirmed", updatedAt: now, revision: 2,
    zoneId: "actual-zone", zoneNameTh: "ห้องอาหาร", zoneNameEn: "Dining", createdAt: now, guestName: "Guest",
    contactType: "phone", contactValue: "+66812345678", specialRequest: null };
  class Statement {
    values: unknown[] = [];
    constructor(readonly sql: string) {}
    bind(...values: unknown[]) { this.values = values; return this; }
    async first<T>() {
      queries.push({ sql: this.sql, values: this.values });
      if (this.values.includes("operational_emergency_suspension")) return {
        revision: 1, valueJson: JSON.stringify({ suspendedModules: [], reasonCode: null }), updatedAt: now,
      } as T;
      if (this.sql.includes("SELECT s.id AS sessionId")) return session as T;
      if (this.sql.includes("SELECT request.party_size AS partySize")) return { partySize: 3, zoneId: "actual-zone" } as T;
      if (this.sql.includes("SELECT request.status, request.revision")) return { status: "confirmed", revision: 2, businessDate: "2026-12-03", partySize: 3, zoneId: "actual-zone" } as T;
      if (this.sql.includes("FROM actual_service_days")) {
        return options.openActualServiceDay === false ? null : { id: "actual-service-day-1" } as T;
      }
      if (this.sql.includes("request.id = ? AND request.is_synthetic = 0 AND request.status IN")) return reservation as T;
      return null;
    }
    async all<T>() {
      queries.push({ sql: this.sql, values: this.values });
      if (this.sql.includes("FROM role_permissions")) return { results: (options.capabilities ?? ["*"]).map((capability) => ({ capability })) as T[] };
      if (this.sql.includes("FROM zones") && this.sql.includes("WHERE is_synthetic = 0")) {
        return { results: [{ id: "actual-zone", nameTh: "ห้องอาหาร", nameEn: "Dining" }] as T[] };
      }
      if (this.sql.includes("FROM reservation_requests request")) return { results: [reservation] as T[] };
      if (this.sql.includes("FROM dining_tables table_row JOIN zones")) return { results: [table] as T[] };
      return { results: [] as T[] };
    }
    async run() { queries.push({ sql: this.sql, values: this.values }); return { meta: { changes: 1 } }; }
  }
  const DB = {
    prepare(sql: string) { return new Statement(sql); },
    async batch(statements: Statement[]) {
      batches.push(statements.map(({ sql, values }) => ({ sql, values })));
      if (options.batchError) throw new Error(options.batchError);
      return statements.map((statement, index) => ({
        results: index === 0 && !options.sessionInsertMissing ? [{ id: statement.values[0] }] : [],
        meta: { changes: index === 0 ? options.sessionInsertChanges ?? 1 : index === options.changesAt ? 0 : 1 },
      }));
    },
  } as unknown as D1Database;
  const appEnv = options.appEnv ?? "staging";
  const env = {
    APP_ENV: appEnv,
    ...(appEnv === "staging" ? { APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging" } : {}),
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_ACTUAL_ARRIVALS_ENABLED: options.enabled === false ? "false" : "true",
    PROTECTED_ACTUAL_RESERVATIONS_ENABLED: options.enabled === false ? "false" : "true",
    DB, PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", ASSETS: { fetch: () => new Response() },
  } as unknown as Env;
  return { env: appEnv === "staging" && options.enabled !== false ? isolatedActualTestEnv({ ...env }) : env, queries, batches };
}

function headers(mutation = false) {
  return { Cookie: "nonna_session=opaque-session",
    ...(mutation ? { Origin: host, "X-CSRF-Token": csrf, "Content-Type": "application/json" } : {}) };
}

describe("protected actual reservation arrival", () => {
  it("fails closed when its feature flag is off and keeps the legacy route local-only", async () => {
    const disabled = await setup({ enabled: false });
    const response = await worker.request(`${host}/api/v1/staff/protected/reservations?date=2026-12-03`, { headers: headers() }, disabled.env);
    expect(response.status).toBe(404);
    expect(disabled.queries).toHaveLength(0);

    const staging = await setup();
    const legacy = await worker.request(`${host}/api/v1/staff/reservations?date=2026-12-03`, { headers: headers() }, staging.env);
    expect(legacy.status).toBe(404);

    const production = await setup({ appEnv: "production" });
    const protectedResponse = await worker.request(`${host}/api/v1/staff/protected/reservations?date=2026-12-03`, { headers: headers() }, production.env);
    expect(protectedResponse.status).toBe(404);
    expect(production.queries).toHaveLength(0);
  });

  it("returns protected actual reservations and only considers actual tables and compatibility", async () => {
    const fixture = await setup({ capabilities: ["reservations:read", "reservations:write"] });
    const list = await worker.request(`${host}/api/v1/staff/protected/reservations?date=2026-12-03`, { headers: headers() }, fixture.env);
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({ synthetic: false,
      zones: [{ id: "actual-zone", nameTh: "ห้องอาหาร", synthetic: false }],
      items: [{ synthetic: false, id: reservationId }] });
    expect(fixture.queries.some(({ sql }) => sql.includes("request.is_synthetic = 0") && sql.includes("source_zone.is_synthetic = 0"))).toBe(true);
    const actualZonesQuery = fixture.queries.find(({ sql }) => sql.includes("FROM zones") && sql.includes("ORDER BY prefix"));
    expect(actualZonesQuery).toBeDefined();
    expect(actualZonesQuery?.sql).toContain("is_synthetic = 0");
    expect(actualZonesQuery?.sql).toContain("active = 1");

    const detail = await worker.request(`${host}/api/v1/staff/protected/reservations/${reservationId}`, { headers: headers() }, fixture.env);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ synthetic: false, id: reservationId, contactValue: "+66812345678" });
    const detailQuery = fixture.queries.find(({ sql }) => sql.includes("request.id = ? AND request.is_synthetic = 0")
      && sql.includes("request.status IN ('pending', 'confirmed', 'arrived')"));
    expect(detailQuery).toBeDefined();
    expect(detailQuery?.sql).toContain("request.is_synthetic = 0");
    expect(detailQuery?.sql).toContain("request.status = 'pending' OR EXISTS");

    const options = await worker.request(`${host}/api/v1/staff/protected/reservations/${reservationId}/arrival-options`, { headers: headers() }, fixture.env);
    const optionsBody = await options.json();
    expect(options.status, JSON.stringify(optionsBody)).toBe(200);
    expect(optionsBody).toMatchObject({ synthetic: false, zoneId: "actual-zone", tables: [{ id: tableId }], assignedTableIds: [] });
    const tableQuery = fixture.queries.find(({ sql }) => sql.includes("FROM dining_tables table_row JOIN zones"));
    expect(tableQuery?.sql).toContain("table_row.is_synthetic = 0");
    expect(tableQuery?.sql).toContain("zones.is_synthetic = 0");
    const compatibilityQuery = fixture.queries.find(({ sql }) => sql.includes("FROM table_compatibility pair"));
    expect(compatibilityQuery?.sql).toContain("pair.is_synthetic = 0");
    expect(compatibilityQuery?.sql).toContain("first_table.is_synthetic = 0");
    expect(compatibilityQuery?.sql).toContain("second_table.is_synthetic = 0");
  });

  it("requires capability and same-origin CSRF before an actual arrival mutation", async () => {
    const denied = await setup({ capabilities: ["reservations:read"] });
    const forbidden = await worker.request(`${host}/api/v1/staff/protected/reservations/${reservationId}/arrive`, {
      method: "POST", headers: headers(true), body: JSON.stringify({ expectedRevision: 2, tableIds: [tableId] }),
    }, denied.env);
    expect(forbidden.status).toBe(403);
    expect(denied.batches).toHaveLength(0);

    const csrfFixture = await setup();
    const csrfFailure = await worker.request(`${host}/api/v1/staff/protected/reservations/${reservationId}/arrive`, {
      method: "POST", headers: { ...headers(true), Origin: "https://attacker.example.test" },
      body: JSON.stringify({ expectedRevision: 2, tableIds: [tableId] }),
    }, csrfFixture.env);
    expect(csrfFailure.status).toBe(403);
    expect(csrfFixture.batches).toHaveLength(0);
  });

  it("requires an open actual service day for the reservation business date", async () => {
    const fixture = await setup({ openActualServiceDay: false });
    const response = await worker.request(`${host}/api/v1/staff/protected/reservations/${reservationId}/arrive`, {
      method: "POST", headers: headers(true), body: JSON.stringify({ expectedRevision: 2, tableIds: [tableId] }),
    }, fixture.env);
    expect(response.status).toBe(409);
    expect(fixture.queries.some(({ sql, values }) => sql.includes("FROM actual_service_days")
      && sql.includes("business_date = ? AND status = 'open'") && values[0] === "2026-12-03")).toBe(true);
    expect(fixture.batches).toHaveLength(0);
  });

  it("atomically opens an actual dining session, assigns actual tables and records audited arrival", async () => {
    const fixture = await setup({ capabilities: ["reservations:write"], sessionInsertChanges: 2 });
    const response = await worker.request(`${host}/api/v1/staff/protected/reservations/${reservationId}/arrive`, {
      method: "POST", headers: headers(true), body: JSON.stringify({ expectedRevision: 2, tableIds: [tableId] }),
    }, fixture.env);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ synthetic: false, id: reservationId, status: "arrived", revision: 3, tableCount: 1 });
    const batch = fixture.batches[0] ?? [];
    expect(batch.some(({ sql }) => sql.includes("INSERT INTO dining_sessions") && sql.includes("request.party_size, 1, 0, ?")
      && sql.includes("RETURNING id"))).toBe(true);
    expect(batch.some(({ sql }) => sql.includes("INSERT INTO table_allocations") && sql.includes("VALUES (?, ?, ?, ?, ?, ?, 0, ?)"))).toBe(true);
    expect(batch.some(({ sql }) => sql.includes("UPDATE dining_tables") && sql.includes("is_synthetic = 0") && sql.includes("revision = ?"))).toBe(true);
    expect(batch.some(({ sql }) => sql.includes("UPDATE reservation_requests") && sql.includes("is_synthetic = 0") && sql.includes("revision = ?"))).toBe(true);
    expect(batch.some(({ sql }) => sql.includes("INSERT INTO reservation_events") && sql.includes("request.is_synthetic = 0"))).toBe(true);
    expect(batch.every(({ sql }) => !sql.includes("notification_outbox"))).toBe(true);
    expect(batch.every(({ sql }) => !sql.includes("is_synthetic = 1"))).toBe(true);
    expect(batch.some(({ sql, values }) => sql.includes("INSERT INTO audit_events") && String(values.at(-1)).includes("protected_actual"))).toBe(true);
    const selection = fixture.queries.find(({ sql }) => sql.includes("table_row.id IN"));
    expect(selection?.sql).toContain("table_row.is_synthetic = ? AND zones.is_synthetic = ?");
    expect(selection?.values.slice(-2)).toEqual([0, 0]);
  });

  it("requires the direct returned session row even when trigger-inclusive changes are nonzero", async () => {
    const fixture = await setup({ sessionInsertChanges: 2, sessionInsertMissing: true });
    const response = await worker.request(`${host}/api/v1/staff/protected/reservations/${reservationId}/arrive`, {
      method: "POST", headers: headers(true), body: JSON.stringify({ expectedRevision: 2, tableIds: [tableId] }),
    }, fixture.env);
    expect(response.status).toBe(409);
  });

  it("does not claim arrival success when a revision-guarded batch write loses", async () => {
    const fixture = await setup({ changesAt: 4 });
    const response = await worker.request(`${host}/api/v1/staff/protected/reservations/${reservationId}/arrive`, {
      method: "POST", headers: headers(true), body: JSON.stringify({ expectedRevision: 2, tableIds: [tableId] }),
    }, fixture.env);
    expect(response.status).toBe(409);
    expect(fixture.batches).toHaveLength(1);
  });

  it("maps a concurrent actual service-day close guard to conflict", async () => {
    const fixture = await setup({ batchError: "actual_service_day_required" });
    const response = await worker.request(`${host}/api/v1/staff/protected/reservations/${reservationId}/arrive`, {
      method: "POST", headers: headers(true), body: JSON.stringify({ expectedRevision: 2, tableIds: [tableId] }),
    }, fixture.env);
    expect(response.status).toBe(409);
    expect(fixture.batches).toHaveLength(1);
  });
});
