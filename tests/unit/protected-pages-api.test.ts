import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { assumeAttestedProductOwner } from "./helpers/assume-attested-product-owner";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, expect, it } from "vitest";
import worker from "../../src/worker";
import { digest } from "../../src/modules/auth";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";

const sqliteDatabases: DatabaseSync[] = [];

it("preserves synthetic page provenance and isolates protected page routes in migration 0084", () => {
  const sqlite = new DatabaseSync(":memory:");
  sqliteDatabases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0001_content_media.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0002_persistent_platform.sql"), "utf8"));
  sqlite.exec("ALTER TABLE users ADD COLUMN is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic IN (0, 1))");
  const now = "2026-12-03T00:00:00.000Z";
  sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at)
    VALUES ('synthetic-owner', 'synthetic@example.test', 'Synthetic Owner', 'owner', 'active', 'development', ?, ?),
      ('actual-owner', 'actual@example.test', 'Owner', 'owner', 'active', 'development', ?, ?)`)
    .run(now, now, now, now);
  sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES ('actual-marketing', 'marketing@example.test', 'Marketing', 'marketing', 'active', 'development', ?, ?, 0)`)
    .run(now, now);
  sqlite.prepare("UPDATE users SET is_synthetic = 0 WHERE id = 'actual-owner'").run();
  sqlite.prepare("INSERT INTO pages (id, slug, kind, created_at, updated_at) VALUES ('synthetic-home', 'home', 'page', ?, ?)")
    .run(now, now);
  sqlite.prepare(`INSERT INTO content_page_revisions
    (id, slug, locale, revision, state, title, content_json, created_at, published_at, page_id, seo_json, author_id, approval_state, is_synthetic)
    VALUES ('synthetic-home-en', 'home', 'en', 1, 'published', 'Sample', '[]', ?, ?, 'synthetic-home', '{}', 'synthetic-owner', 'approved', 1)`)
    .run(now, now);
  sqlite.prepare("INSERT INTO page_publications (page_id, locale, revision_id, published_at) VALUES ('synthetic-home', 'en', 'synthetic-home-en', ?)")
    .run(now);

  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0084_protected_page_provenance.sql"), "utf8"));
  expect(sqlite.prepare("SELECT is_synthetic FROM pages WHERE id = 'synthetic-home'").get()).toEqual({ is_synthetic: 1 });
  expect(sqlite.prepare("SELECT is_synthetic FROM content_page_revisions WHERE id = 'synthetic-home-en'").get()).toEqual({ is_synthetic: 1 });
  expect(sqlite.prepare("SELECT revision_id FROM page_publications WHERE page_id = 'synthetic-home'").get()).toEqual({ revision_id: "synthetic-home-en" });

  sqlite.prepare(`INSERT INTO pages (id, slug, kind, is_synthetic, created_at, updated_at)
    VALUES ('actual-home', 'protected-home-actual', 'page', 0, ?, ?)`)
    .run(now, now);
  sqlite.prepare(`INSERT INTO protected_page_routes (page_id, public_slug, created_by, created_at)
    VALUES ('actual-home', 'home', 'actual-owner', ?)`)
    .run(now);
  sqlite.prepare(`INSERT INTO content_page_revisions
    (id, slug, locale, revision, state, title, content_json, created_at, page_id, seo_json, author_id, approval_state, is_synthetic)
    VALUES ('actual-home-en', 'protected-home-actual', 'en', 1, 'draft', 'Owner content', '[]', ?, 'actual-home', '{}', 'actual-owner', 'none', 0)`)
    .run(now);
  expect(sqlite.prepare("SELECT public_slug FROM protected_page_routes WHERE page_id = 'actual-home'").get()).toEqual({ public_slug: "home" });

  expect(() => sqlite.prepare(`INSERT INTO protected_page_routes (page_id, public_slug, created_by, created_at)
    VALUES ('synthetic-home', 'bad-route', 'actual-owner', ?)`)
    .run(now)).toThrow(/protected_page_route_requires_actual_page_author/);
  expect(() => sqlite.prepare(`INSERT INTO content_page_revisions
    (id, slug, locale, revision, state, title, content_json, created_at, page_id, seo_json, author_id, approval_state, is_synthetic)
    VALUES ('mixed-provenance', 'protected-home-actual', 'th', 1, 'draft', 'Mixed', '[]', ?, 'actual-home', '{}', 'actual-owner', 'none', 1)`)
    .run(now)).toThrow(/content_page_revision_provenance_mismatch/);
  expect(() => sqlite.prepare(`INSERT INTO content_page_revisions
    (id, slug, locale, revision, state, title, content_json, created_at, page_id, seo_json, author_id, approval_state, is_synthetic)
    VALUES ('unauthorized-author', 'protected-home-actual', 'th', 1, 'draft', 'Mixed', '[]', ?, 'actual-home', '{}', 'actual-marketing', 'none', 0)`)
    .run(now)).toThrow(/content_page_revision_provenance_mismatch/);
  expect(() => sqlite.prepare("UPDATE protected_page_routes SET public_slug = 'renamed' WHERE page_id = 'actual-home'").run())
    .toThrow(/protected_page_route_identity_immutable/);
  expect(() => sqlite.prepare("UPDATE content_page_revisions SET title = 'Changed' WHERE id = 'actual-home-en'").run())
    .toThrow(/protected_page_revision_content_immutable/);
  expect(() => sqlite.prepare("DELETE FROM content_page_revisions WHERE id = 'actual-home-en'").run())
    .toThrow(/protected_page_revision_no_delete/);
  expect(() => sqlite.prepare("UPDATE pages SET is_synthetic = 1 WHERE id = 'actual-home'").run())
    .toThrow(/pages_synthetic_status_immutable/);
});

type Query = { sql: string; values: unknown[] };
type FixtureOptions = { feature?: boolean; role?: "owner" | "manager" | "marketing"; list?: boolean };

async function setup(options: FixtureOptions = {}) {
  const email = "owner@example.test";
  const session = {
    sessionId: "protected-session", csrfToken: "protected-csrf-token-12345678901234567890",
    authMethod: "email_password", verifiedEmailHash: await digest(email), id: "actual-owner", email,
    displayName: "Owner", role: options.role ?? "owner",
  };
  const queries: Query[] = [];
  const batches: Query[][] = [];
  const capabilities = options.role === "marketing" ? ["content:read", "content:write"]
    : ["content:read", "content:write", "content:review", "content:publish"];
  const DB = {
    prepare(sql: string) {
      const query: Query & { bind: (...values: unknown[]) => unknown; first: () => Promise<unknown>; all: () => Promise<unknown>; run: () => Promise<unknown> } = {
        sql, values: [],
        bind(...values) { this.values = values; return this; },
        async first() {
          queries.push(query);
          if (sql.includes("FROM sessions s")) return session;
          if (sql.includes("FROM content_page_revisions revision")) return null;
          return null;
        },
        async all() {
          queries.push(query);
          if (sql.includes("FROM role_permissions")) return { results: capabilities.map((capability) => ({ capability })) };
          if (sql.includes("FROM protected_page_routes route") && options.list) return { results: [{
            slug: "about-us", kind: "page", locale: "en", revision: 1, state: "published", approvalState: "approved",
            title: "About NONNA", seoJson: "{}", contentJson: "[]", synthetic: 0, publishedRevision: 1,
          }] };
          return { results: [] };
        },
        async run() { queries.push(query); return { meta: { changes: 1 } }; },
      };
      return query;
    },
    async batch(statements: Query[]) {
      batches.push(statements);
      return statements.map(() => ({ meta: { changes: 1 } }));
    },
  } as unknown as D1Database;
  assumeAttestedProductOwner(DB, { id: "actual-owner", email, sessionId: "protected-session" });
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_CMS_ENABLED: options.feature === false ? "false" : "true",
    PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", DB,
  } as unknown as Env;
  return { env, queries, batches, origin: "https://staging-nonna.example.test" };
}

afterEach(() => {
  for (const database of sqliteDatabases.splice(0)) database.close();
});

class SQLiteD1Statement {
  constructor(private readonly sqlite: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SQLiteD1Statement(this.sqlite, this.sql, values); }
  async first<T>() { return (this.sqlite.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.sqlite.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const result = this.sqlite.prepare(this.sql).run(...this.values);
    return { success: true as const, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

async function protectedPageDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  sqliteDatabases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0001_content_media.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0002_persistent_platform.sql"), "utf8"));
  sqlite.exec(`ALTER TABLE users ADD COLUMN is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic IN (0,1));
    ALTER TABLE sessions ADD COLUMN auth_method TEXT NOT NULL DEFAULT 'development';
    CREATE TABLE account_auth_credentials(user_id TEXT PRIMARY KEY REFERENCES users(id), password_hash TEXT,
      email_verified_at TEXT, verified_email_hash TEXT);
    CREATE TABLE protected_auth_identities(user_id TEXT PRIMARY KEY REFERENCES users(id), auth_method TEXT NOT NULL,
      is_synthetic INTEGER NOT NULL, created_at TEXT NOT NULL, activated_at TEXT NOT NULL);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY, user_id TEXT, classification TEXT, employment_status TEXT);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT, activated_at TEXT, pin_hash TEXT);`);
  const now = new Date().toISOString();
  const email = "owner@example.test";
  sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES ('synthetic-owner', 'synthetic@example.test', 'Synthetic Owner', 'owner', 'active', 'development', ?, ?, 1),
      ('actual-owner', ?, 'Owner', 'owner', 'active', 'development', ?, ?, 0)`)
    .run(now, now, email, now, now);
  sqlite.prepare(`INSERT INTO account_auth_credentials (user_id, password_hash, email_verified_at, verified_email_hash)
    VALUES ('actual-owner', 'not-used-in-session-test', ?, ?)`)
    .run(now, await digest(email));
  sqlite.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES ('actual-owner', 'email_password', 0, ?, ?)`)
    .run(now, now);
  sqlite.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
    VALUES ('protected-session', 'actual-owner', ?, 'protected-csrf-token-12345678901234567890', ?, ?, 'email_password')`)
    .run(await digest("protected-token"), now, new Date(Date.now() + 60 * 60_000).toISOString());
  sqlite.prepare("INSERT INTO pages (id, slug, kind, created_at, updated_at) VALUES ('synthetic-about', 'about-us', 'page', ?, ?)")
    .run(now, now);
  sqlite.prepare(`INSERT INTO content_page_revisions
    (id, slug, locale, revision, state, title, content_json, created_at, published_at, page_id, seo_json, author_id, approval_state, is_synthetic)
    VALUES ('synthetic-about-en', 'about-us', 'en', 1, 'published', 'Sample', '[]', ?, ?, 'synthetic-about', '{}', 'synthetic-owner', 'approved', 1)`)
    .run(now, now);
  sqlite.prepare("INSERT INTO page_publications (page_id, locale, revision_id, published_at) VALUES ('synthetic-about', 'en', 'synthetic-about-en', ?)")
    .run(now);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0084_protected_page_provenance.sql"), "utf8"));

  const DB = {
    prepare(sql: string) { return new SQLiteD1Statement(sqlite, sql); },
    async batch(statements: SQLiteD1Statement[]) {
      const result: Array<{ success: true; meta: { changes: number; last_row_id: number } }> = [];
      sqlite.exec("BEGIN");
      try {
        for (const statement of statements) result.push(await statement.run());
        sqlite.exec("COMMIT");
        return result;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  assumeAttestedProductOwner(DB, { id: "actual-owner", email, sessionId: "protected-session" });
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_CMS_ENABLED: "true",
    PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", DB,
  } as unknown as Env;
  return { sqlite, env, origin: "https://staging-nonna.example.test" };
}

it("keeps protected page routes unobservable when the CMS feature is disabled", async () => {
  const fixture = await setup({ feature: false, list: true });
  const response = await worker.request(`${fixture.origin}/api/v1/admin/protected/pages`, {
    headers: { Cookie: "nonna_session=protected-token" },
  }, fixture.env);
  expect(response.status).toBe(404);
  expect(fixture.queries).toHaveLength(0);
});

it("lists only mapped actual pages through the protected owner scope", async () => {
  const fixture = await setup({ list: true });
  const response = await worker.request(`${fixture.origin}/api/v1/admin/protected/pages`, {
    headers: { Cookie: "nonna_session=protected-token" },
  }, fixture.env);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ pages: [{ slug: "about-us", synthetic: false }] });
  const listQuery = fixture.queries.find(({ sql }) => sql.includes("FROM protected_page_routes route"));
  expect(listQuery?.sql).toContain("page.is_synthetic = 0");
  expect(listQuery?.sql).toContain("current.is_synthetic = 0");
});

it("requires owner or manager role and CSRF before protected content mutations", async () => {
  const body = { slug: "about-us", kind: "page", locale: "en", title: "About", description: null, blocks: [] };
  const marketing = await setup({ role: "marketing" });
  const roleDenied = await worker.request(`${marketing.origin}/api/v1/admin/protected/pages`, {
    method: "POST", headers: { Cookie: "nonna_session=protected-token", Origin: marketing.origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, marketing.env);
  expect(roleDenied.status).toBe(403);
  expect(marketing.batches).toHaveLength(0);

  const owner = await setup();
  const csrfDenied = await worker.request(`${owner.origin}/api/v1/admin/protected/pages`, {
    method: "POST", headers: { Cookie: "nonna_session=protected-token", Origin: owner.origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, owner.env);
  expect(csrfDenied.status).toBe(403);
  expect(owner.batches).toHaveLength(0);

  const accepted = await setup();
  const created = await worker.request(`${accepted.origin}/api/v1/admin/protected/pages`, {
    method: "POST", headers: {
      Cookie: "nonna_session=protected-token", Origin: accepted.origin,
      "X-CSRF-Token": "protected-csrf-token-12345678901234567890", "Content-Type": "application/json",
    }, body: JSON.stringify(body),
  }, accepted.env);
  expect(created.status).toBe(201);
  const statements = accepted.batches[0];
  expect(statements.map(({ sql }) => sql).join("\n")).toContain("INSERT INTO protected_page_routes");
  expect(statements[0].sql).toContain("VALUES (?, ?, ?, 0, ?, ?)");
  expect(statements.some(({ sql }) => sql.includes("approval_state, is_synthetic") && sql.includes("'none', 0"))).toBe(true);
  expect(statements.at(-1)?.sql).toContain("INSERT INTO audit_events");
});

it("authors, publishes, revises, and rolls back actual content without crossing synthetic provenance", async () => {
  const fixture = await protectedPageDatabase();
  const headers = {
    Cookie: "nonna_session=protected-token", Origin: fixture.origin,
    "X-CSRF-Token": "protected-csrf-token-12345678901234567890", "Content-Type": "application/json",
  };
  const pageUrl = `${fixture.origin}/api/v1/admin/protected/pages`;
  const created = await worker.request(pageUrl, {
    method: "POST", headers,
    body: JSON.stringify({ slug: "about-us", kind: "page", locale: "en", title: "About us", description: null, blocks: [] }),
  }, fixture.env);
  expect(created.status).toBe(201);

  const translated = await worker.request(pageUrl, {
    method: "POST", headers,
    body: JSON.stringify({ slug: "about-us", kind: "page", locale: "th-TH", title: "เกี่ยวกับเรา", description: null, blocks: [] }),
  }, fixture.env);
  expect(translated.status).toBe(201);

  const listed = await worker.request(pageUrl, { headers }, fixture.env);
  expect(listed.status).toBe(200);
  const listedPages = (await listed.json() as { pages: Array<{ slug: string; locale: string; synthetic: boolean; revision: number }> }).pages;
  expect(listedPages).toHaveLength(2);
  expect(listedPages).toContainEqual(expect.objectContaining({ slug: "about-us", locale: "th-TH", synthetic: false, revision: 1 }));
  const revisions = await worker.request(`${pageUrl}/about-us/revisions?locale=th-TH`, { headers }, fixture.env);
  expect(revisions.status).toBe(200);

  for (const action of ["review", "approve", "publish"]) {
    const response = await worker.request(`${pageUrl}/about-us/${action}`, {
      method: "POST", headers, body: JSON.stringify({ locale: "en", expectedRevision: 1 }),
    }, fixture.env);
    expect(response.status, action).toBe(200);
  }
  const publicEnvironment = isolatedActualTestEnv(fixture.env as unknown as Record<string, unknown>);
  const publicPage = await worker.request(`${fixture.origin}/api/v1/public/pages/about-us?locale=en`, {}, publicEnvironment);
  expect(publicPage.status).toBe(200);
  expect(await publicPage.json()).toMatchObject({ slug: "about-us", title: "About us", synthetic: false });
  const disabledProduction = await worker.request(`${fixture.origin}/api/v1/public/pages/about-us?locale=en`, {}, {
    ...publicEnvironment, TEST_PUBLIC_CONTENT_ENABLED: "false",
  } as unknown as Env);
  expect(disabledProduction.status).toBe(404);
  const localSynthetic = await worker.request(`${fixture.origin}/api/v1/public/pages/about-us?locale=en`, {}, {
    ...fixture.env, APP_ENV: "development", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "synthetic", RESOURCE_SCOPE: "local",
    DEV_AUTH_ENABLED: "true", PROTECTED_AUTH_ENABLED: "false", PROTECTED_CMS_ENABLED: "false",
  } as unknown as Env);
  expect(localSynthetic.status).toBe(200);
  expect(await localSynthetic.json()).toMatchObject({ slug: "about-us", synthetic: true });
  expect(fixture.sqlite.prepare(`SELECT is_synthetic, state FROM content_page_revisions
    WHERE page_id = (SELECT page_id FROM protected_page_routes WHERE public_slug = 'about-us')`).get()).toEqual({
    is_synthetic: 0, state: "published",
  });
  expect(fixture.sqlite.prepare("SELECT revision_id FROM page_publications WHERE page_id = (SELECT page_id FROM protected_page_routes WHERE public_slug = 'about-us')").get())
    .toMatchObject({ revision_id: expect.any(String) });

  const edited = await worker.request(`${pageUrl}/about-us`, {
    method: "PATCH", headers,
    body: JSON.stringify({ locale: "en", title: "Revised about page", description: null, blocks: [], expectedRevision: 1 }),
  }, fixture.env);
  expect(edited.status).toBe(200);
  const history = await worker.request(`${pageUrl}/about-us/revisions?locale=en`, { headers }, fixture.env);
  expect(history.status).toBe(200);
  expect(await history.json()).toMatchObject({
    revisions: [{ revision: 2, state: "draft" }, { revision: 1, state: "published" }],
  });
  const stalePublish = await worker.request(`${pageUrl}/about-us/publish`, {
    method: "POST", headers, body: JSON.stringify({ locale: "en", expectedRevision: 1 }),
  }, fixture.env);
  expect(stalePublish.status).toBe(409);
  expect(fixture.sqlite.prepare("SELECT COUNT(*) AS total FROM audit_events WHERE action = 'content.page.publish'").get())
    .toEqual({ total: 1 });
  const stale = await worker.request(`${pageUrl}/about-us`, {
    method: "PATCH", headers,
    body: JSON.stringify({ locale: "en", title: "Stale edit", description: null, blocks: [], expectedRevision: 1 }),
  }, fixture.env);
  expect(stale.status).toBe(409);

  const rollback = await worker.request(`${pageUrl}/about-us/rollback`, {
    method: "POST", headers,
    body: JSON.stringify({ locale: "en", expectedRevision: 2, targetRevision: 1 }),
  }, fixture.env);
  expect(rollback.status).toBe(200);
  expect(fixture.sqlite.prepare(`SELECT revision, title, is_synthetic FROM content_page_revisions
    WHERE page_id = (SELECT page_id FROM protected_page_routes WHERE public_slug = 'about-us') AND locale = 'en'
    ORDER BY revision`).all()).toEqual([
    { revision: 1, title: "About us", is_synthetic: 0 },
    { revision: 2, title: "Revised about page", is_synthetic: 0 },
    { revision: 3, title: "About us", is_synthetic: 0 },
  ]);
  expect(fixture.sqlite.prepare("SELECT COUNT(*) AS total FROM audit_events WHERE entity_type = 'page'").get()).toMatchObject({ total: 7 });
  expect(fixture.sqlite.prepare("SELECT COUNT(*) AS total FROM pages WHERE slug = 'about-us' AND is_synthetic = 1").get()).toEqual({ total: 1 });
});

it("publishes actual experiences through their protected public slugs only after the production release gate", async () => {
  const fixture = await protectedPageDatabase();
  const headers = {
    Cookie: "nonna_session=protected-token", Origin: fixture.origin,
    "X-CSRF-Token": "protected-csrf-token-12345678901234567890", "Content-Type": "application/json",
  };
  const pagesUrl = `${fixture.origin}/api/v1/admin/protected/pages`;
  const created = await worker.request(pagesUrl, {
    method: "POST", headers,
    body: JSON.stringify({ slug: "seasonal-evening", kind: "experience", locale: "en", title: "Seasonal evening", description: null, blocks: [] }),
  }, fixture.env);
  expect(created.status).toBe(201);
  for (const action of ["review", "approve", "publish"]) {
    expect((await worker.request(`${pagesUrl}/seasonal-evening/${action}`, {
      method: "POST", headers, body: JSON.stringify({ locale: "en", expectedRevision: 1 }),
    }, fixture.env)).status).toBe(200);
  }
  const publicEnvironment = isolatedActualTestEnv(fixture.env as unknown as Record<string, unknown>);
  const publicExperiences = await worker.request(`${fixture.origin}/api/v1/public/experiences?locale=en`, {}, publicEnvironment);
  expect(publicExperiences.status).toBe(200);
  expect(await publicExperiences.json()).toMatchObject({ items: [{ slug: "seasonal-evening", synthetic: false }] });
  const disabled = await worker.request(`${fixture.origin}/api/v1/public/experiences?locale=en`, {}, {
    ...publicEnvironment, TEST_PUBLIC_CONTENT_ENABLED: "false",
  } as unknown as Env);
  expect(disabled.status).toBe(404);
});
