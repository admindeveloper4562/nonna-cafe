import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { assumeAttestedProductOwner } from "./helpers/assume-attested-product-owner";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import worker from "../../src/worker";

const host = "https://staging-nonna.example.test";
const secret = "protected-actual-reservations-test-secret-2026";
const staffToken = "protected-actual-reservation-staff-session";
const staffCsrf = "protected-actual-reservation-staff-csrf";
const databases: DatabaseSync[] = [];
const migrations = join(process.cwd(), "migrations");

class SQLiteD1Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SQLiteD1Statement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const statement = this.db.prepare(this.sql);
    const hasReturning = /\bRETURNING\b/i.test(this.sql);
    const result = hasReturning ? statement.all(...this.values) : statement.run(...this.values);
    return {
      success: true as const,
      ...(hasReturning ? { results: result as Record<string, unknown>[] } : {}),
      meta: { changes: hasReturning ? (result as Record<string, unknown>[]).length : Number((result as { changes: number }).changes) },
    };
  }
}

function database(withActualPolicy = true) {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync(migrations).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) {
    db.exec(readFileSync(join(migrations, file), "utf8"));
  }
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES ('synthetic-author', 'synthetic@example.test', 'Synthetic author', 'owner', 'active', 'development', ?, ?, 1)`)
    .run(now, now);
  db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES ('actual-author', 'owner@example.test', 'Actual owner', 'owner', 'active', 'development', ?, ?, 0)`)
    .run(now, now);
  const emailHash = createHash("sha256").update("owner@example.test").digest("hex");
  const tokenHash = createHash("sha256").update(staffToken).digest("hex");
  db.prepare(`INSERT INTO account_auth_credentials
    (user_id, password_salt, password_hash, password_iterations, verified_email_hash, email_verified_at, updated_at)
    VALUES ('actual-author', ?, ?, 100000, ?, ?, ?)`)
    .run("a".repeat(32), "b".repeat(64), emailHash, now, now);
  db.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES ('actual-author', 'email_password', 0, ?, ?)`).run(now, now);
  db.prepare(`INSERT INTO settings_revisions
    (id, setting_key, revision, value_json, state, author_id, created_at, published_at)
    VALUES ('actual-operational-emergency', 'operational_emergency_suspension', 1,
      '{"suspendedModules":[],"reasonCode":null}', 'published', 'actual-author', ?, ?)`)
    .run(now, now);
  db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
    VALUES ('actual-reservation-session', 'actual-author', ?, ?, ?, ?, 'email_password')`)
    .run(tokenHash, staffCsrf, now, new Date(Date.now() + 60 * 60_000).toISOString());
  db.prepare(`INSERT INTO zones (id, prefix, name_th, name_en, capacity, active, is_synthetic, created_at, updated_at)
    VALUES ('actual-zone', 'ACT', 'โซนจริง', 'Actual zone', 8, 1, 0, ?, ?)`)
    .run(now, now);
  const policy = (noticeVersion: string) => JSON.stringify({ mode: "synthetic", enabled: true, timeZone: "Asia/Bangkok",
    minLeadMinutes: 0, maxAdvanceDays: 30, minPartySize: 1, maxPartySize: 6, defaultDurationMinutes: 60,
    statusTokenTtlHours: 720, cancellationDeadlineMinutes: 0, noticeVersion });
  db.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at, published_at)
    VALUES ('synthetic-reservation-policy', 'reservation_policy', 99, ?, 'published', 'synthetic-author', ?, ?)`)
    .run(policy("synthetic-notice-v1"), now, now);
  if (withActualPolicy) {
    db.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at, published_at)
      VALUES ('actual-reservation-policy', 'reservation_policy', 1, ?, 'published', 'actual-author', ?, ?)`)
      .run(policy("actual-notice-v7"), now, now);
    // Actual-shaped data in the disposable database: use the protected CMS route
    // and a locale-specific publication, not a synthetic notice or an internal public slug.
    db.prepare(`INSERT INTO pages (id, slug, kind, is_synthetic, created_at, updated_at)
      VALUES ('actual-privacy-page', 'protected-test-privacy', 'page', 0, ?, ?)`).run(now, now);
    db.prepare(`INSERT INTO protected_page_routes (page_id, public_slug, created_by, created_at)
      VALUES ('actual-privacy-page', 'privacy', 'actual-author', ?)`).run(now);
    db.prepare(`INSERT INTO content_page_revisions
      (id, slug, page_id, locale, revision, state, title, content_json, author_id, approval_state, is_synthetic, created_at, published_at)
      VALUES ('actual-privacy-revision', 'protected-test-privacy', 'actual-privacy-page', 'en', 7,
        'published', 'Test privacy notice', ?, 'actual-author', 'approved', 0, ?, ?)`)
      .run(JSON.stringify([{ type: "paragraph", text: "Fictional notice for isolated reservation qualification only." }]), now, now);
    db.prepare(`INSERT INTO page_publications (page_id, locale, revision_id, published_at)
      VALUES ('actual-privacy-page', 'en', 'actual-privacy-revision', ?)`).run(now);
  }
  for (let weekday = 0; weekday < 7; weekday++) {
    db.prepare(`INSERT INTO reservation_service_windows
      (id, zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active, is_synthetic)
      VALUES (?, NULL, ?, ?, '23:00', 60, 1, ?)`)
      .run(`synthetic-window-${weekday}`, weekday, "10:00", 1);
    if (withActualPolicy) {
      db.prepare(`INSERT INTO reservation_service_windows
        (id, zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active, is_synthetic)
        VALUES (?, 'actual-zone', ?, '12:00', '18:00', 60, 1, 0)`)
        .run(`actual-window-${weekday}`, weekday);
    }
  }
  const DB = {
    prepare(sql: string) { return new SQLiteD1Statement(db, sql) as unknown as D1PreparedStatement; },
    async batch(statements: D1PreparedStatement[]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const statement of statements as unknown as SQLiteD1Statement[]) results.push(await statement.run());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  assumeAttestedProductOwner(DB, { id: "actual-author", email: "owner@example.test", sessionId: "actual-reservation-session" });
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_ACTUAL_RESERVATIONS_ENABLED: "true", PROTECTED_ACTUAL_ARRIVALS_ENABLED: "true",
    RESERVATION_TOKEN_SECRET: secret, DB,
    PUBLIC_ORIGIN: host, MEDIA_PUBLISHING_ENABLED: "false", ASSETS: { fetch: () => new Response() },
  } as unknown as Env;
  return { db, env, DB };
}

function futureBusinessDate(daysAhead = 2) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(Date.now() + daysAhead * 86_400_000));
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

function body(noticeVersion = "actual-notice-v7", overrides: Record<string, unknown> = {}) {
  return { locale: "en", businessDate: futureBusinessDate(), requestedTimeLocal: "12:00", partySize: 2,
    seatingPreference: null, guestName: "Test Guest", contactType: "phone", contactValue: "+66812345678",
    specialRequest: null, consentNoticeVersion: noticeVersion, privacyNoticeAccepted: true, ...overrides };
}

async function submit(env: Env, path = "/api/v1/reservations/actual", value = body(), key = crypto.randomUUID(), headers: Record<string, string> = {}) {
  return worker.request(`${host}${path}`, { method: "POST", headers: {
    "Content-Type": "application/json", Origin: host, "Idempotency-Key": key, ...headers,
  }, body: JSON.stringify(value) }, env);
}

async function submitSynthetic(env: Env, value: ReturnType<typeof body>, key: string, ip: string) {
  const localEnv = syntheticEnvironment(env);
  return worker.request("http://localhost/api/v1/reservations", { method: "POST", headers: {
    "Content-Type": "application/json", Origin: "http://localhost", "Idempotency-Key": key, "CF-Connecting-IP": ip,
  }, body: JSON.stringify({ ...value, consentNoticeVersion: "synthetic-notice-v1" }) }, localEnv);
}

async function staffRequest(env: Env, path: string, options: { method?: string; body?: unknown; withSession?: boolean } = {}) {
  const headers = new Headers({ Origin: host });
  if (options.withSession !== false) headers.set("Cookie", `nonna_session=${staffToken}`);
  if (options.method && options.method !== "GET") {
    headers.set("Content-Type", "application/json");
    headers.set("X-CSRF-Token", staffCsrf);
  }
  return worker.request(`${host}${path}`, { method: options.method ?? "GET", headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }) }, env);
}

function syntheticEnvironment(env: Env) {
  return { ...env, APP_ENV: "development", DEV_AUTH_ENABLED: "true", PROTECTED_AUTH_ENABLED: "false",
    RESERVATIONS_ENABLED: "true" } as Env;
}

function actualCount(db: DatabaseSync) {
  return Number((db.prepare("SELECT COUNT(*) AS count FROM reservation_requests WHERE is_synthetic = 0").get() as { count: number }).count);
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("protected actual public reservations", () => {
  it("fails closed unless staging, protected auth, and the explicit feature flag are enabled", async () => {
    const { env, DB } = database();
    const calls = { count: 0 };
    const guardedDB = { prepare(sql: string) { calls.count++; return DB.prepare(sql); }, batch: DB.batch.bind(DB) } as unknown as D1Database;
    for (const overrides of [
      { PROTECTED_ACTUAL_RESERVATIONS_ENABLED: "false" },
      { APP_ENV: "production" },
      { DEV_AUTH_ENABLED: "true" },
      { PROTECTED_AUTH_ENABLED: "false" },
    ]) {
      const response = await worker.request(`${host}/api/v1/reservation-config/public/actual`, {}, { ...env, ...overrides, DB: guardedDB } as Env);
      expect(response.status).toBe(404);
    }
    expect(calls.count).toBe(0);
  });

  it("does not fall back to synthetic published reservation policy", async () => {
    const { env, db } = database(false);
    const config = await worker.request(`${host}/api/v1/reservation-config/public/actual`, {}, env);
    const response = await submit(env);
    expect(config.status).toBe(503);
    expect(response.status).toBe(503);
    expect(actualCount(db)).toBe(0);
  });

  it("pauses actual intake without the published notice in the requested language", async () => {
    const { env, db } = database();
    const missingTranslation = await submit(env, undefined, body("actual-notice-v7", { locale: "th-TH" }));
    expect(missingTranslation.status).toBe(503);
    db.prepare("DELETE FROM page_publications WHERE page_id = 'actual-privacy-page' AND locale = 'en'").run();
    const unpublished = await submit(env);
    expect(unpublished.status).toBe(503);
    expect(actualCount(db)).toBe(0);
    expect(db.prepare("SELECT COUNT(*) AS count FROM reservation_rate_limits WHERE scope = 'create'").get())
      .toEqual({ count: 0 });
  });

  it("allows actual reservation journeys only in an authorized disposable test operation", async () => {
    const { env, db } = database();
    const isolated = {
      ...env,
      APP_ENV: "test",
      APP_LIFECYCLE: "unconfigured",
      DATA_PROVENANCE: "actual",
      RESOURCE_SCOPE: "disposable",
      TEST_RESOURCE_SCOPE: "disposable",
      TEST_OPERATION_ENABLED: "true",
      DEV_AUTH_ENABLED: "false",
      PROTECTED_AUTH_ENABLED: "true",
      PROTECTED_ACTUAL_RESERVATIONS_ENABLED: "true",
    } as unknown as Env;

    const configuration = await worker.request(`${host}/api/v1/reservation-config/public/actual`, {}, isolated);
    expect(configuration.status).toBe(200);
    expect(await configuration.json()).toMatchObject({ policy: { noticeVersion: "actual-notice-v7" } });

    const created = await submit(isolated);
    expect(created.status).toBe(201);
    const receipt = await created.json() as { reference: string; statusToken: string; synthetic: boolean };
    expect(receipt.synthetic).toBe(false);

    const statusUrl = `${host}/api/v1/reservations/actual/${receipt.statusToken}`;
    expect((await worker.request(statusUrl, {}, isolated)).status).toBe(200);
    const cancelled = await worker.request(`${statusUrl}/cancel`, {
      method: "POST", headers: { Origin: host },
    }, isolated);
    expect(cancelled.status).toBe(200);
    expect(await cancelled.json()).toMatchObject({ reference: receipt.reference, status: "cancelled", synthetic: false });
    expect(actualCount(db)).toBe(1);

    const disabled = { ...isolated, TEST_OPERATION_ENABLED: "false" } as Env;
    expect((await worker.request(`${host}/api/v1/reservation-config/public/actual`, {}, disabled)).status).toBe(404);
    expect((await submit(disabled, undefined, body("actual-notice-v7", { guestName: "Blocked guest" }))).status).toBe(404);
    expect(actualCount(db)).toBe(1);
  });

  it("uses only the actual privacy notice revision, validates the actual schedule, and returns a private receipt", async () => {
    const { env, db } = database();
    const stale = await submit(env, undefined, body("synthetic-notice-v1"));
    expect(stale.status).toBe(422);
    expect(actualCount(db)).toBe(0);

    const config = await worker.request(`${host}/api/v1/reservation-config/public/actual`, {}, env);
    expect(config.status).toBe(200);
    expect(config.headers.get("cache-control")).toBe("no-store");
    expect(config.headers.get("referrer-policy")).toBe("no-referrer");
    const publicConfiguration = await config.json() as { policy: { noticeVersion: string };
      zones: Array<{ id: string }>; serviceWindows: Array<{ zoneId: string | null; startsAtLocal: string }> };
    expect(publicConfiguration.policy.noticeVersion).toBe("actual-notice-v7");
    expect(publicConfiguration.zones).toEqual([{ id: "actual-zone", nameTh: "โซนจริง", nameEn: "Actual zone" }]);
    expect(publicConfiguration.serviceWindows).toHaveLength(7);
    expect(publicConfiguration.serviceWindows.every((window) => window.zoneId === "actual-zone" && window.startsAtLocal === "12:00")).toBe(true);

    const response = await submit(env);
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const receipt = await response.json() as { reference: string; statusToken: string; synthetic: boolean };
    expect(receipt.synthetic).toBe(false);
    expect(receipt.statusToken).toMatch(/^[a-f0-9]{64}$/);
    expect(actualCount(db)).toBe(1);
    expect(Number((db.prepare(`SELECT COUNT(*) AS count FROM notification_outbox notice
      JOIN reservation_requests request ON request.id = notice.reservation_id WHERE request.is_synthetic = 0`)
      .get() as { count: number }).count)).toBe(0);
  });

  it("scopes idempotency, status tokens, and cancellation to actual provenance without notifying providers", async () => {
    const { env, db } = database();
    const key = "2d9ab74b-5969-41ea-9c97-76edca999999";
    const first = await submit(env, undefined, body(), key);
    expect(first.status).toBe(201);
    const receipt = await first.json() as { reference: string; statusToken: string; synthetic: boolean };
    const replay = await submit(env, undefined, body(), key);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject(receipt);
    const collision = await submit(env, undefined, body("actual-notice-v7", { guestName: "Different guest" }), key);
    expect(collision.status).toBe(409);

    const synthetic = await submitSynthetic(env, body(), key, "203.0.113.25");
    expect(synthetic.status).toBe(201);
    const syntheticReceipt = await synthetic.json() as { reference: string; statusToken: string; synthetic: boolean };
    expect(syntheticReceipt.synthetic).toBe(true);
    expect(syntheticReceipt.reference).not.toBe(receipt.reference);

    const tokenUrl = `${host}/api/v1/reservations/actual/${receipt.statusToken}`;
    const status = await worker.request(tokenUrl, {}, env);
    expect(status.status).toBe(200);
    expect(status.headers.get("cache-control")).toBe("no-store");
    expect(status.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await status.json()).toMatchObject({ reference: receipt.reference, status: "pending", synthetic: false });
    expect((await worker.request(`http://localhost/api/v1/reservations/${receipt.statusToken}`, {}, syntheticEnvironment(env))).status).toBe(404);
    expect((await worker.request(`${host}/api/v1/reservations/actual/${syntheticReceipt.statusToken}`, {}, env)).status).toBe(404);

    const cancelled = await worker.request(`${host}/api/v1/reservations/actual/${receipt.statusToken}/cancel`, {
      method: "POST", headers: { Origin: host },
    }, env);
    expect(cancelled.status).toBe(200);
    expect(await cancelled.json()).toMatchObject({ reference: receipt.reference, status: "cancelled", synthetic: false });
    expect((await worker.request(tokenUrl, {}, env)).status).toBe(200);
    expect(Number((db.prepare(`SELECT COUNT(*) AS count FROM notification_outbox notice
      JOIN reservation_requests request ON request.id = notice.reservation_id WHERE request.is_synthetic = 0`)
      .get() as { count: number }).count)).toBe(0);
    expect((db.prepare("SELECT details_json AS details FROM audit_events WHERE entity_type = 'reservation' AND action = 'reservation.customer_cancelled'").get() as { details: string }).details)
      .toContain('"executionScope":"protected_actual"');
  });

  it("reviews actual pending requests and reserves actual capacity atomically", async () => {
    const { env, db } = database();
    db.prepare("UPDATE zones SET capacity = 2, revision = revision + 1, updated_at = ? WHERE id = 'actual-zone'").run(new Date().toISOString());
    const first = await submit(env);
    const second = await submit(env, "/api/v1/reservations/actual", body("actual-notice-v7", { guestName: "Second guest" }));
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const firstId = (db.prepare("SELECT id FROM reservation_requests WHERE guest_name = 'Test Guest' AND is_synthetic = 0").get() as { id: string }).id;
    const secondId = (db.prepare("SELECT id FROM reservation_requests WHERE guest_name = 'Second guest' AND is_synthetic = 0").get() as { id: string }).id;
    const businessDate = (db.prepare("SELECT business_date AS businessDate FROM reservation_requests WHERE id = ?").get(firstId) as { businessDate: string }).businessDate;

    const unauthorized = await staffRequest(env, `/api/v1/staff/protected/reservations?date=${businessDate}`, { withSession: false });
    expect(unauthorized.status).toBe(401);
    const list = await staffRequest(env, `/api/v1/staff/protected/reservations?date=${businessDate}`);
    expect(list.status).toBe(200);
    const listValue = await list.json() as { synthetic: boolean; items: Array<{ id: string; status: string; zoneId: string | null }> };
    expect(listValue.synthetic).toBe(false);
    expect(listValue.items.map((item) => ({ id: item.id, status: item.status, zoneId: item.zoneId })).sort((a, b) => a.id.localeCompare(b.id)))
      .toEqual([{ id: firstId, status: "pending", zoneId: null }, { id: secondId, status: "pending", zoneId: null }]
        .sort((a, b) => a.id.localeCompare(b.id)));
    const detail = await staffRequest(env, `/api/v1/staff/protected/reservations/${firstId}`);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ id: firstId, status: "pending", synthetic: false });

    const confirm = (id: string) => staffRequest(env, `/api/v1/staff/protected/reservations/${id}/status`, {
      method: "PATCH", body: { expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "actual-zone" },
    });
    const confirmed = await confirm(firstId);
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toMatchObject({ id: firstId, status: "confirmed", revision: 2, zoneId: "actual-zone" });
    expect((db.prepare(`SELECT COUNT(*) AS count FROM reservation_allocations allocation
      JOIN reservation_requests request ON request.id = allocation.reservation_id
      WHERE request.id = ? AND request.is_synthetic = 0 AND allocation.released_at IS NULL`).get(firstId) as { count: number }).count).toBe(1);

    const capacityConflict = await confirm(secondId);
    expect(capacityConflict.status).toBe(409);
    expect((db.prepare("SELECT status, revision FROM reservation_requests WHERE id = ?").get(secondId) as { status: string; revision: number }))
      .toEqual({ status: "pending", revision: 1 });
    expect((db.prepare("SELECT COUNT(*) AS count FROM reservation_allocations WHERE reservation_id = ? AND released_at IS NULL").get(secondId) as { count: number }).count).toBe(0);

    const declined = await staffRequest(env, `/api/v1/staff/protected/reservations/${secondId}/status`, {
      method: "PATCH", body: { expectedRevision: 1, action: "decline", reasonCode: "staff_declined", zoneId: null },
    });
    expect(declined.status).toBe(200);
    expect(await declined.json()).toMatchObject({ id: secondId, status: "declined", revision: 2, zoneId: null });
    expect((db.prepare("SELECT COUNT(*) AS count FROM reservation_allocations WHERE reservation_id = ?").get(secondId) as { count: number }).count).toBe(0);
    expect((db.prepare("SELECT COUNT(*) AS count FROM notification_outbox notice JOIN reservation_requests request ON request.id = notice.reservation_id WHERE request.is_synthetic = 0").get() as { count: number }).count).toBe(0);
    expect((db.prepare("SELECT details_json AS details FROM audit_events WHERE action = 'reservation.confirmed' AND entity_id = ?").get(firstId) as { details: string }).details)
      .toContain('"executionScope":"protected_actual"');
    expect((db.prepare("SELECT reason_code AS reasonCode FROM reservation_events WHERE reservation_id = ? AND next_state = 'declined'").get(secondId) as { reasonCode: string }).reasonCode)
      .toBe("staff_declined");
  });

  it("does not let a synthetic blackout block confirmation of an actual reservation", async () => {
    const { env, db } = database();
    const submitted = await submit(env);
    expect(submitted.status).toBe(201);
    const id = (db.prepare("SELECT id FROM reservation_requests WHERE is_synthetic = 0").get() as { id: string }).id;
    const businessDate = (db.prepare("SELECT business_date AS businessDate FROM reservation_requests WHERE id = ?").get(id) as { businessDate: string }).businessDate;
    db.prepare(`INSERT INTO reservation_blackouts (id, business_date, zone_id, reason_code, active, is_synthetic)
      VALUES ('synthetic-blackout', ?, NULL, 'synthetic_maintenance', 1, 1)`).run(businessDate);

    const confirmed = await staffRequest(env, `/api/v1/staff/protected/reservations/${id}/status`, {
      method: "PATCH", body: { expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "actual-zone" },
    });
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toMatchObject({ id, status: "confirmed" });
    expect(Number((db.prepare(`SELECT COUNT(*) AS count FROM reservation_allocations allocation
      JOIN reservation_requests request ON request.id = allocation.reservation_id
      WHERE request.id = ? AND request.is_synthetic = 0 AND allocation.released_at IS NULL`).get(id) as { count: number }).count)).toBe(1);
  });

  it("isolates rate-limit buckets across actual and synthetic scopes", async () => {
    const { env, db } = database();
    const ip = "203.0.113.19";
    const actualResponses = await Promise.all(Array.from({ length: 9 }, (_, index) => submit(
      env, undefined, body(), `3d9ab74b-5969-41ea-9c97-76edca99999${index}`, { "CF-Connecting-IP": ip },
    )));
    // Concurrent requests need not reach the shared limiter in array order.
    expect(actualResponses.map((response) => response.status).sort((a, b) => a - b)).toEqual([
      201, 201, 201, 201, 201, 201, 201, 201, 429,
    ]);
    expect(Number((db.prepare("SELECT COUNT(*) AS count FROM reservation_requests WHERE is_synthetic = 0").get() as { count: number }).count)).toBe(8);
    expect((await submitSynthetic(env, body(), "5d9ab74b-5969-41ea-9c97-76edca999998", ip)).status).toBe(201);
  });
});
