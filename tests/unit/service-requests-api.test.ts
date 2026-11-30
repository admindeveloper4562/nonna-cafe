import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { serviceRequestsApi } from "../../src/modules/service-requests";
import { zoneLayoutApi } from "../../src/modules/zone-layout";

const databases: DatabaseSync[] = [];

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values as never[]) as T | undefined) ?? null; }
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
    CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT, display_name TEXT, role TEXT, status TEXT, auth_provider TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY, user_id TEXT, token_hash TEXT, csrf_token TEXT, issued_at TEXT, expires_at TEXT,
      last_seen_at TEXT, revoked_at TEXT, auth_method TEXT);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY, user_id TEXT, classification TEXT, employment_status TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT PRIMARY KEY, activated_at TEXT, pin_hash TEXT);
    CREATE TABLE role_permissions(role TEXT, capability TEXT, PRIMARY KEY(role, capability));
    CREATE TABLE audit_events(id TEXT PRIMARY KEY, actor_id TEXT, action TEXT, entity_type TEXT, entity_id TEXT,
      request_id TEXT, occurred_at TEXT, details_json TEXT);
    CREATE TABLE zones(id TEXT PRIMARY KEY, name_th TEXT, active INTEGER, is_synthetic INTEGER);
    CREATE TABLE dining_tables(id TEXT PRIMARY KEY, zone_id TEXT, display_id TEXT, operational_status TEXT,
      revision INTEGER, updated_at TEXT, is_synthetic INTEGER);
    CREATE TABLE dining_sessions(id TEXT PRIMARY KEY, status TEXT, party_size INTEGER, revision INTEGER, is_synthetic INTEGER,
      opened_by TEXT, opened_at TEXT, closed_by TEXT, closed_at TEXT, last_operation_id TEXT);
    CREATE TABLE table_allocations(id TEXT PRIMARY KEY, session_id TEXT, table_id TEXT, table_revision INTEGER,
      allocated_by TEXT, allocated_at TEXT, released_by TEXT, released_at TEXT, release_reason TEXT, is_synthetic INTEGER,
      operation_id TEXT, released_by_operation_id TEXT);
    CREATE TABLE guest_device_sessions(id TEXT PRIMARY KEY, session_id TEXT, table_id TEXT, token_hash TEXT, revoked_at TEXT, is_synthetic INTEGER);
    CREATE TABLE orders(id TEXT PRIMARY KEY, session_id TEXT, status TEXT, is_synthetic INTEGER);
    CREATE TABLE bills(id TEXT PRIMARY KEY, session_id TEXT, bill_reference TEXT, status TEXT, is_synthetic INTEGER);
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0045_service_requests.sql"), "utf8"));
  const db = {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      sqlite.exec("BEGIN");
      try {
        const result = [];
        for (const statement of statements as unknown as SqliteStatement[]) result.push(await statement.run());
        sqlite.exec("COMMIT");
        return result;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  const now = new Date().toISOString();
  const expiry = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const staffToken = "staff-service-request-token";
  const managerToken = "manager-service-request-token";
  const cookToken = "cook-service-request-token";
  for (const [id, role, token] of [
    ["manager-1", "manager", managerToken], ["receptionist-1", "staff", staffToken], ["cook-1", "staff", cookToken],
  ] as const) {
    sqlite.prepare("INSERT INTO users VALUES (?, ?, ?, ?, 'active', 'development')").run(id, `${id}@example.test`, id, role);
    sqlite.prepare(`INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'development')`).run(
      `session-${id}`, id, hash(token), `csrf-${id}`, now, expiry, now,
    );
  }
  sqlite.prepare("INSERT INTO role_permissions VALUES ('staff','reservations:read')").run();
  sqlite.prepare("INSERT INTO role_permissions VALUES ('staff','dining:write')").run();
  sqlite.prepare("INSERT INTO employee_records VALUES ('employee-r','receptionist-1','R','active'),('employee-c','cook-1','C','active')").run();
  sqlite.prepare("INSERT INTO zones VALUES ('zone-1','โซนจำลอง',1,1)").run();
  sqlite.prepare(`INSERT INTO dining_tables VALUES ('table-1','zone-1','Z-01','occupied',1,?,1)`).run(now);
  sqlite.prepare(`INSERT INTO dining_sessions VALUES ('session-1','active',2,1,1,'receptionist-1',?,NULL,NULL,'operation-1')`).run(now);
  sqlite.prepare(`INSERT INTO table_allocations VALUES ('allocation-1','session-1','table-1',1,'receptionist-1',?,NULL,NULL,NULL,1,'operation-1',NULL)`).run(now);
  const guestToken = "a".repeat(64);
  sqlite.prepare("INSERT INTO guest_device_sessions VALUES ('guest-1','session-1','table-1',?,NULL,1)").run(hash(guestToken));
  return { sqlite, db, guestToken, managerToken, staffToken, cookToken };
}

function hash(value: string) { return createHash("sha256").update(value).digest("hex"); }

function testApp() {
  const app = new Hono<{ Bindings: Env; Variables: { requestId: string } }>();
  app.use("*", async (context, next) => { context.set("requestId", "service-request-test"); await next(); });
  app.route("/api/v1", serviceRequestsApi);
  app.route("/api/v1", zoneLayoutApi);
  return app;
}

function env(db: D1Database) { return { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as unknown as Env; }

function guestRequest(token: string, init: RequestInit = {}) {
  return {
    ...init,
    headers: {
      Origin: "http://localhost", Cookie: `nonna_guest=${token}`,
      ...(init.headers as Record<string, string> | undefined),
    },
  };
}

function staffRequest(token: string, userId: string, init: RequestInit = {}) {
  return {
    ...init,
    headers: {
      Origin: "http://localhost", Cookie: `nonna_session=${token}`, "X-CSRF-Token": `csrf-${userId}`,
      ...(init.headers as Record<string, string> | undefined),
    },
  };
}

afterEach(() => { for (const database of databases.splice(0)) database.close(); });

describe("table service requests", () => {
  it("persists an idempotent guest request without leaking the internal session ID, then enforces receptionist lifecycle and audit", async () => {
    const { sqlite, db, guestToken, staffToken } = createDatabase();
    const app = testApp();
    const key = "guest-request-key-0001";
    const post = () => app.request("http://localhost/api/v1/public/service-requests", guestRequest(guestToken, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ type: "plates", quantity: 2 }),
    }), env(db));
    const created = await post();
    expect(created.status).toBe(201);
    const receipt = await created.json() as { id: string; type: string; quantity: number; status: string; pricingState: string; unitPriceSatang: number | null; totalSatang: number | null };
    expect(receipt).toMatchObject({ type: "plates", quantity: 2, status: "requested", pricingState: "no_charge", unitPriceSatang: 0, totalSatang: 0 });
    expect(receipt).not.toHaveProperty("sessionId");
    const replay = await post();
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ id: receipt.id, revision: 1 });
    const guestHistory = await app.request("http://localhost/api/v1/public/service-requests", guestRequest(guestToken), env(db));
    const guestHistoryBody = await guestHistory.json() as { requests: Array<Record<string, unknown>> };
    expect(guestHistoryBody.requests[0]).not.toHaveProperty("sessionId");
    const mismatch = await app.request("http://localhost/api/v1/public/service-requests", guestRequest(guestToken, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ type: "utensils", quantity: 2 }),
    }), env(db));
    expect(mismatch.status).toBe(409);

    const staff = await app.request("http://localhost/api/v1/staff/service-requests", staffRequest(staffToken, "receptionist-1"), env(db));
    expect(staff.status).toBe(200);
    expect(await staff.json()).toMatchObject({ requests: [{ type: "plates", tableDisplay: "Z-01", sessionId: "session-1" }] });
    const actionPath = `http://localhost/api/v1/staff/service-requests/${receipt.id}/action`;
    const acknowledgeKey = "staff-service-action-01";
    const acknowledge = await app.request(actionPath, staffRequest(staffToken, "receptionist-1", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": acknowledgeKey },
      body: JSON.stringify({ action: "acknowledge", expectedRevision: 1 }),
    }), env(db));
    expect(acknowledge.status).toBe(200);
    expect(await acknowledge.json()).toMatchObject({ status: "acknowledged", revision: 2 });
    const replayAction = await app.request(actionPath, staffRequest(staffToken, "receptionist-1", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": acknowledgeKey },
      body: JSON.stringify({ action: "acknowledge", expectedRevision: 1 }),
    }), env(db));
    expect(replayAction.status).toBe(200);
    expect(await replayAction.json()).toMatchObject({ status: "acknowledged", revision: 2 });
    const stale = await app.request(actionPath, staffRequest(staffToken, "receptionist-1", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "staff-service-action-02" },
      body: JSON.stringify({ action: "complete", expectedRevision: 1 }),
    }), env(db));
    expect(stale.status).toBe(409);
    const complete = await app.request(actionPath, staffRequest(staffToken, "receptionist-1", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "staff-service-action-03" },
      body: JSON.stringify({ action: "complete", expectedRevision: 2 }),
    }), env(db));
    expect(complete.status).toBe(200);
    expect(await complete.json()).toMatchObject({ status: "completed", revision: 3 });
    expect(sqlite.prepare("SELECT count(*) AS count FROM service_request_events WHERE service_request_id = ?").get(receipt.id)).toMatchObject({ count: 3 });
    expect(sqlite.prepare("SELECT count(*) AS count FROM audit_events WHERE entity_type = 'service_request' AND entity_id = ?").get(receipt.id)).toMatchObject({ count: 3 });
  });

  it("keeps ice and takeaway requests unpriced and blocks fulfillment until policy is configured", async () => {
    const { db, guestToken, staffToken } = createDatabase();
    const app = testApp();
    const water = await app.request("http://localhost/api/v1/public/service-requests", guestRequest(guestToken, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "guest-water-request-01" },
      body: JSON.stringify({ type: "water" }),
    }), env(db));
    expect(water.status).toBe(422);

    for (const [type, key, acknowledgementKey, completionKey] of [
      ["ice", "guest-ice-request-key-01", "ice-acknowledge-key-01", "ice-complete-key-0001"],
      ["takeaway_packaging", "guest-takeaway-request-01", "takeaway-acknowledge-1", "takeaway-complete-01"],
    ] as const) {
      const response = await app.request("http://localhost/api/v1/public/service-requests", guestRequest(guestToken, {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ type }),
      }), env(db));
      const receipt = await response.json() as { id: string };
      expect(response.status).toBe(201);
      expect(receipt).toMatchObject({ type, status: "requested", pricingState: "awaiting_policy", unitPriceSatang: null, totalSatang: null });
      await app.request(`http://localhost/api/v1/staff/service-requests/${receipt.id}/action`, staffRequest(staffToken, "receptionist-1", {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": acknowledgementKey },
        body: JSON.stringify({ action: "acknowledge", expectedRevision: 1 }),
      }), env(db));
      const complete = await app.request(`http://localhost/api/v1/staff/service-requests/${receipt.id}/action`, staffRequest(staffToken, "receptionist-1", {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": completionKey },
        body: JSON.stringify({ action: "complete", expectedRevision: 2 }),
      }), env(db));
      expect(complete.status).toBe(409);
    }
  });

  it("rejects requests for inactive sessions, denies non-receptionist staff, and requires a canonical bill before bill completion", async () => {
    const { sqlite, db, guestToken, cookToken, staffToken } = createDatabase();
    const app = testApp();
    sqlite.prepare("UPDATE dining_tables SET operational_status='paying' WHERE id='table-1'").run();
    const inactive = await app.request("http://localhost/api/v1/public/service-requests", guestRequest(guestToken, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "guest-assistance-key-01" },
      body: JSON.stringify({ type: "assistance" }),
    }), env(db));
    expect(inactive.status).toBe(404);
    sqlite.prepare("UPDATE dining_tables SET operational_status='occupied' WHERE id='table-1'").run();
    const denied = await app.request("http://localhost/api/v1/staff/service-requests", staffRequest(cookToken, "cook-1"), env(db));
    expect(denied.status).toBe(403);
    const request = await app.request("http://localhost/api/v1/public/service-requests", guestRequest(guestToken, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "guest-bill-request-key-01" },
      body: JSON.stringify({ type: "bill" }),
    }), env(db));
    const receipt = await request.json() as { id: string };
    await app.request(`http://localhost/api/v1/staff/service-requests/${receipt.id}/action`, staffRequest(staffToken, "receptionist-1", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "bill-acknowledge-key-01" },
      body: JSON.stringify({ action: "acknowledge", expectedRevision: 1 }),
    }), env(db));
    expect(() => sqlite.prepare(`UPDATE service_requests SET status='completed',revision=revision+1 WHERE id=?`).run(receipt.id))
      .toThrow(/service_request_requires_configuration_or_authoritative_bill/);
    const premature = await app.request(`http://localhost/api/v1/staff/service-requests/${receipt.id}/action`, staffRequest(staffToken, "receptionist-1", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "bill-complete-key-0001" },
      body: JSON.stringify({ action: "complete", expectedRevision: 2 }),
    }), env(db));
    expect(premature.status).toBe(409);
    sqlite.prepare("INSERT INTO bills VALUES ('bill-1','session-1','BILL-20261130-0001','open',1)").run();
    const completed = await app.request(`http://localhost/api/v1/staff/service-requests/${receipt.id}/action`, staffRequest(staffToken, "receptionist-1", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": "bill-complete-key-0002" },
      body: JSON.stringify({ action: "complete", expectedRevision: 2 }),
    }), env(db));
    expect(await completed.json()).toMatchObject({ status: "completed", billReference: "BILL-20261130-0001" });
  });

  it("blocks guest departure until service requests resolve, including requests awaiting an approved policy", async () => {
    const { sqlite, db, guestToken, staffToken } = createDatabase();
    const app = testApp();
    const createRequest = async (type: "ice" | "plates", key: string) => app.request("http://localhost/api/v1/public/service-requests", guestRequest(guestToken, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify({ type }),
    }), env(db));
    const close = () => app.request("http://localhost/api/v1/staff/dining-sessions/session-1/close", staffRequest(staffToken, "receptionist-1", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expectedRevision: 1 }),
    }), env(db));
    const act = (id: string, action: "acknowledge" | "complete" | "reject", revision: number, key: string) =>
      app.request(`http://localhost/api/v1/staff/service-requests/${id}/action`, staffRequest(staffToken, "receptionist-1", {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ action, expectedRevision: revision, ...(action === "reject" ? { reason: "No approved ice service policy" } : {}) }),
      }), env(db));

    const iceResponse = await createRequest("ice", "guest-unconfigured-ice-001");
    expect(iceResponse.status).toBe(201);
    const ice = await iceResponse.json() as { id: string; pricingState: string };
    expect(ice.pricingState).toBe("awaiting_policy");
    expect((await close()).status).toBe(409);

    expect((await act(ice.id, "acknowledge", 1, "ack-unknown-policy-0001")).status).toBe(200);
    const policyBlocked = await close();
    expect(policyBlocked.status).toBe(409);
    expect(await policyBlocked.text()).toContain("policy is not configured");

    const platesResponse = await createRequest("plates", "guest-free-plates-0001");
    expect(platesResponse.status).toBe(201);
    const plates = await platesResponse.json() as { id: string };
    expect((await close()).status).toBe(409);
    expect((await act(plates.id, "acknowledge", 1, "ack-plates-service-001")).status).toBe(200);
    expect((await act(plates.id, "complete", 2, "done-plates-service-001")).status).toBe(200);

    expect((await close()).status).toBe(409);
    expect((await act(ice.id, "reject", 2, "reject-unconfigured-ice-01")).status).toBe(200);
    const departure = await close();
    expect(departure.status).toBe(200);
    expect(await departure.json()).toMatchObject({ id: "session-1", status: "closed", cleaningTableCount: 1 });
    expect(sqlite.prepare("SELECT status FROM dining_sessions WHERE id='session-1'").get()).toMatchObject({ status: "closed" });
    expect(sqlite.prepare("SELECT operational_status AS status FROM dining_tables WHERE id='table-1'").get()).toMatchObject({ status: "needs_cleaning" });
    expect(sqlite.prepare("SELECT count(*) AS count FROM guest_device_sessions WHERE session_id='session-1' AND revoked_at IS NULL").get()).toMatchObject({ count: 0 });
  });
});
