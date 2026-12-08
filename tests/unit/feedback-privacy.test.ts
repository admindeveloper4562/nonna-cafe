import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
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
  sqlite.exec("PRAGMA foreign_keys=ON");
  const migrations = join(process.cwd(), "migrations");
  for (const file of readdirSync(migrations).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) {
    sqlite.exec(readFileSync(join(migrations, file), "utf8"));
  }
  if (noticeRevision) {
    const now = new Date().toISOString();
    const revisionId = `privacy-revision-${noticeRevision}`;
    sqlite.prepare(`INSERT INTO pages (id, slug, kind, is_synthetic, created_at, updated_at)
      VALUES ('privacy-page', 'privacy', 'page', 1, ?, ?)`).run(now, now);
    sqlite.prepare(`INSERT INTO content_page_revisions
      (id, slug, page_id, locale, revision, state, title, content_json, approval_state, is_synthetic, created_at, published_at)
      VALUES (?, 'privacy', 'privacy-page', ?, ?, 'published', 'Synthetic privacy notice', ?, 'approved', 1, ?, ?)`)
      .run(revisionId, storageLocale, noticeRevision,
        JSON.stringify([{ type: "paragraph", text: "Fictional privacy notice for the isolated feedback test only." }]), now, now);
    sqlite.prepare(`INSERT INTO page_publications (page_id, locale, revision_id, published_at)
      VALUES ('privacy-page', ?, ?, ?)`).run(storageLocale, revisionId, now);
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
