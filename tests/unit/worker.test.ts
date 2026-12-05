import { describe, expect, it } from "vitest";
import worker from "../../src/worker";
import { syntheticMediaKey, syntheticR2Bucket } from "../fixtures/media";

const environment = (media: ReturnType<typeof syntheticR2Bucket>, enabled = "true", assetApproved = true) => ({
  APP_ENV: "development",
  DEV_AUTH_ENABLED: "true",
  RESERVATIONS_ENABLED: "true",
  RESERVATION_TOKEN_SECRET: "nonna-local-synthetic-reservation-token-key-v1",
  PUBLIC_ORIGIN: "",
  MEDIA_PUBLISHING_ENABLED: enabled,
  ASSETS: { fetch: () => new Response() },
  MEDIA: media,
  DB: {
    prepare: () => ({ bind: (key: string) => ({ first: async () => assetApproved ? { objectKey: key } : null }) }),
  } as unknown as D1Database,
});

describe("Worker foundation", () => {
  it("serves the frozen liveness route without caching and returns a request ID", async () => {
    const response = await worker.request("http://localhost/healthz");

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Request-ID")).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=()");
    expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(response.headers.get("Strict-Transport-Security")).toBeNull();
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("sets HSTS only on HTTPS responses", async () => {
    const response = await worker.request("https://nonna.example/healthz");

    expect(response.status).toBe(200);
    expect(response.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
  });

  it("preserves the INIT-001 health route for existing local callers", async () => {
    const response = await worker.request("http://localhost/api/health");

    expect(response.status).toBe(200);
    expect(response.headers.get("X-Request-ID")).toBeTruthy();
    expect(await response.json()).toEqual({ status: "ok", service: "nonna-cafe" });
  });

  it("returns a stable, correlated error envelope for unknown API routes", async () => {
    const response = await worker.request("http://localhost/api/v1/unknown", {
      headers: { "x-request-id": "codex-test-001" },
    });

    expect(response.status).toBe(404);
    expect(response.headers.get("X-Request-ID")).toBe("codex-test-001");
    expect(await response.json()).toEqual({
      code: "NOT_FOUND",
      message: "The requested resource was not found.",
      requestId: "codex-test-001",
    });
  });

  it("replaces unsafe client request IDs", async () => {
    const response = await worker.request("http://localhost/api/v1/unknown", {
      headers: { "x-request-id": "<script>" },
    });

    expect(response.headers.get("X-Request-ID")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("serves only manifest-listed optimized media from the configured R2 provider", async () => {
    const bucket = syntheticR2Bucket();
    const response = await worker.request(`http://localhost/media/${syntheticMediaKey}`, {}, environment(bucket));

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toContain("max-age");
    expect(await response.text()).toBe("synthetic-media-fixture");
    expect(bucket.reads).toEqual([syntheticMediaKey]);
  });

  it("does not query R2 for original or unlisted media keys", async () => {
    const bucket = syntheticR2Bucket();
    const response = await worker.request(
      "http://localhost/media/v0.1.0/NONNA-FB-000012/masters/original.jpg",
      {},
      environment(bucket),
    );

    expect(response.status).toBe(404);
    expect((await response.json() as { code: string }).code).toBe("NOT_FOUND");
    expect(bucket.reads).toEqual([]);
  });

  it("does not serve an approved key when the D1 asset is pending or archived", async () => {
    const bucket = syntheticR2Bucket();
    const response = await worker.request(`http://localhost/media/${syntheticMediaKey}`, {}, environment(bucket, "true", false));

    expect(response.status).toBe(404);
    expect(bucket.reads).toEqual([]);
  });

  it("keeps media disabled outside authorized environments", async () => {
    const bucket = syntheticR2Bucket();
    const response = await worker.request(`http://localhost/media/${syntheticMediaKey}`, {}, environment(bucket, "false"));

    expect(response.status).toBe(404);
    expect(bucket.reads).toEqual([]);
  });

  it("keeps synthetic reservation submission unavailable outside local development", async () => {
    const response = await worker.request("http://localhost/api/v1/reservations", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify({}),
    }, { ...environment(syntheticR2Bucket()), APP_ENV: "production", RESERVATIONS_ENABLED: "false" });

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "NOT_FOUND" });
  });

  it("keeps liveness separate from fail-closed operational readiness", async () => {
    const production = {
      APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual",
      RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "false", ASSETS: { fetch: () => new Response() },
    } as never;
    const health = await worker.request("https://nonna.example/healthz", {}, production);
    const readiness = await worker.request("https://nonna.example/readyz", {}, production);
    const readinessBody = await readiness.text();

    expect(health.status).toBe(200);
    expect(readiness.status).toBe(503);
    expect(readiness.headers.get("Cache-Control")).toBe("no-store");
    expect(readinessBody).not.toContain("production");
    expect(JSON.parse(readinessBody)).toEqual({ status: "not_ready" });
  });

  it("serves a neutral unconfigured public page while retaining the owner app shell", async () => {
    const assetRequests: string[] = [];
    const production = {
      APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual",
      RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "false",
      ASSETS: { fetch: (request: Request) => { assetRequests.push(new URL(request.url).pathname); return new Response("owner app shell"); } },
    } as never;
    const homepage = await worker.request("https://nonna.example/en/menu", {}, production);
    const admin = await worker.request("https://nonna.example/admin", {}, production);

    expect(homepage.status).toBe(200);
    expect(await homepage.text()).toContain("The website is being prepared.");
    expect(assetRequests).toEqual(["/admin"]);
    expect(await admin.text()).toBe("owner app shell");

    const script = await worker.request("https://nonna.example/assets/admin.js", {}, production);
    expect(script.status).toBe(200);
    expect(assetRequests).toEqual(["/admin", "/assets/admin.js"]);
  });

  it("falls back to the built SPA entry when an owner deep link is missing from the asset adapter", async () => {
    const assetRequests: string[] = [];
    const environment = {
      APP_ENV: "test", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "disposable",
      DEV_AUTH_ENABLED: "false",
      ASSETS: { fetch: async (request: Request) => {
        const path = new URL(request.url).pathname;
        assetRequests.push(path);
        return path === "/index.html" ? new Response("built SPA entry") : new Response("not found", { status: 404 });
      } },
    } as never;

    const response = await worker.request("https://nonna.example/admin/", {}, environment);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("built SPA entry");
    expect(assetRequests).toEqual(["/admin/", "/index.html"]);
  });

  it("keeps every HTML entrypoint fail-closed when production configuration is invalid", async () => {
    const assetRequests: string[] = [];
    const invalid = {
      APP_ENV: "production", APP_LIFECYCLE: "operatinal", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "false", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
      PRODUCTION_PUBLIC_CONTENT_ENABLED: "true", PRODUCTION_PUBLIC_CONTENT_APPROVED: "true",
      PUBLIC_CONTENT_ENABLED: "true", PUBLIC_ORIGIN: "https://nonnacafe.cc.cd", DB: {}, MEDIA: {}, PRIVATE_MEDIA: {}, BACKUPS: {},
      ASSETS: { fetch: (request: Request) => { assetRequests.push(new URL(request.url).pathname); return new Response("built artifact"); } },
    } as never;
    const homepage = await worker.request("https://nonna.example/", {}, invalid);
    const indexDocument = await worker.request("https://nonna.example/index.html", {}, invalid);
    const publicApi = await worker.request("https://nonna.example/api/v1/public/restaurant-settings?locale=th", {}, invalid);
    const script = await worker.request("https://nonna.example/assets/app.js", {}, invalid);

    expect(homepage.status).toBe(200);
    expect(indexDocument.status).toBe(200);
    expect(await homepage.text()).toContain("The website is being prepared.");
    expect(await indexDocument.text()).toContain("The website is being prepared.");
    expect(publicApi.status).toBe(404);
    expect(script.status).toBe(200);
    expect(await script.text()).toBe("built artifact");
    expect(assetRequests).toEqual(["/assets/app.js"]);
  });

  it("serves a private-cache maintenance page while preserving the owner app shell", async () => {
    const assetRequests: string[] = [];
    const media = syntheticR2Bucket();
    const maintenance = {
      APP_ENV: "production", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "actual",
      RESOURCE_SCOPE: "production", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
      PRODUCTION_AUTH_ENABLED: "true", PRODUCTION_OWNER_ACCESS_APPROVED: "true",
      PRODUCTION_SECURITY_REVIEW_APPROVED: "true", PROTECTED_OWNER_EMAIL: "owner@example.invalid",
      MEDIA_PUBLISHING_ENABLED: "true", MEDIA: media, DB: { prepare: () => { throw new Error("maintenance must stop public data access"); } },
      ASSETS: { fetch: (request: Request) => { assetRequests.push(new URL(request.url).pathname); return new Response("owner app shell"); } },
    } as never;
    const homepage = await worker.request("https://nonna.example/en/menu", {}, maintenance);
    const admin = await worker.request("https://nonna.example/admin", {}, maintenance);
    const adminScript = await worker.request("https://nonna.example/assets/admin.js", {}, maintenance);
    const adminStyles = await worker.request("https://nonna.example/assets/admin.css", {}, maintenance);
    const publicSettings = await worker.request("https://nonna.example/api/v1/public/restaurant-settings?locale=th", {}, maintenance);
    const contact = await worker.request("https://nonna.example/api/v1/contact", { method: "POST" }, maintenance);
    const campaignLink = await worker.request("https://nonna.example/r/0123456789abcdef0123456789abcdef", {}, maintenance);
    const publicMedia = await worker.request(`https://nonna.example/media/${syntheticMediaKey}`, {}, maintenance);

    expect(homepage.status).toBe(503);
    expect(homepage.headers.get("Cache-Control")).toBe("no-store");
    const page = await homepage.text();
    expect(page).toContain("ขณะนี้เว็บไซต์กำลังปิดปรับปรุง");
    expect(page).toContain("The website is temporarily unavailable for maintenance.");
    expect(page).not.toContain("database");
    expect(await admin.text()).toBe("owner app shell");
    expect(await adminScript.text()).toBe("owner app shell");
    expect(await adminStyles.text()).toBe("owner app shell");
    expect(publicSettings.status).toBe(404);
    expect(contact.status).toBe(404);
    expect(campaignLink.status).toBe(404);
    expect(publicMedia.status).toBe(404);
    expect(media.reads).toEqual([]);
    expect(assetRequests).toEqual(["/admin", "/assets/admin.js", "/assets/admin.css"]);
  });

  it.each([
    { module: "reservations", path: "/api/v1/reservations" },
    { module: "staff_ordering", path: "/api/v1/staff/dining-sessions/session-1/orders" },
    { module: "billing", path: "/api/v1/staff/billing/sessions/session-1/request" },
    { module: "service_day", path: "/api/v1/staff/service-days/open" },
  ] as const)("enforces a saved $module suspension in the local synthetic workspace", async ({ module, path }) => {
    const statements: string[] = [];
    const db = {
      prepare(sql: string) {
        statements.push(sql);
        return { bind: () => ({ first: async () => ({ revision: 4,
          valueJson: JSON.stringify({ suspendedModules: [module], reasonCode: "safety_incident" }),
          updatedAt: "2026-12-04T15:00:00.000Z" }) }) };
      },
    } as unknown as D1Database;
    const response = await worker.request(`http://localhost${path}`, { method: "POST" }, {
      APP_ENV: "development", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "synthetic", RESOURCE_SCOPE: "local",
      DEV_AUTH_ENABLED: "true", DB: db,
    } as never);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(statements[0]).toContain("COALESCE(author.is_synthetic, 1) = 1");
  });

  it("returns ready only after explicit production gates, isolated bindings and a live D1 check", async () => {
    const production = {
      APP_ENV: "production", APP_LIFECYCLE: "operational", DATA_PROVENANCE: "actual",
      RESOURCE_SCOPE: "production", PUBLIC_ORIGIN: "https://nonna.example", PROTECTED_OWNER_EMAIL: "owner@example.invalid",
      DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PRODUCTION_AUTH_ENABLED: "true",
      PRODUCTION_OWNER_ACCESS_APPROVED: "true",
      PRODUCTION_OPERATION_ENABLED: "true", PRODUCTION_PUBLIC_CONTENT_ENABLED: "true", PRODUCTION_PUBLIC_CONTENT_APPROVED: "true",
      PUBLIC_CONTENT_ENABLED: "true",
      PRODUCTION_SECURITY_REVIEW_APPROVED: "true", PRODUCTION_RELEASE_APPROVED: "true",
      DB: { prepare: () => ({ first: async () => ({ ready: 1 }) }) },
      MEDIA: {}, PRIVATE_MEDIA: {}, BACKUPS: {}, ASSETS: { fetch: () => new Response() },
    } as never;
    const response = await worker.request("https://nonna.example/readyz", {}, production);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ready" });
  });
});
