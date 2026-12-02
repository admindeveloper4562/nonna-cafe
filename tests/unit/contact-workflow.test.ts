import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import type { RequestEnvironment } from "../../src/modules/auth";
import { contactApi } from "../../src/modules/contact";

const databases: DatabaseSync[] = [];
const retentionMsForTest = 90 * 24 * 60 * 60_000;
class Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new Statement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() { const result = this.db.prepare(this.sql).run(...this.values); return { success: true, meta: { changes: Number(result.changes) } }; }
}

function database({ withPrivacy = true } = {}) {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT NOT NULL, display_name TEXT NOT NULL, role TEXT NOT NULL,
      status TEXT NOT NULL, auth_provider TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE role_permissions(role TEXT NOT NULL, capability TEXT NOT NULL, PRIMARY KEY(role, capability));
    CREATE TABLE sessions(id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), token_hash TEXT NOT NULL,
      csrf_token TEXT NOT NULL, issued_at TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT, last_seen_at TEXT,
      auth_method TEXT NOT NULL DEFAULT 'password');
    CREATE TABLE employee_records(id TEXT PRIMARY KEY, user_id TEXT, classification TEXT, employment_status TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT, activated_at TEXT, pin_hash TEXT);
    CREATE TABLE audit_events(id TEXT PRIMARY KEY, actor_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL, request_id TEXT NOT NULL, occurred_at TEXT NOT NULL, details_json TEXT NOT NULL);
    CREATE TABLE pages(id TEXT PRIMARY KEY, slug TEXT NOT NULL, kind TEXT NOT NULL, archived_at TEXT);
    CREATE TABLE content_page_revisions(id TEXT PRIMARY KEY, page_id TEXT NOT NULL, locale TEXT NOT NULL,
      revision INTEGER NOT NULL, state TEXT NOT NULL, is_synthetic INTEGER NOT NULL);
    CREATE TABLE page_publications(page_id TEXT NOT NULL, locale TEXT NOT NULL, revision_id TEXT NOT NULL, PRIMARY KEY(page_id, locale));
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0077_contact_workflow.sql"), "utf8"));
  const now = new Date().toISOString();
  for (const [id, email, name, role] of [["owner", "owner@example.test", "Owner", "owner"], ["manager", "manager@example.test", "Manager", "manager"]]) {
    sqlite.prepare("INSERT INTO users VALUES (?, ?, ?, ?, 'active', 'development', ?, ?)").run(id, email, name, role, now, now);
  }
  sqlite.prepare("INSERT INTO role_permissions VALUES ('owner', '*')").run();
  const app = new Hono<RequestEnvironment>();
  app.use("*", async (context, next) => { context.set("requestId", crypto.randomUUID()); await next(); });
  app.route("/api/v1", contactApi);
  const db = {
    prepare: (sql: string) => new Statement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements as unknown as Statement[]) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  } as unknown as D1Database;
  const env = { DB: db, APP_ENV: "development", DEV_AUTH_ENABLED: "true", RESERVATION_TOKEN_SECRET: "test-hmac-secret" } as unknown as Env;
  if (withPrivacy) publishPrivacy(sqlite, 1, 1);
  return { app, env, db, sqlite };
}

function publishPrivacy(db: DatabaseSync, revision: number, synthetic = 1, locale = "en") {
  db.prepare("INSERT OR IGNORE INTO pages VALUES ('privacy-page', 'privacy', 'page', NULL)").run();
  db.prepare("INSERT INTO content_page_revisions VALUES (?, 'privacy-page', ?, ?, 'published', ?)")
    .run(`privacy-${locale}-${revision}`, locale, revision, synthetic);
  db.prepare(`INSERT INTO page_publications VALUES ('privacy-page', ?, ?)
    ON CONFLICT (page_id, locale) DO UPDATE SET revision_id = excluded.revision_id`).run(locale, `privacy-${locale}-${revision}`);
}

function submission(overrides: Record<string, unknown> = {}) {
  return {
    locale: "en", privacyRevision: 1, privacyNoticeAccepted: true, name: "Synthetic Sender",
    email: "sender@example.test", topic: "general", message: "A synthetic contact message.", ...overrides,
  };
}

async function request(app: Hono<RequestEnvironment>, env: Env, path: string, body: unknown, options: {
  token?: string; csrf?: string; idempotencyKey?: string; ip?: string;
} = {}) {
  const url = `http://localhost${path}`;
  return app.request(url, {
    method: "POST", headers: {
      "Content-Type": "application/json", Origin: "http://localhost",
      ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
      ...(options.token ? { Cookie: `nonna_session=${options.token}` } : {}),
      ...(options.csrf ? { "X-CSRF-Token": options.csrf } : {}),
      ...(options.ip ? { "cf-connecting-ip": options.ip } : {}),
    }, body: JSON.stringify(body),
  }, env);
}

async function addSession(db: DatabaseSync, role: "owner" | "manager", token: string) {
  const tokenHash = await digest(token);
  const issuedAt = new Date().toISOString();
  db.prepare("INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method) VALUES (?, ?, ?, ?, ?, ?, 'password')")
    .run(`${role}-session`, role, tokenHash, `${role}-csrf`, issuedAt, new Date(Date.now() + 3_600_000).toISOString());
}

async function digest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

afterEach(() => {
  vi.useRealTimers();
  for (const db of databases.splice(0)) db.close();
});

describe("public contact workflow", () => {
  it("requires a published privacy revision, validates consent, and safely retries by idempotency key", async () => {
    const { app, env, sqlite } = database({ withPrivacy: false });
    const key = "b4b4041f-6886-47d0-bf1d-038c605e8a1a";
    const paused = await request(app, env, "/api/v1/contact", submission(), { idempotencyKey: key });
    expect(paused.status).toBe(503);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM contact_inquiries").get()).toEqual({ count: 0 });

    publishPrivacy(sqlite, 1);
    const stagingEnv = { ...env, APP_ENV: "staging" } as Env;
    const syntheticPolicyOutsideDev = await request(app, stagingEnv, "/api/v1/contact", submission(), {
      idempotencyKey: "b4b4041f-6886-47d0-bf1d-038c605e8a1b",
    });
    expect(syntheticPolicyOutsideDev.status).toBe(503);
    const badConsent = await request(app, env, "/api/v1/contact", submission({ privacyNoticeAccepted: false }), { idempotencyKey: key });
    expect(badConsent.status).toBe(422);
    const staleNotice = await request(app, env, "/api/v1/contact", submission({ privacyRevision: 2 }), { idempotencyKey: key });
    expect(staleNotice.status).toBe(409);

    const first = await request(app, env, "/api/v1/contact", submission(), { idempotencyKey: key, ip: "192.0.2.1" });
    const receipt = await first.json() as { reference: string; createdAt: string };
    const retry = await request(app, env, "/api/v1/contact", submission(), { idempotencyKey: key, ip: "192.0.2.1" });
    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual(receipt);
    publishPrivacy(sqlite, 2);
    const retryAfterNoticeUpdate = await request(app, env, "/api/v1/contact", submission(), { idempotencyKey: key, ip: "192.0.2.1" });
    expect(retryAfterNoticeUpdate.status).toBe(200);
    expect(await retryAfterNoticeUpdate.json()).toEqual(receipt);
    const conflict = await request(app, env, "/api/v1/contact", submission({ message: "Different message" }), { idempotencyKey: key });
    expect(conflict.status).toBe(409);
    expect(sqlite.prepare("SELECT name, email, message, privacy_revision, status, is_synthetic FROM contact_inquiries").get())
      .toEqual({ name: "Synthetic Sender", email: "sender@example.test", message: "A synthetic contact message.", privacy_revision: 1, status: "new", is_synthetic: 1 });
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='contact.submitted'").get()).toEqual({ count: 1 });
    const auditDetails = sqlite.prepare("SELECT details_json FROM audit_events WHERE action='contact.submitted'").get() as { details_json: string };
    expect(auditDetails.details_json).not.toContain("sender@example.test");
    expect(auditDetails.details_json).not.toContain("A synthetic contact message.");
    expect(sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%outbox%'").all()).toEqual([]);
  });

  it("throttles anonymous submissions after three per IP in a 15-minute window", async () => {
    const { app, env, sqlite } = database();
    for (let index = 0; index < 3; index++) {
      const key = `b4b4041f-6886-47d0-bf1d-038c605e8a0${index}`;
      const response = await request(app, env, "/api/v1/contact", submission({ message: `Message ${index}` }), { idempotencyKey: key, ip: "192.0.2.44" });
      expect(response.status).toBe(201);
    }
    const limited = await request(app, env, "/api/v1/contact", submission({ message: "One too many" }),
      { idempotencyKey: "b4b4041f-6886-47d0-bf1d-038c605e8a14", ip: "192.0.2.44" });
    expect(limited.status).toBe(429);
    expect(sqlite.prepare("SELECT attempts FROM contact_rate_limits").get()).toEqual({ attempts: 3 });
  });

  it("accepts a full-length Thai message within the bounded request size", async () => {
    const { app, env, sqlite } = database();
    publishPrivacy(sqlite, 1, 1, "th");
    const response = await request(app, env, "/api/v1/contact",
      submission({ locale: "th-TH", message: "ก".repeat(3000) }), {
        idempotencyKey: "b4b4041f-6886-47d0-bf1d-038c605e8a16", ip: "192.0.2.88",
      });
    expect(response.status).toBe(201);
    expect(sqlite.prepare("SELECT length(message) AS length FROM contact_inquiries").get()).toEqual({ length: 3000 });
  });
});

describe("contact inbox lifecycle", () => {
  it("does not attribute stale same-status retries to a successful operator", async () => {
    const { app, env, sqlite } = database();
    await addSession(sqlite, "manager", "manager-token");
    const created = await request(app, env, "/api/v1/contact", submission(), {
      idempotencyKey: "b4b4041f-6886-47d0-bf1d-038c605e8a17", ip: "192.0.2.89",
    });
    const receipt = await created.json() as { reference: string };
    const id = sqlite.prepare("SELECT id FROM contact_inquiries WHERE public_reference=?").get(receipt.reference) as { id: string };
    const first = await request(app, env, `/api/v1/admin/contacts/${id.id}/status`, { expectedRevision: 1, status: "resolved" },
      { token: "manager-token", csrf: "manager-csrf" });
    const stale = await request(app, env, `/api/v1/admin/contacts/${id.id}/status`, { expectedRevision: 1, status: "resolved" },
      { token: "manager-token", csrf: "manager-csrf" });
    expect(first.status).toBe(200);
    expect(stale.status).toBe(409);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='contact.status_changed'").get())
      .toEqual({ count: 1 });
    await addSession(sqlite, "owner", "owner-token");
    const firstHold = await request(app, env, `/api/v1/admin/contacts/${id.id}/legal-hold`, { expectedRevision: 2, enabled: true },
      { token: "owner-token", csrf: "owner-csrf" });
    const staleHold = await request(app, env, `/api/v1/admin/contacts/${id.id}/legal-hold`, { expectedRevision: 2, enabled: true },
      { token: "owner-token", csrf: "owner-csrf" });
    expect(firstHold.status).toBe(200);
    expect(staleHold.status).toBe(409);
    expect(sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action='contact.legal_hold_changed'").get())
      .toEqual({ count: 1 });
  });

  it("paginates the full filtered inbox so older eligible records stay reachable", async () => {
    const { app, env, sqlite } = database();
    await addSession(sqlite, "manager", "manager-token");
    const insert = sqlite.prepare(`INSERT INTO contact_inquiries
      (id, public_reference, idempotency_key_hash, payload_hash, locale, name, email, topic, message,
       privacy_revision, status, revision, is_synthetic, legal_hold, created_at, updated_at, resolved_at, retention_eligible_at)
      VALUES (?, ?, ?, ?, 'en', 'Synthetic', 'sender@example.test', 'general', 'Message', 1,
        'resolved', 1, 1, 0, ?, ?, ?, ?)`);
    for (let index = 0; index < 205; index += 1) {
      const createdAt = new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString();
      const hash = index.toString(16).padStart(64, "0");
      insert.run(crypto.randomUUID(), `CNT-${index.toString(16).padStart(8, "0").toUpperCase()}`,
        hash, hash, createdAt, createdAt, createdAt, new Date(Date.parse(createdAt) + retentionMsForTest).toISOString());
    }
    const headers = { Cookie: "nonna_session=manager-token" };
    const first = await app.request("http://localhost/api/v1/admin/contacts?status=resolved", { headers }, env);
    const second = await app.request("http://localhost/api/v1/admin/contacts?status=resolved&offset=100", { headers }, env);
    const last = await app.request("http://localhost/api/v1/admin/contacts?status=resolved&offset=200", { headers }, env);
    const pages = await Promise.all([first.json(), second.json(), last.json()]) as Array<{
      items: Array<{ id: string }>; total: number; offset: number; limit: number;
    }>;
    expect(pages.map((page) => page.items.length)).toEqual([100, 100, 5]);
    expect(pages.map(({ total, offset, limit }) => ({ total, offset, limit }))).toEqual([
      { total: 205, offset: 0, limit: 100 }, { total: 205, offset: 100, limit: 100 }, { total: 205, offset: 200, limit: 100 },
    ]);
    expect(new Set(pages.flatMap((page) => page.items.map((item) => item.id))).size).toBe(205);
  });

  it("restricts inbox access, records a 90-day resolution window, and allows owner-only synthetic disposition after expiry", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T10:00:00.000Z"));
    const { app, env, sqlite } = database();
    await addSession(sqlite, "owner", "owner-token");
    await addSession(sqlite, "manager", "manager-token");
    const created = await request(app, env, "/api/v1/contact", submission(), {
      idempotencyKey: "b4b4041f-6886-47d0-bf1d-038c605e8a15", ip: "192.0.2.77",
    });
    const receipt = await created.json() as { reference: string };
    const id = sqlite.prepare("SELECT id FROM contact_inquiries WHERE public_reference=?").get(receipt.reference) as { id: string };

    const unauthorized = await app.request("http://localhost/api/v1/admin/contacts", {}, env);
    expect(unauthorized.status).toBe(401);
    const inbox = await app.request("http://localhost/api/v1/admin/contacts", { headers: { Cookie: "nonna_session=manager-token" } }, env);
    expect(inbox.status).toBe(200);
    expect((await inbox.json() as { items: Array<{ email: string }> }).items[0]?.email).toBe("sender@example.test");

    const managerHold = await request(app, env, `/api/v1/admin/contacts/${id.id}/legal-hold`, { expectedRevision: 1, enabled: true },
      { token: "manager-token", csrf: "manager-csrf" });
    expect(managerHold.status).toBe(403);
    const resolved = await request(app, env, `/api/v1/admin/contacts/${id.id}/status`, { expectedRevision: 1, status: "resolved" },
      { token: "manager-token", csrf: "manager-csrf" });
    expect(resolved.status).toBe(200);
    const retention = sqlite.prepare("SELECT resolved_at AS resolvedAt, retention_eligible_at AS eligibleAt FROM contact_inquiries WHERE id=?").get(id.id) as { resolvedAt: string; eligibleAt: string };
    expect(Date.parse(retention.eligibleAt) - Date.parse(retention.resolvedAt)).toBe(90 * 24 * 60 * 60_000);

    const early = await request(app, env, `/api/v1/admin/contacts/${id.id}/disposition`, { expectedRevision: 2, action: "anonymize" },
      { token: "owner-token", csrf: "owner-csrf" });
    expect(early.status).toBe(409);
    const hold = await request(app, env, `/api/v1/admin/contacts/${id.id}/legal-hold`, { expectedRevision: 2, enabled: true },
      { token: "owner-token", csrf: "owner-csrf" });
    expect(hold.status).toBe(200);
    vi.setSystemTime(new Date(Date.parse(retention.eligibleAt) + 60_000));
    const reauthenticatedAt = new Date().toISOString();
    sqlite.prepare("UPDATE sessions SET issued_at=?, expires_at=?, last_seen_at=?").run(reauthenticatedAt,
      new Date(Date.now() + 3_600_000).toISOString(), reauthenticatedAt);
    const held = await request(app, env, `/api/v1/admin/contacts/${id.id}/disposition`, { expectedRevision: 3, action: "anonymize" },
      { token: "owner-token", csrf: "owner-csrf" });
    expect(held.status).toBe(409);

    const release = await request(app, env, `/api/v1/admin/contacts/${id.id}/legal-hold`, { expectedRevision: 3, enabled: false },
      { token: "owner-token", csrf: "owner-csrf" });
    expect(release.status).toBe(200);
    const disposed = await request(app, env, `/api/v1/admin/contacts/${id.id}/disposition`, { expectedRevision: 4, action: "anonymize" },
      { token: "owner-token", csrf: "owner-csrf" });
    expect(disposed.status).toBe(200);
    expect(await disposed.json()).toMatchObject({ reference: receipt.reference, action: "anonymized", synthetic: true });
    expect(sqlite.prepare("SELECT name, email, message, status, revision, legal_hold FROM contact_inquiries WHERE id=?").get(id.id))
      .toEqual({ name: "Disposed", email: "disposed@example.invalid", message: "[Content removed under retention policy.]", status: "disposed", revision: 5, legal_hold: 0 });
    const actions = (sqlite.prepare("SELECT action FROM audit_events WHERE entity_type='contact'").all() as Array<{ action: string }>)
      .map(({ action }) => action).sort();
    expect(actions).toEqual(["contact.legal_hold_changed", "contact.legal_hold_changed", "contact.status_changed",
      "contact.submitted", "contact.synthetic_disposed"].sort());
  });
});
