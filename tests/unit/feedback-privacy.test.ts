import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { Hono } from "hono";
import type { RequestEnvironment } from "../../src/modules/auth";
import { feedbackNotificationApi } from "../../src/modules/feedback-notifications";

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

function fixture(noticeRevision?: number, storageLocale: "en" | "th" = "en") {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec(`
    CREATE TABLE pages(id TEXT PRIMARY KEY,slug TEXT NOT NULL,kind TEXT NOT NULL,archived_at TEXT);
    CREATE TABLE page_publications(page_id TEXT NOT NULL,locale TEXT NOT NULL,revision_id TEXT NOT NULL);
    CREATE TABLE content_page_revisions(id TEXT PRIMARY KEY,page_id TEXT NOT NULL,locale TEXT NOT NULL,state TEXT NOT NULL,is_synthetic INTEGER NOT NULL,revision INTEGER NOT NULL);
    CREATE TABLE feedback_idempotency(idempotency_key_hash TEXT PRIMARY KEY,payload_hash TEXT NOT NULL,feedback_id TEXT NOT NULL,created_at TEXT NOT NULL,expires_at TEXT NOT NULL);
    CREATE TABLE customer_feedback(id TEXT PRIMARY KEY,public_reference TEXT NOT NULL,locale TEXT NOT NULL,overall_rating INTEGER NOT NULL,
      food_rating INTEGER,service_rating INTEGER,atmosphere_rating INTEGER,comment TEXT,notice_version TEXT NOT NULL,
      moderation_state TEXT NOT NULL,revision INTEGER NOT NULL,is_synthetic INTEGER NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE feedback_rate_limits(identifier_hash TEXT PRIMARY KEY,window_started_at TEXT NOT NULL,attempts INTEGER NOT NULL);
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT NOT NULL,entity_type TEXT NOT NULL,entity_id TEXT NOT NULL,
      request_id TEXT NOT NULL,occurred_at TEXT NOT NULL,details_json TEXT NOT NULL);
  `);
  if (noticeRevision) {
    const revisionId = `privacy-revision-${noticeRevision}`;
    sqlite.prepare("INSERT INTO pages VALUES ('privacy-page','privacy','page',NULL)").run();
    sqlite.prepare("INSERT INTO page_publications VALUES ('privacy-page',?,?)").run(storageLocale, revisionId);
    sqlite.prepare("INSERT INTO content_page_revisions VALUES (?, 'privacy-page',?,'published',1,?)").run(revisionId, storageLocale, noticeRevision);
  }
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
  app.use("*", async (context, next) => { context.set("requestId", "feedback-privacy-test"); await next(); });
  app.route("/api/v1", feedbackNotificationApi);
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db } as unknown as Env;
  return { app, env, sqlite };
}

function body(noticeVersion: string, locale: "en" | "th-TH" = "en") {
  return { locale, overallRating: 4, foodRating: null, serviceRating: null, atmosphereRating: null,
    comment: null, noticeVersion, privacyNoticeAccepted: true };
}

function submit(app: Hono<RequestEnvironment>, env: Env, noticeVersion: string, locale: "en" | "th-TH" = "en") {
  return app.request("http://localhost/api/v1/feedback", {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify(body(noticeVersion, locale)),
  }, env);
}

afterEach(() => { for (const database of databases.splice(0)) database.close(); });

describe("feedback privacy notice revision", () => {
  it("stores the exact currently published revision", async () => {
    const { app, env, sqlite } = fixture(2);
    const response = await submit(app, env, "2");
    expect(response.status).toBe(201);
    expect(sqlite.prepare("SELECT notice_version AS noticeVersion FROM customer_feedback").get()).toEqual({ noticeVersion: "2" });
  });

  it("uses the published Thai revision for Thai submissions", async () => {
    const { app, env, sqlite } = fixture(3, "th");
    const response = await submit(app, env, "3", "th-TH");
    expect(response.status).toBe(201);
    expect(sqlite.prepare("SELECT notice_version AS noticeVersion FROM customer_feedback").get()).toEqual({ noticeVersion: "3" });
  });

  it("rejects stale consent and pauses submissions when no notice is published", async () => {
    const current = fixture(2);
    const stale = await submit(current.app, current.env, "1");
    expect(stale.status).toBe(409);
    expect(current.sqlite.prepare("SELECT COUNT(*) AS count FROM customer_feedback").get()).toEqual({ count: 0 });

    const missing = fixture();
    const unavailable = await submit(missing.app, missing.env, "1");
    expect(unavailable.status).toBe(503);
    expect(missing.sqlite.prepare("SELECT COUNT(*) AS count FROM customer_feedback").get()).toEqual({ count: 0 });
  });
});
