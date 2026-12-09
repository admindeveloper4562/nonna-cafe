import { expect, it, vi } from "vitest";
import app from "../../src/worker";
import { createStagingPreviewWorker } from "../../src/staging-preview-worker";
import { stagingMenuObjectKey, stagingMenuSourceResponse } from "../../src/staging-menu-source";

const origin = "https://staging-nonna.admin-developer4562.workers.dev";
const path = "/api/v1/staging-preview/menu-source";

it("serves the reconciled catalog only through the opted-in, authenticated staging wrapper", async () => {
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const authorization = `Basic ${btoa(`preview:${secret}`)}`;
  const prepare = vi.fn();
  const assets = vi.fn();
  const bucket = { list: async () => ({ objects: [] }) };
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "false", STAGING_PREVIEW_WEBSITE_ENABLED: "true",
    STAGING_PREVIEW_ACCESS_SECRET: secret, DB: { prepare }, ASSETS: { fetch: assets },
    MEDIA: bucket, PRIVATE_MEDIA: bucket, BACKUPS: bucket,
  } as unknown as Parameters<ReturnType<typeof createStagingPreviewWorker>["fetch"]>[1];
  const dispatch = vi.fn(async () => new Response(null, { status: 404 }));
  const menuReader = vi.fn<(_: Pick<R2Bucket, "get">) => Promise<Response>>(async () => Response.json({ resolved: true }));
  const wrapper = createStagingPreviewWorker(dispatch, menuReader);
  const authenticated = (url = origin + path, method = "GET") => new Request(url, { method, headers: { Authorization: authorization } });
  expect((await wrapper.fetch(new Request(origin + path), env)).status).toBe(401);
  expect((await wrapper.fetch(authenticated(), { ...env, STAGING_PREVIEW_WEBSITE_ENABLED: "false" })).status).toBe(404);
  expect((await wrapper.fetch(authenticated("https://unrelated.example" + path), env)).status).toBe(503);
  expect((await wrapper.fetch(authenticated(origin + path, "POST"), env)).status).toBe(404);
  expect((await wrapper.fetch(authenticated(origin + path + "?locale=en"), env)).status).toBe(404);
  expect((await wrapper.fetch(authenticated(), { ...env, APP_ENV: "production" } as unknown as typeof env)).status).toBe(503);
  const result = await wrapper.fetch(authenticated(), env);
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toContain("private");
  expect(result.headers.get("Cache-Control")).toContain("no-store");
  expect(result.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
  expect(result.headers.get("X-Robots-Tag")).toContain("noindex");
  expect(await result.json()).toEqual({ resolved: true });
  expect(menuReader).toHaveBeenCalledExactlyOnceWith(env.PRIVATE_MEDIA);
  expect(dispatch).not.toHaveBeenCalled();
  expect(prepare).not.toHaveBeenCalled();
  expect(assets).not.toHaveBeenCalled();
  // Ordinary application entry never serves the private catalog route, even
  // with staging-shaped bindings. No header or client marker grants it.
  expect((await app.fetch(authenticated(), env)).status).toBe(404);
  expect((await app.fetch(authenticated(), { ...env, APP_ENV: "production" } as unknown as typeof env)).status).toBe(404);
  expect((await wrapper.fetch(authenticated(origin + path + "/extra"), env)).status).toBe(404);
});

it("returns unavailable for missing or nonmatching staging catalog bytes", async () => {
  const get = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({
    size: 65503, arrayBuffer: async () => new Uint8Array(65503).buffer,
  });
  expect((await stagingMenuSourceResponse({ get })).status).toBe(503);
  expect((await stagingMenuSourceResponse({ get })).status).toBe(503);
  expect(get.mock.calls).toEqual([[stagingMenuObjectKey], [stagingMenuObjectKey]]);
});
