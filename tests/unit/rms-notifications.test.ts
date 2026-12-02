import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import type { RequestEnvironment } from "../../src/modules/auth";
import { paymentEvidenceUrl, rmsNotificationApi, resolveProviderState, resolveSyntheticState } from "../../src/modules/rms-notifications";
import { paymentEvidenceApi } from "../../src/modules/payment-evidence";
import { serviceDaysApi } from "../../src/modules/service-days";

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

function database(withProviderMigration = true) {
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
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,request_id TEXT,occurred_at TEXT,details_json TEXT);
    CREATE TABLE service_days(id TEXT PRIMARY KEY,business_date TEXT,status TEXT,revision INTEGER,is_synthetic INTEGER);
    CREATE TABLE service_day_attributions(id TEXT PRIMARY KEY,service_day_id TEXT,event_type TEXT,entity_id TEXT,occurred_at TEXT,is_synthetic INTEGER);
    CREATE TABLE service_day_reconciliations(id TEXT PRIMARY KEY,service_day_id TEXT,method TEXT,revision INTEGER,
      expected_payment_count INTEGER,expected_satang INTEGER,counted_satang INTEGER,variance_reason TEXT,actor_id TEXT,created_at TEXT);
    CREATE TABLE service_day_refund_attributions(refund_id TEXT PRIMARY KEY,service_day_id TEXT,method TEXT,amount_satang INTEGER,occurred_at TEXT);
    CREATE TABLE service_day_recoveries(id TEXT PRIMARY KEY,service_day_id TEXT,payment_id TEXT);
    CREATE TABLE bill_payment_allocations(id TEXT PRIMARY KEY,payment_id TEXT,amount_satang INTEGER,tip_satang INTEGER);
    CREATE TABLE bill_refunds(id TEXT PRIMARY KEY,bill_id TEXT,payment_id TEXT,method TEXT,amount_satang INTEGER,tip_satang INTEGER);
    CREATE TABLE bill_payment_reversals(id TEXT PRIMARY KEY,bill_id TEXT,payment_id TEXT,amount_satang INTEGER,tip_satang INTEGER);
    CREATE TABLE bills(id TEXT PRIMARY KEY,bill_reference TEXT,is_synthetic INTEGER NOT NULL);
    CREATE TABLE bill_payments(id TEXT PRIMARY KEY,bill_id TEXT NOT NULL,method TEXT NOT NULL,status TEXT NOT NULL,
      created_at TEXT NOT NULL,verified_at TEXT,received_amount_satang INTEGER NOT NULL DEFAULT 0,change_satang INTEGER NOT NULL DEFAULT 0,
      private_event_deposit_id TEXT);
    CREATE TABLE private_event_deposits(id TEXT PRIMARY KEY,received_service_day_id TEXT,method TEXT,status TEXT,
      received_amount_satang INTEGER,change_satang INTEGER);
    CREATE TABLE bill_payment_evidence(id TEXT PRIMARY KEY,bill_id TEXT NOT NULL,payment_id TEXT NOT NULL,
      status TEXT NOT NULL,is_synthetic INTEGER NOT NULL,uploaded_at TEXT NOT NULL);
    CREATE TABLE settings_revisions(id TEXT PRIMARY KEY,setting_key TEXT NOT NULL,revision INTEGER NOT NULL,value_json TEXT NOT NULL,state TEXT NOT NULL,author_id TEXT,created_at TEXT);
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0048_rms_line_outbox.sql"), "utf8"));
  const now = new Date().toISOString();
  const expiry = new Date(Date.now() + 60 * 60_000).toISOString();
  const users = [
    ["owner-1", "owner@example.test", "Synthetic Owner", "owner"],
    ["manager-1", "manager@example.test", "Synthetic Manager", "manager"],
    ["marketing-1", "marketing@example.test", "Synthetic Marketing", "marketing"],
    ["staff-1", "staff@example.test", "Synthetic Staff", "staff"],
  ] as const;
  const tokenEntries: Array<{ role: string; token: string; csrf: string }> = [];
  for (const [id, email, displayName, role] of users) {
    sqlite.prepare("INSERT INTO users VALUES (?, ?, ?, ?, 'active', 'development')").run(id, email, displayName, role);
    const token = `${role}-notification-session-token`;
    const csrf = `csrf-${role}`;
    tokenEntries.push({ role, token, csrf });
    sqlite.prepare(`INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'development')`).run(
      `session-${role}`, id, createHash("sha256").update(token).digest("hex"), csrf, now, expiry, now,
    );
  }
  sqlite.prepare("INSERT INTO role_permissions VALUES ('owner','*'),('manager','service-days:manage'),('marketing','rms:notifications:manage'),('staff','rms:notifications:manage')").run();

  sqlite.prepare("INSERT INTO bills VALUES ('bill-1','BILL-20261130-0001',1)").run();
  const addPayment = sqlite.prepare(`INSERT INTO bill_payments (id,bill_id,method,status,created_at,verified_at)
    VALUES (?, 'bill-1','bank_transfer','pending',?,NULL)`);
  addPayment.run("payment-evidence", now);
  addPayment.run("payment-verified", now);
  addPayment.run("payment-rejected", now);
  sqlite.prepare("INSERT INTO bill_payment_evidence VALUES ('11111111-1111-4111-8111-111111111111','bill-1','payment-evidence','uploading',1,?)").run(now);
  sqlite.prepare("UPDATE bill_payment_evidence SET status='pending' WHERE id='11111111-1111-4111-8111-111111111111'").run();
  sqlite.prepare("UPDATE bill_payments SET status='verified',verified_at=? WHERE id='payment-verified'").run(now);
  sqlite.prepare("UPDATE bill_payments SET status='rejected',verified_at=? WHERE id='payment-rejected'").run(now);
  if (withProviderMigration) sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0071_line_provider_acceptance.sql"), "utf8"));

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
  app.use("*", async (context, next) => { context.set("requestId", "line-notification-test"); await next(); });
  app.route("/api/v1", rmsNotificationApi);
  app.route("/api/v1", paymentEvidenceApi);
  app.route("/api/v1", serviceDaysApi);
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", LINE_DELIVERY_ENABLED: "true",
    LINE_CHANNEL_ACCESS_TOKEN: "synthetic-line-token", LINE_RECIPIENT_ID: "synthetic-recipient", DB: db } as unknown as Env;
  return { app, db, env, sqlite, tokenEntries };
}

function publishedLineSettings(sqlite: DatabaseSync, enabled: boolean) {
  const value = {
    displayNameTh: "ร้านทดสอบ", displayNameEn: null, phone: null, email: null, addressTh: null, addressEn: null,
    directionsUrl: null,
    openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown", opensAt: null, closesAt: null })),
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null }, enabledLanguages: ["th"],
    orderingDeviceLimit: 20, reservationRequestsEnabled: false,
    paymentPolicy: { acceptedMethods: [], officialQrMediaAssetId: null, vatRatePercent: null },
    emailNotificationsEnabled: false, lineNotificationsEnabled: enabled, privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  };
  sqlite.prepare("INSERT INTO settings_revisions (id, setting_key, revision, value_json, state) VALUES (?, 'restaurant_profile', 1, ?, 'published')")
    .run("settings-line", JSON.stringify(value));
}

function headers(session: { token: string; csrf: string }, extra: Record<string, string> = {}) {
  return { Origin: "http://localhost", Cookie: `nonna_session=${session.token}`, "X-CSRF-Token": session.csrf, ...extra };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

describe("synthetic RMS LINE outbox", () => {
  it("preserves existing synthetic attempts when adding provider acceptance state", () => {
    const { sqlite } = database(false);
    const outbox = sqlite.prepare("SELECT id FROM rms_notification_outbox WHERE event_type='payment_verified'").get() as { id: string };
    const now = new Date().toISOString();
    sqlite.prepare(`UPDATE rms_notification_outbox SET state='delivered',attempt_count=1,updated_at=?,delivered_at=?,revision=2 WHERE id=?`)
      .run(now, now, outbox.id);
    sqlite.prepare(`INSERT INTO rms_notification_attempts
      (id,outbox_id,attempt_number,idempotency_key,request_hash,synthetic_outcome,result_state,error_code,started_at,finished_at,result_revision)
      VALUES ('old-attempt',?,1,'legacy-notification-key-01',?,'delivered','delivered',NULL,?,?,2)`)
      .run(outbox.id, "a".repeat(64), now, now);

    sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0071_line_provider_acceptance.sql"), "utf8"));

    expect(sqlite.prepare(`SELECT attempt_kind,outcome,result_state,provider_request_id FROM rms_notification_attempts WHERE id='old-attempt'`).get())
      .toEqual({ attempt_kind: "synthetic", outcome: "delivered", result_state: "delivered", provider_request_id: null });
    expect(sqlite.prepare("SELECT state,accepted_at,delivered_at FROM rms_notification_outbox WHERE id=?").get(outbox.id))
      .toEqual({ state: "delivered", accepted_at: null, delivered_at: now });
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  });

  it("enqueues only payment evidence upload, verification and rejection with a PII-minimal payload", () => {
    const { sqlite } = database();
    const events = sqlite.prepare(`SELECT event_type AS eventType, event_key AS eventKey, channel, state, payload_json AS payload
      FROM rms_notification_outbox ORDER BY event_type`).all() as Array<Record<string, string>>;
    expect(events.map((event) => event.eventType)).toEqual([
      "payment_evidence_uploaded", "payment_rejected", "payment_verified",
    ]);
    expect(events.every((event) => event.channel === "line" && event.state === "pending")).toBe(true);
    expect(new Set(events.map((event) => event.eventKey)).size).toBe(3);
    expect(events.map((event) => event.payload).join(" ")).not.toContain("@example.test");
    expect(events.map((event) => event.payload).join(" ")).not.toContain("Synthetic");
  });

  it("enforces local owner/manager access, CSRF, idempotency and a four-attempt synthetic ceiling", async () => {
    const { app, db, env, sqlite, tokenEntries } = database();
    const session = (role: string) => tokenEntries.find((entry) => entry.role === role)!;
    const list = (user?: { token: string; csrf: string }, runtime = env) => app.request("http://localhost/api/v1/admin/rms-notifications",
      { headers: user ? headers(user) : {} }, runtime);
    expect((await list()).status).toBe(401);
    expect((await list(session("marketing"))).status).toBe(403);
    expect((await list(session("staff"))).status).toBe(403);
    const stagingEnv = { ...env, APP_ENV: "staging" } as unknown as Env;
    expect((await list(session("manager"), stagingEnv)).status).toBe(404);

    const manager = session("manager");
    const listing = await list(manager);
    expect(listing.status).toBe(200);
    const queue = await listing.json() as { items: Array<{ id: string; eventType: string; state: string }>; synthetic: boolean; externalDeliveryEnabled: boolean };
    expect(queue.synthetic).toBe(true);
    expect(queue.externalDeliveryEnabled).toBe(false);
    expect(queue.items).toHaveLength(3);
    const uploaded = queue.items.find((item) => item.eventType === "payment_evidence_uploaded")!;
    const path = `http://localhost/api/v1/admin/rms-notifications/${uploaded.id}/process`;
    const bodyFor = (revision: number, syntheticOutcome: string) => JSON.stringify({ expectedRevision: revision, syntheticOutcome });
    const noCsrf = await app.request(path, {
      method: "POST", headers: { Origin: "http://localhost", Cookie: `nonna_session=${manager.token}`, "Idempotency-Key": "notification-attempt-0001", "Content-Type": "application/json" },
      body: bodyFor(1, "delivered"),
    }, env);
    expect(noCsrf.status).toBe(403);

    const attempt = async (revision: number, number: number) => app.request(path, {
      method: "POST", headers: headers(manager, { "Idempotency-Key": `notification-attempt-${String(number).padStart(4, "0")}`, "Content-Type": "application/json" }),
      body: bodyFor(revision, "transient_failure"),
    }, env);
    const first = await attempt(1, 1);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ state: "retry", attempts: 1, revision: 2, created: true, synthetic: true });
    const replay = await attempt(1, 1);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ state: "retry", attempts: 1, revision: 2, created: false });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM rms_notification_attempts").get()).toEqual({ count: 1 });
    const changedReplay = await app.request(path, {
      method: "POST", headers: headers(manager, { "Idempotency-Key": "notification-attempt-0001", "Content-Type": "application/json" }),
      body: bodyFor(1, "delivered"),
    }, env);
    expect(changedReplay.status).toBe(409);

    expect((await attempt(2, 2)).status).toBe(200);
    expect((await attempt(3, 3)).status).toBe(200);
    const exhausted = await attempt(4, 4);
    expect(exhausted.status).toBe(200);
    expect(await exhausted.json()).toMatchObject({ state: "failed", attempts: 4, revision: 5 });
    expect((await attempt(5, 5)).status).toBe(409);
    expect(sqlite.prepare("SELECT state,attempt_count,last_error_code FROM rms_notification_outbox WHERE id=?").get(uploaded.id))
      .toEqual({ state: "failed", attempt_count: 4, last_error_code: "synthetic_retry_exhausted" });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM rms_notification_attempts WHERE outbox_id=?").get(uploaded.id)).toEqual({ count: 4 });

    const verifiedEvent = queue.items.find((item) => item.eventType === "payment_verified")!;
    const delivered = await app.request(`http://localhost/api/v1/admin/rms-notifications/${verifiedEvent.id}/process`, {
      method: "POST", headers: headers(session("owner"), { "Idempotency-Key": "owner-notification-success-01", "Content-Type": "application/json" }),
      body: JSON.stringify({ expectedRevision: 1, syntheticOutcome: "delivered" }),
    }, env);
    expect(delivered.status).toBe(200);
    expect(await delivered.json()).toMatchObject({ state: "delivered", attempts: 1, created: true, synthetic: true });
    expect(await db.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='rms.notification.synthetic_attempt'").first())
      .toEqual({ count: 5 });
  });

  it("does not permit unbounded retry outcomes", () => {
    expect(resolveSyntheticState("transient_failure", 3)).toEqual({ state: "retry", errorCode: "synthetic_transient_failure" });
    expect(resolveSyntheticState("transient_failure", 4)).toEqual({ state: "failed", errorCode: "synthetic_retry_exhausted" });
    expect(resolveSyntheticState("permanent_failure", 1)).toEqual({ state: "failed", errorCode: "synthetic_permanent_failure" });
    expect(resolveSyntheticState("delivered", 1)).toEqual({ state: "delivered", errorCode: null });
    expect(resolveProviderState("transient_failure", "provider_transport_failed", 4)).toEqual({ state: "failed", errorCode: "provider_retry_exhausted" });
    expect(resolveProviderState("accepted", null, 1)).toEqual({ state: "accepted", errorCode: null });
    expect(paymentEvidenceUrl(undefined, "11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(paymentEvidenceUrl("http://app.example.test", "11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(paymentEvidenceUrl("https://app.example.test", "11111111-1111-4111-8111-111111111111"))
      .toBe("https://app.example.test/api/v1/staff/payment-evidence/11111111-1111-4111-8111-111111111111/file");
  });

  it("queues one aggregate-only manager summary from a closed and reconciled synthetic service day", async () => {
    const { app, env: baseEnv, sqlite, tokenEntries } = database();
    const dayId = "synthetic-day-summary";
    const businessDate = "2026-11-30";
    sqlite.prepare("INSERT INTO service_days VALUES (?, ?, 'closed', 2, 1)").run(dayId, businessDate);
    sqlite.prepare(`INSERT INTO bill_payments
      (id,bill_id,method,status,created_at,verified_at,received_amount_satang,change_satang)
      VALUES ('payment-summary','bill-1','cash','verified',?,?,1000,100)`).run(new Date().toISOString(), new Date().toISOString());
    sqlite.prepare("INSERT INTO service_day_attributions VALUES ('attr-summary',?,'payment.verified','payment-summary',?,1)")
      .run(dayId, new Date().toISOString());
    sqlite.prepare("INSERT INTO bill_payment_allocations VALUES ('allocation-summary','payment-summary',800,100)").run();
    sqlite.prepare(`INSERT INTO service_day_reconciliations
      (id,service_day_id,method,revision,expected_payment_count,expected_satang,counted_satang,variance_reason,actor_id,created_at)
      VALUES ('cash-reconciliation',?,'cash',1,1,900,900,NULL,'manager-1',?)`).run(dayId, new Date().toISOString());

    const manager = tokenEntries.find((entry) => entry.role === "manager")!;
    const staff = tokenEntries.find((entry) => entry.role === "staff")!;
    const path = `http://localhost/api/v1/staff/service-days/${dayId}/notification-summary`;
    const queue = async (user: typeof manager, runtime = baseEnv) => app.request(path, {
      method: "POST", headers: headers(user),
    }, runtime);
    expect((await queue(staff)).status).toBe(403);

    sqlite.prepare("INSERT INTO service_days VALUES ('open-summary-day','2026-12-01','open',1,1)").run();
    expect((await app.request("http://localhost/api/v1/staff/service-days/open-summary-day/notification-summary", {
      method: "POST", headers: headers(manager),
    }, baseEnv)).status).toBe(409);
    sqlite.prepare("INSERT INTO service_days VALUES ('closed-unreconciled','2026-11-29','closed',2,1)").run();
    sqlite.prepare(`INSERT INTO bill_payments
      (id,bill_id,method,status,created_at,verified_at,received_amount_satang,change_satang)
      VALUES ('payment-unreconciled','bill-1','bank_transfer','verified',?,?,500,0)`).run(new Date().toISOString(), new Date().toISOString());
    sqlite.prepare("INSERT INTO service_day_attributions VALUES ('attr-unreconciled','closed-unreconciled','payment.verified','payment-unreconciled',?,1)")
      .run(new Date().toISOString());
    expect((await app.request("http://localhost/api/v1/staff/service-days/closed-unreconciled/notification-summary", {
      method: "POST", headers: headers(manager),
    }, baseEnv)).status).toBe(409);
    const directInsert = sqlite.prepare(`INSERT INTO rms_notification_outbox
      (id,event_key,event_type,channel,payment_id,evidence_id,bill_id,bill_reference_snapshot,
       service_day_id,service_day_date_snapshot,payload_json,created_at,updated_at,revision,is_synthetic)
      VALUES (?,'service-day-summary:' || ?, 'service_day_summary','line',NULL,NULL,NULL,NULL,?,?,?, ?, ?,1,1)`);
    const emptySummary = JSON.stringify({ businessDate: "2026-12-01", verifiedPayments: 0, settledRevenueSatang: 0,
      cashReceivedSatang: 0, cashChangeSatang: 0, cashSettledSatang: 0, bankTransferSettledSatang: 0,
      tipSatang: 0, refundSatang: 0, refundedTipSatang: 0, recoveredPayments: 0 });
    expect(() => directInsert.run("a".repeat(32), "open-summary-day", "open-summary-day", "2026-12-01", emptySummary,
      new Date().toISOString(), new Date().toISOString())).toThrow(/rms_notification_requires_synthetic_payment_event/);
    const unreconciledSummary = JSON.stringify({ ...JSON.parse(emptySummary), businessDate: "2026-11-29" });
    expect(() => directInsert.run("b".repeat(32), "closed-unreconciled", "closed-unreconciled", "2026-11-29", unreconciledSummary,
      new Date().toISOString(), new Date().toISOString())).toThrow(/rms_notification_requires_synthetic_payment_event/);

    const created = await queue(manager);
    expect(created.status).toBe(201);
    const result = await created.json() as { id: string; created: boolean; summary: Record<string, number | string> };
    expect(result).toMatchObject({
      serviceDayId: dayId, businessDate, state: "pending", created: true,
      summary: { businessDate, verifiedPayments: 1, settledRevenueSatang: 800, cashReceivedSatang: 1000,
        cashChangeSatang: 100, cashSettledSatang: 800, bankTransferSettledSatang: 0, tipSatang: 100,
        refundSatang: 0, refundedTipSatang: 0, recoveredPayments: 0 },
    });
    expect(result.id).toMatch(/^[a-f0-9]{32}$/);
    const replay = await queue(manager);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ id: result.id, created: false });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM rms_notification_outbox WHERE event_type='service_day_summary'").get())
      .toEqual({ count: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='rms.notification.service_day_summary_created'").get())
      .toEqual({ count: 1 });
    const listed = await app.request("http://localhost/api/v1/admin/rms-notifications", { headers: headers(manager) }, baseEnv);
    expect(listed.status).toBe(200);
    const listedQueue = await listed.json() as { items: Array<Record<string, unknown>> };
    expect(listedQueue.items.find((item) => item.id === result.id)).toMatchObject({
      eventType: "service_day_summary", billReference: null, serviceDayDate: businessDate,
    });

    const env = { ...baseEnv, NONNA_APPLICATION_BASE_URL: "https://app.example.test" } as unknown as Env;
    const fetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body)) as { to: string; messages: Array<{ text: string }> };
      const message = payload.messages[0]?.text ?? "";
      expect(message).toContain(businessDate);
      expect(message).toContain("ยืนยัน 1 รายการ");
      expect(message).toContain("ยอดชำระ 800 สตางค์");
      expect(message).not.toContain(dayId);
      expect(message).not.toContain("payment-summary");
      expect(message).not.toContain("BILL-20261130-0001");
      return new Response("mock LINE acceptance", { status: 200, headers: { "x-line-request-id": "summary-request-1" } });
    });
    vi.stubGlobal("fetch", fetcher);
    try {
      const deliverPath = `http://localhost/api/v1/admin/rms-notifications/${result.id}/deliver`;
      const deliver = (key: string) => app.request(deliverPath, {
        method: "POST", headers: headers(manager, { "Idempotency-Key": key, "Content-Type": "application/json" }),
        body: JSON.stringify({ expectedRevision: 1 }),
      }, env);
      expect((await deliver("summary-disabled-attempt-01")).status).toBe(403);
      expect(fetcher).not.toHaveBeenCalled();
      publishedLineSettings(sqlite, true);
      expect((await deliver("summary-provider-attempt-01")).status).toBe(200);
      expect((await deliver("summary-provider-attempt-01")).status).toBe(200);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(sqlite.prepare("SELECT state,delivered_at FROM rms_notification_outbox WHERE id=?").get(result.id))
        .toEqual({ state: "accepted", delivered_at: null });
      expect(sqlite.prepare("SELECT status FROM bill_payments WHERE id='payment-summary'").get()).toEqual({ status: "verified" });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps provider delivery disabled until explicit local configuration and records acceptance, not delivery", async () => {
    const { app, env: baseEnv, sqlite, tokenEntries } = database();
    const env = { ...baseEnv, NONNA_APPLICATION_BASE_URL: "https://app.example.test" } as unknown as Env;
    const manager = tokenEntries.find((entry) => entry.role === "manager")!;
    const deliver = async (id: string, key: string) => app.request(`http://localhost/api/v1/admin/rms-notifications/${id}/deliver`, {
      method: "POST", headers: headers(manager, { "Idempotency-Key": key, "Content-Type": "application/json" }),
      body: JSON.stringify({ expectedRevision: 1 }),
    }, env);
    const rows = sqlite.prepare("SELECT id FROM rms_notification_outbox WHERE event_type='payment_evidence_uploaded'").all() as Array<{ id: string }>;
    const id = rows[0]!.id;
    const fetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const requestHeaders = new Headers(init?.headers);
      expect(requestHeaders.has("Authorization")).toBe(true);
      expect(requestHeaders.get("X-Line-Retry-Key")).toMatch(/^[0-9a-f-]{36}$/);
      const payload = JSON.parse(String(init?.body)) as { to: string; messages: Array<{ text: string }> };
      expect(payload.messages[0]?.text).toContain("BILL-20261130-0001");
      expect(payload.messages[0]?.text).toContain("https://app.example.test/api/v1/staff/payment-evidence/11111111-1111-4111-8111-111111111111/file");
      return new Response("LINE response bodies are not delivery evidence", { status: 200, headers: { "x-line-request-id": "line-request-1" } });
    });
    vi.stubGlobal("fetch", fetcher);
    try {
      const disabledQueue = await app.request("http://localhost/api/v1/admin/rms-notifications", { headers: headers(manager) }, env);
      expect((await disabledQueue.json() as { externalDeliveryEnabled: boolean }).externalDeliveryEnabled).toBe(false);
      expect((await deliver(id, "provider-attempt-disabled-01")).status).toBe(403);
      expect(fetcher).not.toHaveBeenCalled();

      publishedLineSettings(sqlite, true);
      const enabledQueue = await app.request("http://localhost/api/v1/admin/rms-notifications", { headers: headers(manager) }, env);
      expect((await enabledQueue.json() as { externalDeliveryEnabled: boolean }).externalDeliveryEnabled).toBe(true);
      const first = await deliver(id, "provider-attempt-accepted-01");
      expect(first.status).toBe(200);
      expect(await first.json()).toMatchObject({ state: "accepted", attempts: 1, revision: 2, created: true, synthetic: false });
      const replay = await deliver(id, "provider-attempt-accepted-01");
      expect(replay.status).toBe(200);
      expect(await replay.json()).toMatchObject({ state: "accepted", created: false });
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(sqlite.prepare("SELECT state, accepted_at IS NOT NULL AS accepted, delivered_at FROM rms_notification_outbox WHERE id=?").get(id))
        .toEqual({ state: "accepted", accepted: 1, delivered_at: null });
      expect(sqlite.prepare("SELECT attempt_kind, outcome, result_state, provider_request_id FROM rms_notification_attempts WHERE outbox_id=?").get(id))
        .toEqual({ attempt_kind: "provider", outcome: "accepted", result_state: "accepted", provider_request_id: "line-request-1" });
      expect(sqlite.prepare("SELECT status FROM bill_payments WHERE id='payment-evidence'").get()).toEqual({ status: "pending" });
      const listed = await app.request("http://localhost/api/v1/admin/rms-notifications", { headers: headers(manager) }, env);
      const listing = await listed.text();
      expect(listing).not.toContain("synthetic-line-token");
      expect(listing).not.toContain("synthetic-recipient");
      expect((await app.request("http://localhost/api/v1/staff/payment-evidence/11111111-1111-4111-8111-111111111111/file", {}, env)).status).toBe(401);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not send private evidence notifications without an HTTPS application origin", async () => {
    const { app, env, sqlite, tokenEntries } = database();
    publishedLineSettings(sqlite, true);
    const manager = tokenEntries.find((entry) => entry.role === "manager")!;
    const rows = sqlite.prepare("SELECT id FROM rms_notification_outbox WHERE event_type='payment_evidence_uploaded'").all() as Array<{ id: string }>;
    const id = rows[0]!.id;
    const fetcher = vi.fn(async () => new Response("unexpected", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    try {
      const response = await app.request(`http://localhost/api/v1/admin/rms-notifications/${id}/deliver`, {
        method: "POST", headers: headers(manager, { "Idempotency-Key": "provider-no-origin-0001", "Content-Type": "application/json" }),
        body: JSON.stringify({ expectedRevision: 1 }),
      }, env);
      expect(response.status).toBe(403);
      expect(fetcher).not.toHaveBeenCalled();
      expect(sqlite.prepare("SELECT state,attempt_count AS attempts FROM rms_notification_outbox WHERE id=?").get(id))
        .toEqual({ state: "pending", attempts: 0 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps verified payment truth unchanged when its notification permanently fails", async () => {
    const { app, env, sqlite, tokenEntries } = database();
    const manager = tokenEntries.find((entry) => entry.role === "manager")!;
    const queueResponse = await app.request("http://localhost/api/v1/admin/rms-notifications", {
      headers: headers(manager),
    }, env);
    const queue = await queueResponse.json() as { items: Array<{ id: string; eventType: string }> };
    const verified = queue.items.find((item) => item.eventType === "payment_verified")!;
    const paymentBefore = sqlite.prepare("SELECT status, verified_at FROM bill_payments WHERE id='payment-verified'").get();

    const response = await app.request(`http://localhost/api/v1/admin/rms-notifications/${verified.id}/process`, {
      method: "POST",
      headers: headers(manager, { "Idempotency-Key": "payment-state-is-independent-01", "Content-Type": "application/json" }),
      body: JSON.stringify({ expectedRevision: 1, syntheticOutcome: "permanent_failure" }),
    }, env);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ state: "failed", attempts: 1, revision: 2, created: true, synthetic: true });
    expect(sqlite.prepare("SELECT status, verified_at FROM bill_payments WHERE id='payment-verified'").get()).toEqual(paymentBefore);
    expect(sqlite.prepare("SELECT state, last_error_code FROM rms_notification_outbox WHERE id=?").get(verified.id))
      .toEqual({ state: "failed", last_error_code: "synthetic_permanent_failure" });
  });
});
