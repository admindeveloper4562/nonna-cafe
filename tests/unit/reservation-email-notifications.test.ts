import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import type { RequestEnvironment } from "../../src/modules/auth";
import { buildReservationEmail, feedbackNotificationApi } from "../../src/modules/feedback-notifications";
import { reservationNotificationChannel } from "../../src/modules/reservations";

const databases: DatabaseSync[] = [];

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function fixture() {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL,status TEXT NOT NULL,auth_provider TEXT NOT NULL);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,csrf_token TEXT,issued_at TEXT,expires_at TEXT,
      revoked_at TEXT,last_seen_at TEXT,auth_method TEXT);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY,user_id TEXT,employment_status TEXT,classification TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT,user_id TEXT,activated_at TEXT,pin_hash TEXT);
    CREATE TABLE role_permissions(role TEXT,capability TEXT,PRIMARY KEY(role,capability));
    CREATE TABLE reservation_requests(id TEXT PRIMARY KEY,public_reference TEXT NOT NULL,locale TEXT NOT NULL,
      contact_type TEXT NOT NULL,contact_value TEXT NOT NULL,is_synthetic INTEGER NOT NULL,business_date TEXT NOT NULL,
      requested_time_local TEXT NOT NULL,party_size INTEGER NOT NULL,status TEXT NOT NULL,revision INTEGER NOT NULL);
    CREATE TABLE reservation_events(id TEXT PRIMARY KEY,reservation_id TEXT NOT NULL,event_key TEXT UNIQUE,
      prior_state TEXT,next_state TEXT NOT NULL,actor_id TEXT,reason_code TEXT,request_id TEXT,occurred_at TEXT,revision INTEGER NOT NULL,
      UNIQUE(reservation_id,revision));
    CREATE TABLE notification_outbox(
      id TEXT PRIMARY KEY,reservation_id TEXT NOT NULL REFERENCES reservation_requests(id) ON DELETE RESTRICT,
      event_type TEXT NOT NULL,channel TEXT NOT NULL CHECK(channel IN ('synthetic','email','line')),
      state TEXT NOT NULL CHECK(state IN ('pending','sending','retry','delivered','failed','cancelled')),
      idempotency_key TEXT NOT NULL UNIQUE,attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
      next_attempt_at TEXT,last_error_code TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,delivered_at TEXT,lease_until TEXT);
    CREATE TABLE notification_attempts(id TEXT PRIMARY KEY,outbox_id TEXT NOT NULL REFERENCES notification_outbox(id) ON DELETE RESTRICT,
      attempt_number INTEGER NOT NULL CHECK(attempt_number > 0),state TEXT NOT NULL CHECK(state IN ('sending','retry','delivered','failed')),
      error_code TEXT,started_at TEXT NOT NULL,finished_at TEXT,UNIQUE(outbox_id,attempt_number));
    CREATE INDEX notification_attempts_history ON notification_attempts(outbox_id,attempt_number DESC);
    CREATE TABLE notification_provider_events(id TEXT PRIMARY KEY,outbox_id TEXT NOT NULL REFERENCES notification_outbox(id) ON DELETE RESTRICT,
      event_key TEXT NOT NULL UNIQUE,event_type TEXT NOT NULL CHECK(event_type IN ('accepted','delivered','failed','retry_scheduled')),
      occurred_at TEXT NOT NULL,details_json TEXT NOT NULL DEFAULT '{}');
  `);
  const legacyNow = new Date().toISOString();
  sqlite.prepare(`INSERT INTO reservation_requests VALUES
    ('legacy-reservation','NNA-LEGACY-0001','en','phone','0000000000',1,'2026-12-11','18:00',2,'confirmed',2)`).run();
  sqlite.prepare(`INSERT INTO reservation_events VALUES
    ('legacy-event','legacy-reservation','reservation-change:legacy-reservation:2','pending','confirmed','owner-1','confirmed','request-legacy',?,2)`)
    .run(legacyNow);
  sqlite.prepare(`INSERT INTO notification_outbox
    (id,reservation_id,event_type,channel,state,idempotency_key,attempts,created_at,updated_at,delivered_at)
    VALUES ('22222222-2222-4222-8222-222222222222','legacy-reservation','reservation.confirmed','synthetic','delivered',
      'legacy-reservation-notification',1,?,?,?)`).run(legacyNow, legacyNow, legacyNow);
  sqlite.prepare(`INSERT INTO notification_attempts (id,outbox_id,attempt_number,state,started_at,finished_at)
    VALUES ('legacy-attempt','22222222-2222-4222-8222-222222222222',1,'delivered',?,?)`).run(legacyNow, legacyNow);
  sqlite.prepare(`INSERT INTO notification_provider_events (id,outbox_id,event_key,event_type,occurred_at,details_json)
    VALUES ('legacy-provider-event','22222222-2222-4222-8222-222222222222','legacy-event:delivered','delivered',?,'{}')`).run(legacyNow);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0073_reservation_email_provider_acceptance.sql"), "utf8"));

  const now = new Date().toISOString();
  const ownerToken = "reservation-email-owner-token";
  sqlite.prepare("INSERT INTO users VALUES ('owner-1','owner@example.test','Synthetic Owner','owner','active','development')").run();
  sqlite.prepare(`INSERT INTO sessions VALUES ('session-owner','owner-1',?,'csrf-owner',?,?,NULL,?,'development')`)
    .run(createHash("sha256").update(ownerToken).digest("hex"), now, new Date(Date.now() + 60 * 60_000).toISOString(), now);
  sqlite.prepare("INSERT INTO role_permissions VALUES ('owner','notifications:write')").run();

  const db = {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements as unknown as SqliteStatement[]) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  const app = new Hono<RequestEnvironment>();
  app.use("*", async (context, next) => { context.set("requestId", "reservation-email-test"); await next(); });
  app.route("/api/v1", feedbackNotificationApi);
  const env = {
    APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db,
    RESERVATION_EMAIL_DELIVERY_ENABLED: "true", RESEND_API_KEY: "test-provider-key", RESEND_REPLY_TO: "owner@example.test",
  } as unknown as Env;
  return { app, db, env, sqlite, ownerToken };
}

function insertEmailOutbox(sqlite: DatabaseSync, options: { synthetic?: boolean; contactType?: string; state?: string } = {}) {
  const id = "11111111-1111-4111-8111-111111111111";
  const now = new Date().toISOString();
  sqlite.prepare(`INSERT INTO reservation_requests VALUES
    ('reservation-1','NNA-TEST-0001','en',?,?,?,'2026-12-12','17:30',3,'confirmed',2)`)
    .run(options.contactType ?? "email", "guest@example.test", options.synthetic === false ? 0 : 1);
  sqlite.prepare(`INSERT INTO reservation_events VALUES
    ('event-1','reservation-1','reservation-change:reservation-1:2','pending','confirmed','owner-1','confirmed','request-1',?,2)`)
    .run(now);
  sqlite.prepare(`INSERT INTO notification_outbox
    (id,reservation_id,event_type,channel,state,idempotency_key,attempts,created_at,updated_at)
    VALUES (?,'reservation-1','reservation.confirmed','email','pending','reservation-change:reservation-1:2',0,?,?)`)
    .run(id, now, now);
  if (options.state && options.state !== "pending") {
    sqlite.prepare("UPDATE notification_outbox SET state=? WHERE id=?").run(options.state, id);
  }
  return id;
}

function ownerHeaders(ownerToken: string) {
  return { Origin: "http://localhost", Cookie: `nonna_session=${ownerToken}`, "X-CSRF-Token": "csrf-owner" };
}

function sendRequest(app: Hono<RequestEnvironment>, id: string, token: string, env: Env) {
  return app.request(`http://localhost/api/v1/admin/notifications/${id}/send-email`, {
    method: "POST", headers: ownerHeaders(token),
  }, env);
}

afterEach(() => {
  vi.unstubAllGlobals();
  for (const db of databases.splice(0)) db.close();
});

describe("synthetic reservation email provider path", () => {
  it("requires the local-only, explicit delivery flag before making a request", async () => {
    const { app, env, sqlite, ownerToken } = fixture();
    const id = insertEmailOutbox(sqlite);
    const fetcher = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetcher);
    delete (env as unknown as { RESERVATION_EMAIL_DELIVERY_ENABLED?: string }).RESERVATION_EMAIL_DELIVERY_ENABLED;

    const response = await sendRequest(app, id, ownerToken, env);
    expect(response.status).toBe(404);
    expect(fetcher).not.toHaveBeenCalled();
    expect(sqlite.prepare("SELECT state,attempts FROM notification_outbox WHERE id=?").get(id)).toEqual({ state: "pending", attempts: 0 });
  });

  it("records provider acceptance distinctly and deduplicates by the existing reservation key", async () => {
    const { app, env, sqlite, ownerToken } = fixture();
    const id = insertEmailOutbox(sqlite);
    const fetcher = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ id: "email-provider-request-1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetcher);

    const response = await sendRequest(app, id, ownerToken, env);
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ id, state: "accepted", providerRequestId: "email-provider-request-1", providerAccepted: true });
    const request = fetcher.mock.calls[0]?.[1] as RequestInit;
    const payload = JSON.parse(String(request.body)) as Record<string, unknown>;
    expect((request.headers as Record<string, string>)["Idempotency-Key"]).toBe("reservation-change:reservation-1:2");
    expect(payload).toMatchObject({
      from: "NONNA Café <nonna@astarianhq.com>", reply_to: "owner@example.test", to: ["guest@example.test"],
      subject: "Reservation confirmed",
    });
    expect(String(payload.text)).toContain("Date: 2026-12-12");
    expect(String(payload.text)).not.toContain("guest@example.test");
    expect(sqlite.prepare(`SELECT state,provider_state,provider_request_id,provider_accepted_at,delivered_at,lease_until
      FROM notification_outbox WHERE id=?`).get(id)).toMatchObject({
      state: "sending", provider_state: "accepted", provider_request_id: "email-provider-request-1",
      delivered_at: null, lease_until: null,
    });
    expect(sqlite.prepare("SELECT state,provider_request_id FROM notification_attempts WHERE outbox_id=?").get(id))
      .toEqual({ state: "accepted", provider_request_id: "email-provider-request-1" });
    expect(sqlite.prepare("SELECT event_type,details_json FROM notification_provider_events WHERE outbox_id=?").get(id))
      .toEqual({ event_type: "accepted", details_json: JSON.stringify({ providerRequestId: "email-provider-request-1" }) });
    expect(() => sqlite.prepare("UPDATE notification_outbox SET state='delivered' WHERE id=?").run(id))
      .toThrow(/invalid_reservation_email_outbox_update/);
    expect(() => sqlite.prepare("UPDATE notification_outbox SET delivered_at=? WHERE id=?").run(new Date().toISOString(), id))
      .toThrow(/invalid_reservation_email_outbox_update/);

    const retryResponse = await sendRequest(app, id, ownerToken, env);
    expect(retryResponse.status).toBe(200);
    expect(await retryResponse.json()).toMatchObject({ state: "accepted", providerAccepted: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(sqlite.prepare(`SELECT outbox.state,outbox.provider_state,attempt.state AS attemptState
      FROM notification_outbox outbox JOIN notification_attempts attempt ON attempt.outbox_id=outbox.id
      WHERE outbox.id='22222222-2222-4222-8222-222222222222'`).get())
      .toEqual({ state: "delivered", provider_state: "not_submitted", attemptState: "delivered" });
  });

  it("retries only transient failures with the same key and sanitized provider errors", async () => {
    const { app, env, sqlite, ownerToken } = fixture();
    const id = insertEmailOutbox(sqlite);
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("provider private response body", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "email-provider-request-2" }), { status: 201 }));
    vi.stubGlobal("fetch", fetcher);

    const failed = await sendRequest(app, id, ownerToken, env);
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain("provider private response body");
    expect(sqlite.prepare("SELECT state,last_error_code,attempts FROM notification_outbox WHERE id=?").get(id))
      .toEqual({ state: "retry", last_error_code: "provider_request_rejected", attempts: 1 });
    sqlite.prepare("UPDATE notification_outbox SET next_attempt_at=? WHERE id=?").run(new Date(Date.now() - 1_000).toISOString(), id);

    const accepted = await sendRequest(app, id, ownerToken, env);
    expect(accepted.status).toBe(202);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.map((call) => (call[1] as RequestInit).headers && ((call[1] as RequestInit).headers as Record<string, string>)["Idempotency-Key"]))
      .toEqual(["reservation-change:reservation-1:2", "reservation-change:reservation-1:2"]);
    expect(sqlite.prepare("SELECT attempt_number,state,error_code FROM notification_attempts WHERE outbox_id=? ORDER BY attempt_number").all(id))
      .toEqual([
        { attempt_number: 1, state: "retry", error_code: "provider_request_rejected" },
        { attempt_number: 2, state: "accepted", error_code: null },
      ]);
  });

  it("recovers an expired sending lease with the same idempotency key", async () => {
    const { app, env, sqlite, ownerToken } = fixture();
    const id = insertEmailOutbox(sqlite, { state: "sending" });
    const expiredAt = new Date(Date.now() - 61_000).toISOString();
    sqlite.prepare(`UPDATE notification_outbox SET attempts=1,lease_until=?,updated_at=? WHERE id=?`)
      .run(expiredAt, expiredAt, id);
    sqlite.prepare(`INSERT INTO notification_attempts (id,outbox_id,attempt_number,state,started_at)
      VALUES ('expired-email-attempt',?,1,'sending',?)`).run(id, expiredAt);
    const fetcher = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ id: "email-provider-request-3" }), { status: 201 }));
    vi.stubGlobal("fetch", fetcher);

    const queueResponse = await app.request("http://localhost/api/v1/admin/notifications", {
      headers: ownerHeaders(ownerToken),
    }, env);
    expect(queueResponse.status).toBe(200);
    const queue = await queueResponse.json() as { items: Array<{ id: string; state: string }> };
    expect(queue.items.find((item) => item.id === id)?.state).toBe("retry");

    const response = await sendRequest(app, id, ownerToken, env);
    expect(response.status).toBe(202);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(sqlite.prepare("SELECT attempts,provider_state,provider_request_id FROM notification_outbox WHERE id=?").get(id))
      .toEqual({ attempts: 2, provider_state: "accepted", provider_request_id: "email-provider-request-3" });
    expect(sqlite.prepare("SELECT attempt_number,state,error_code FROM notification_attempts WHERE outbox_id=? ORDER BY attempt_number").all(id))
      .toEqual([
        { attempt_number: 1, state: "retry", error_code: "provider_transport_failed" },
        { attempt_number: 2, state: "accepted", error_code: null },
      ]);
  });

  it("stops retrying after the fourth provider attempt", async () => {
    const { app, env, sqlite, ownerToken } = fixture();
    const id = insertEmailOutbox(sqlite, { state: "retry" });
    sqlite.prepare("UPDATE notification_outbox SET attempts=3,next_attempt_at=? WHERE id=?")
      .run(new Date(Date.now() - 1_000).toISOString(), id);
    const fetcher = vi.fn<typeof fetch>(async () => new Response("provider internal details", { status: 503 }));
    vi.stubGlobal("fetch", fetcher);

    const failure = await sendRequest(app, id, ownerToken, env);
    expect(failure.status).toBe(503);
    expect(sqlite.prepare("SELECT state,attempts,last_error_code,next_attempt_at FROM notification_outbox WHERE id=?").get(id))
      .toEqual({ state: "failed", attempts: 4, last_error_code: "provider_request_rejected", next_attempt_at: null });
    const exhausted = await sendRequest(app, id, ownerToken, env);
    expect(exhausted.status).toBe(409);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not send a confirmation after a later reservation update supersedes it", async () => {
    const { app, env, sqlite, ownerToken } = fixture();
    const id = insertEmailOutbox(sqlite);
    const now = new Date().toISOString();
    sqlite.prepare("UPDATE reservation_requests SET status='cancelled',revision=3 WHERE id='reservation-1'").run();
    sqlite.prepare(`INSERT INTO reservation_events VALUES
      ('event-3','reservation-1','reservation-change:reservation-1:3','confirmed','cancelled','owner-1','cancelled','request-3',?,3)`)
      .run(now);
    const fetcher = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetcher);

    const response = await sendRequest(app, id, ownerToken, env);
    expect(response.status).toBe(404);
    expect(fetcher).not.toHaveBeenCalled();
    expect(sqlite.prepare("SELECT state,attempts FROM notification_outbox WHERE id=?").get(id))
      .toEqual({ state: "pending", attempts: 0 });
    sqlite.prepare(`INSERT INTO reservation_requests VALUES
      ('stale-reservation','NNA-STALE-0001','en','email','stale@example.test',1,'2026-12-12','17:30',3,'cancelled',3)`).run();
    sqlite.prepare(`INSERT INTO reservation_events VALUES
      ('stale-confirmed-event','stale-reservation','reservation-change:stale-reservation:2','pending','confirmed','owner-1','confirmed','request-stale-2',?,2),
      ('stale-cancelled-event','stale-reservation','reservation-change:stale-reservation:3','confirmed','cancelled','owner-1','cancelled','request-stale-3',?,3)`)
      .run(now, now);
    expect(() => sqlite.prepare(`INSERT INTO notification_outbox
      (id,reservation_id,event_type,channel,state,idempotency_key,attempts,created_at,updated_at)
      VALUES ('44444444-4444-4444-8444-444444444444','stale-reservation','reservation.confirmed','email','pending',
        'reservation-change:stale-reservation:2',0,?,?)`).run(now, now))
      .toThrow(/reservation_email_source_not_eligible/);
  });

  it("rejects ineligible source rows and expires the delivery route outside local development", async () => {
    const realReservation = fixture();
    const fetcher = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetcher);
    expect(() => insertEmailOutbox(realReservation.sqlite, { synthetic: false })).toThrow(/reservation_email_source_not_eligible/);
    const phoneReservation = fixture();
    expect(() => insertEmailOutbox(phoneReservation.sqlite, { contactType: "phone" })).toThrow(/reservation_email_source_not_eligible/);

    const unsupportedReservation = fixture();
    const now = new Date().toISOString();
    unsupportedReservation.sqlite.prepare(`INSERT INTO reservation_requests VALUES
      ('unsupported-reservation','NNA-UNSUPPORTED-0001','en','email','guest@example.test',1,'2026-12-12','17:30',2,'no_show',2)`).run();
    unsupportedReservation.sqlite.prepare(`INSERT INTO reservation_events VALUES
      ('unsupported-event','unsupported-reservation','reservation-change:unsupported-reservation:2','confirmed','no_show',
        'owner-1','no_show','request-unsupported',?,2)`).run(now);
    expect(() => unsupportedReservation.sqlite.prepare(`INSERT INTO notification_outbox
      (id,reservation_id,event_type,channel,state,idempotency_key,attempts,created_at,updated_at)
      VALUES ('33333333-3333-4333-8333-333333333333','unsupported-reservation','reservation.no_show','email','pending',
        'reservation-change:unsupported-reservation:2',0,?,?)`).run(now, now))
      .toThrow(/reservation_email_source_not_eligible/);

    const { app, env, sqlite, ownerToken } = fixture();
    const id = insertEmailOutbox(sqlite);
    (env as unknown as { APP_ENV: string }).APP_ENV = "staging";
    const response = await sendRequest(app, id, ownerToken, env);
    expect(response.status).toBe(401);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("builds a minimal localized message for only approved reservation changes", () => {
    expect(buildReservationEmail({
      eventType: "reservation.confirmed", idempotencyKey: "reservation-change:reservation-1:2",
      reference: "NNA-TEST-0001", locale: "th-TH", recipient: "guest@example.test", businessDate: "2026-12-12",
      requestedTime: "17:30", partySize: 3,
    })).toMatchObject({ subject: "ยืนยันการจองแล้ว", to: ["guest@example.test"] });
    expect(buildReservationEmail({
      eventType: "reservation.confirmed", idempotencyKey: "reservation-change:reservation-1:2",
      reference: "NNA-TEST-0001", locale: "en", recipient: "invalid", businessDate: "2026-12-12",
      requestedTime: "17:30", partySize: 3,
    })).toBeNull();
    expect(buildReservationEmail({
      eventType: "reservation.no_show" as never, idempotencyKey: "reservation-change:reservation-1:2",
      reference: "NNA-TEST-0001", locale: "en", recipient: "guest@example.test", businessDate: "2026-12-12",
      requestedTime: "17:30", partySize: 3,
    })).toBeNull();
  });

  it("queues external email only for synthetic email confirmations and staff-approved updates", () => {
    expect(reservationNotificationChannel(true, "email", "confirmed")).toBe("email");
    expect(reservationNotificationChannel(true, "email", "declined")).toBe("email");
    expect(reservationNotificationChannel(true, "email", "cancelled")).toBe("email");
    expect(reservationNotificationChannel(true, "email", "no_show")).toBe("synthetic");
    expect(reservationNotificationChannel(true, "phone", "confirmed")).toBe("synthetic");
    expect(reservationNotificationChannel(false, "email", "confirmed")).toBe("synthetic");
  });
});
