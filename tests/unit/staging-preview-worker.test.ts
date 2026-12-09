import { describe, expect, it, vi } from "vitest";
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
