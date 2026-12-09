import { describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import app from "../../src/worker";
import { stagingWebsiteReadAuthorized } from "../../src/runtime/staging-website-preview";
import preview, { createStagingPreviewWorker } from "../../src/staging-preview-worker";

const origin = "https://staging-nonna.example.workers.dev";
function fixture() {
  // Ephemeral test credential; not a deployed credential or reusable default.
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const assets = vi.fn(async () => new Response("built application asset", {
    headers: { "Content-Type": "text/html", "Cache-Control": "public, max-age=86400", ETag: '"asset"' },
  }));
  const db = { prepare: vi.fn(() => ({ first: async () => ({ id: 1 }) })) };
  const bucket = { list: async () => ({ objects: [] }) };
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "false", STAGING_PREVIEW_ACCESS_SECRET: secret,
    ASSETS: { fetch: assets }, DB: db, MEDIA: bucket, PRIVATE_MEDIA: bucket, BACKUPS: bucket,
  } as unknown as Parameters<typeof preview.fetch>[1];
  return { env, assets, db, auth: `Basic ${btoa(`preview:${secret}`)}` };
}

function expectPrivate(response: Response) {
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(response.headers.get("CDN-Cache-Control")).toBe("no-store");
  expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
  expect(response.headers.get("Vary")).toContain("Authorization");
}

describe("named staging Preview sign-in wall", () => {
  it.each(["/", "/admin/", "/staff/", "/assets/app.js", "/api/v1/admin/settings", "/api/health", "/readyz"])(
    "challenges anonymous requests to %s before app or storage access", async (path) => {
      const { env, assets, db } = fixture();
      const response = await preview.fetch(new Request(origin + path), env);
      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toMatch(/^Basic realm=/);
      expectPrivate(response);
      expect(assets).not.toHaveBeenCalled();
      expect(db.prepare).not.toHaveBeenCalled();
    },
  );

  it.each(["HEAD", "OPTIONS", "POST"])("also protects %s requests", async (method) => {
    const { env, assets, db } = fixture();
    const response = await preview.fetch(new Request(origin + "/api/v1/admin/settings", { method }), env);
    expect(response.status).toBe(401);
    expectPrivate(response);
    expect(assets).not.toHaveBeenCalled();
    expect(db.prepare).not.toHaveBeenCalled();
  });

  it("requires the correct credential for ordinary browser requests", async () => {
    const { env, auth } = fixture();
    const wrong = fixture().auth;
    const denied = await preview.fetch(new Request(origin + "/admin/", { headers: { Authorization: wrong } }), env);
    expect(denied.status).toBe(401);
    const accepted = await preview.fetch(new Request(origin + "/admin/", { headers: { Authorization: auth } }), env);
    expect(accepted.status).toBe(200);
    expect(await accepted.text()).toBe("built application asset");
    expectPrivate(accepted);
    expect(accepted.headers.has("ETag")).toBe(false);
    const anonymous = await preview.fetch(new Request(origin + "/admin/", { headers: { "If-None-Match": '"asset"' } }), env);
    expect(anonymous.status).toBe(401);
    expectPrivate(anonymous);
  });

  it("delivers real application assets and APIs without forwarding the wall credential", async () => {
    const { env, auth, assets } = fixture();
    const response = await preview.fetch(new Request(origin + "/assets/app.js", { headers: { Authorization: auth, "If-None-Match": '"asset"' } }), env);
    expect(response.status).toBe(200);
    expectPrivate(response);
    expect(assets).toHaveBeenCalledOnce();
    const delivered = assets.mock.calls[0] as unknown as [Request];
    expect(delivered[0].headers.has("Authorization")).toBe(false);
    expect(delivered[0].headers.has("If-None-Match")).toBe(false);
    const api = await preview.fetch(new Request(origin + "/api/health", { headers: { Authorization: auth } }), env);
    expect(api.status).toBe(200);
    expect(await api.json()).toEqual({ status: "ok", service: "nonna-cafe" });
    expectPrivate(api);
    const protectedApi = await preview.fetch(new Request(origin + "/api/v1/admin/settings", { headers: { Authorization: auth } }), env);
    expect(protectedApi.status).toBe(404); // Existing protected feature is disabled.
  });

  it("separates internal asset-cache telemetry from the protected HTTP response", async () => {
    const { env, assets, auth } = fixture();
    assets.mockImplementation(async () => new Response("cached static bytes", {
      headers: { "Content-Type": "application/javascript", "CF-Cache-Status": "HIT", "Age": "60" },
    }));
    const url = origin + "/assets/app.js";
    const response = await preview.fetch(new Request(url, { headers: { Authorization: auth } }), env);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("cached static bytes");
    expectPrivate(response);
    expect(response.headers.has("CF-Cache-Status")).toBe(false);
    expect(response.headers.has("Age")).toBe(false);
    expect((await preview.fetch(new Request(url), env)).status).toBe(401);
    expect(assets).toHaveBeenCalledOnce();

    const other = createStagingPreviewWorker(() => new Response("unexpected cache status", {
      headers: { "CF-Cache-Status": "HIT" },
    }));
    expect((await other.fetch(new Request(url, { headers: { Authorization: auth } }), env)).headers
      .get("CF-Cache-Status")).toBe("HIT");
  });

  it("preserves the ordinary application's request and response boundary", async () => {
    const { env, auth } = fixture();
    const dispatch = vi.fn(async (request: Request, bindings: Env) => {
      expect(request.headers.has("Authorization")).toBe(false);
      expect(request.headers.has("Proxy-Authorization")).toBe(false);
      expect(bindings).not.toHaveProperty("STAGING_PREVIEW_ACCESS_SECRET");
      expect(request.headers.get("Origin")).toBe(origin);
      expect(request.headers.get("Cookie")).toBe("nonna_session=isolated-session");
      expect(request.headers.get("X-CSRF-Token")).toBe("isolated-csrf");
      expect(await request.json()).toEqual({ revision: 1 });
      return new Response("accepted", { status: 201, headers: { "Set-Cookie": "nonna_session=updated; Secure; HttpOnly", "Cache-Control": "public, max-age=3600" } });
    });
    const wrapped = createStagingPreviewWorker(dispatch);
    const response = await wrapped.fetch(new Request(origin + "/api/v1/admin/example", {
      method: "POST", headers: { Authorization: auth, Origin: origin, Cookie: "nonna_session=isolated-session", "X-CSRF-Token": "isolated-csrf", "Content-Type": "application/json" },
      body: JSON.stringify({ revision: 1 }),
    }), env);
    expect(response.status).toBe(201);
    expect(response.headers.get("Set-Cookie")).toContain("HttpOnly");
    expectPrivate(response);
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it("fails closed for absent or invalid configuration and keeps health non-sensitive", async () => {
    const { env, auth, assets, db } = fixture();
    for (const overrides of [
      { STAGING_PREVIEW_ACCESS_SECRET: undefined }, { STAGING_PREVIEW_ACCESS_SECRET: "short" },
      { APP_ENV: "production" }, { RESOURCE_SCOPE: "production" }, { DEV_AUTH_ENABLED: "true" },
      { AUTH_EMAIL_LIVE_ENABLED: "true" }, { ASSETS: undefined },
    ]) {
      const invalid = { ...env, ...overrides } as typeof env;
      const response = await preview.fetch(new Request(origin + "/", { headers: { Authorization: auth } }), invalid);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ status: "unavailable" });
      expectPrivate(response);
      expect((await preview.fetch(new Request(origin + "/healthz"), invalid)).status).toBe(503);
    }
    expect(assets).not.toHaveBeenCalled();
    expect(db.prepare).not.toHaveBeenCalled();
    const health = await preview.fetch(new Request(origin + "/healthz"), env);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: "ok" });
    expectPrivate(health);
  });
});

const websiteOrigin = "https://staging-nonna.admin-developer4562.workers.dev";

class ReadStatement {
  constructor(private readonly database: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new ReadStatement(this.database, this.sql, values); }
  async first() { return this.database.prepare(this.sql).get(...this.values) ?? null; }
  async all() { return { results: this.database.prepare(this.sql).all(...this.values), success: true }; }
}

describe("private staging website profile", () => {
  it("grants only a fresh authorized request's internal bindings in the named isolated Preview", async () => {
    const { env, auth } = fixture();
    const enabled = { ...env, STAGING_PREVIEW_WEBSITE_ENABLED: "true" };
    const dispatch = vi.fn(async (_request: Request, bindings: Env) => {
      expect(stagingWebsiteReadAuthorized(bindings)).toBe(true);
      expect(bindings).not.toHaveProperty("STAGING_PREVIEW_ACCESS_SECRET");
      expect(bindings).not.toHaveProperty("STAGING_PREVIEW_WEBSITE_ENABLED");
      return new Response("<!doctype html><html><head></head><body>Website</body></html>", { headers: { "Content-Type": "text/html" } });
    });
    const wrapped = createStagingPreviewWorker(dispatch);
    const anonymous = await wrapped.fetch(new Request(websiteOrigin + "/"), enabled);
    expect(anonymous.status).toBe(401);
    expect(dispatch).not.toHaveBeenCalled();
    const response = await wrapped.fetch(new Request(websiteOrigin + "/", { headers: { Authorization: auth } }), enabled);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<meta name="nonna-staging-website" content="read-only">');
    expectPrivate(response);
    expect(stagingWebsiteReadAuthorized(enabled)).toBe(false);
    const wrongHost = await wrapped.fetch(new Request(origin + "/", { headers: { Authorization: auth } }), enabled);
    expect(wrongHost.status).toBe(503);
    const writeProfile = await wrapped.fetch(new Request(websiteOrigin + "/", { headers: { Authorization: auth } }),
      { ...enabled, PROTECTED_ACTUAL_RESERVATIONS_ENABLED: "true" } as unknown as typeof enabled);
    expect(writeProfile.status).toBe(503);
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it("uses migrated published menu reads without synthetic rows, owner sign-in or customer writes", async () => {
    const { env, auth } = fixture();
    const database = new DatabaseSync(":memory:");
    try {
      database.exec("PRAGMA foreign_keys=ON");
      const migrations = join(process.cwd(), "migrations");
      for (const name of readdirSync(migrations).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort()) {
        database.exec(readFileSync(join(migrations, name), "utf8"));
      }
      const now = new Date().toISOString();
      // These records exist only in this disposable test database. No owner
      // identity, restaurant data or approval is provisioned in staging.
      for (const [id, scope] of [["review-test-actual", 0], ["review-test-synthetic", 1]] as const) {
        database.prepare(`INSERT INTO menu_categories (id,slug,state,revision,is_synthetic,created_at,updated_at)
          VALUES (?,?,'published',1,?,?,?)`).run(id, id, scope, now, now);
        database.prepare(`INSERT INTO menu_category_revisions (category_id,revision,slug,sort_order,active,state,created_at,approved_at,published_at)
          VALUES (?,1,?,0,1,'published',?,?,?)`).run(id, id, now, now, now);
        database.prepare("UPDATE menu_categories SET published_revision=1 WHERE id=?").run(id);
        database.prepare(`INSERT INTO menu_category_translations (category_id,locale,revision,name,state)
          VALUES (?,'th-TH',1,?,'published')`).run(id, id);
        const item = `${id}-item`;
        database.prepare(`INSERT INTO menu_items (id,slug,category_id,price_satang,revision,is_synthetic,created_at,updated_at)
          VALUES (?,?,?,100,1,?,?,?)`).run(item, item, id, scope, now, now);
        database.prepare(`INSERT INTO menu_item_revisions (item_id,revision,category_id,price_satang,available,sold_out,state,created_at,approved_at,published_at,preparation_station)
          VALUES (?,1,?,100,1,0,'published',?,?,?,'food')`).run(item, id, now, now, now);
        database.prepare(`INSERT INTO menu_translations (item_id,revision,locale,name,state)
          VALUES (?,1,'th-TH',?,'published')`).run(item, item);
        database.prepare("UPDATE menu_items SET published_revision=1 WHERE id=?").run(item);
      }
      const prepare = vi.fn((sql: string) => new ReadStatement(database, sql));
      const enabled = { ...env, STAGING_PREVIEW_WEBSITE_ENABLED: "true", DB: { prepare } as unknown as D1Database };
      const menuPath = "/api/v1/public/menu?locale=th-TH";
      const before = await app.fetch(new Request(websiteOrigin + menuPath), enabled);
      expect(before.status).toBe(404);
      expect(prepare).not.toHaveBeenCalled();
      expect((await preview.fetch(new Request(websiteOrigin + menuPath), enabled)).status).toBe(401);
      expect(prepare).not.toHaveBeenCalled();
      const headers = { Authorization: auth };
      const response = await preview.fetch(new Request(websiteOrigin + menuPath, { headers }), enabled);
      expect(response.status, await response.clone().text()).toBe(200);
      expectPrivate(response);
      const menu = await response.json() as { syntheticContent: boolean; categories: { id: string }[]; items: { id: string; orderable: boolean; synthetic: boolean }[] };
      expect(menu.syntheticContent).toBe(false);
      expect(menu.categories.map(({ id }) => id)).toEqual(["review-test-actual"]);
      expect(menu.items).toHaveLength(1);
      expect(menu.items[0]).toMatchObject({ id: "review-test-actual-item", synthetic: false, orderable: false });
      const missing = await preview.fetch(new Request(websiteOrigin + "/api/v1/public/pages/home?locale=th-TH", { headers }), enabled);
      expect(missing.status).toBe(404);
      const contact = await preview.fetch(new Request(websiteOrigin + "/api/v1/contact", { method: "POST", headers }), enabled);
      expect(contact.status).toBe(404);
      const session = await preview.fetch(new Request(websiteOrigin + "/api/v1/auth/session", { headers }), enabled);
      expect(session.status).toBe(401);
      expect(database.prepare("SELECT count(*) AS count FROM users").get()).toEqual({ count: 0 });
    } finally { database.close(); }
  });
});
