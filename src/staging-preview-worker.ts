import app from "./worker";
import { grantStagingOwnerEmail, stagingEmailBindingNames, type StagingOwnerEmailBindings } from "./runtime/staging-owner-email-scope";
import { stagingMenuSourceResponse } from "./staging-menu-source";
import { stagingCuratedContentResponse } from "./staging-curated-content";
import { grantStagingWebsiteRead, namedStagingPreviewUrl } from "./runtime/staging-website-preview";
import smokeWorker from "./staging-smoke-worker";
import { digest } from "./modules/auth";
import { grantStagingOwnerMfa, type StagingOwnerMfaBindings } from "./runtime/staging-owner-mfa";
import { grantStagingOwnerEnrollment, stagingOwnerBootstrapPath, type StagingOwnerEnrollmentBindings } from "./runtime/staging-owner-enrollment";
import { evaluateRuntimePolicy, type RuntimeEnvironment } from "./runtime/environment-policy";

// This entry point is selected only by the standalone named Preview config.
// Never export the application's scheduled handler from this wrapper.
type PreviewBindings = Env & StagingOwnerEmailBindings & StagingOwnerEnrollmentBindings & StagingOwnerMfaBindings & { BACKUPS: R2Bucket; STAGING_PREVIEW_ACCESS_SECRET?: string; STAGING_PREVIEW_WEBSITE_ENABLED?: string };
type Dispatch = (request: Request, env: Env, context?: ExecutionContext) => Response | Promise<Response>;

const forbiddenFlags = [
  "AUTH_EMAIL_LIVE_ENABLED", "RESEND_DELIVERY_ENABLED", "RESEND_LIVE_DELIVERY_APPROVED",
  "LINE_DELIVERY_ENABLED", "LINE_LIVE_DELIVERY_APPROVED", "RESERVATION_EMAIL_DELIVERY_ENABLED",
  "SYSTEM_NOTIFICATION_DELIVERY_ENABLED", "PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED",
  "PUBLIC_CONTENT_ENABLED", "MEDIA_PUBLISHING_ENABLED", "RESERVATIONS_ENABLED",
  "PUBLIC_FEEDBACK_ENABLED", "FEEDBACK_SURVEY_APPROVED", "PROTECTED_ACTUAL_FEEDBACK_ENABLED",
] as const satisfies readonly (keyof RuntimeEnvironment)[];

function configured(env: PreviewBindings): env is PreviewBindings & Parameters<typeof smokeWorker.fetch>[1] {
  const runtime: RuntimeEnvironment = env;
  return runtime.APP_ENV === "staging" && runtime.APP_LIFECYCLE === "maintenance"
    && runtime.DATA_PROVENANCE === "isolated" && runtime.RESOURCE_SCOPE === "staging"
    && runtime.DEV_AUTH_ENABLED === "false"
    && Boolean(env.DB && env.MEDIA && env.PRIVATE_MEDIA && env.BACKUPS && env.ASSETS?.fetch)
    && evaluateRuntimePolicy(runtime).issues.length === 0
    && forbiddenFlags.every((flag) => runtime[flag] === undefined || runtime[flag] === "false")
    && !runtime.RESEND_API_KEY && !runtime.LINE_CHANNEL_ACCESS_TOKEN
    && !("AUTH_EMAIL_SINK" in env) && !("AUTH_EMAIL_FETCHER" in env);
}

async function authorized(request: Request, secret: string): Promise<boolean> {
  // A fixed username and an out-of-band uniformly random 256-bit hex password.
  // Compare equal-size digests rather than short-circuiting on password bytes.
  const expected = btoa(`preview:${secret}`);
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(request.headers.get("Authorization") ?? "");
  if (!match || match[1].length !== expected.length) return false;
  const encoder = new TextEncoder();
  const [suppliedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(match[1])),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const supplied = new Uint8Array(suppliedHash);
  const wanted = new Uint8Array(expectedHash);
  let difference = 0;
  for (let i = 0; i < wanted.length; i++) difference |= supplied[i] ^ wanted[i];
  return difference === 0;
}

function privateResponse(response: Response, referrerPolicy: "no-referrer" | "strict-origin" = "no-referrer"): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store, max-age=0");
  headers.set("CDN-Cache-Control", "no-store");
  headers.set("Cloudflare-CDN-Cache-Control", "no-store");
  headers.set("Pragma", "no-cache");
  headers.set("Expires", "0");
  headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  headers.set("Referrer-Policy", referrerPolicy);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Strict-Transport-Security", "max-age=31536000");
  const vary = headers.get("Vary");
  if (vary !== "*" && !vary?.split(",").some((value) => value.trim().toLowerCase() === "authorization")) {
    headers.set("Vary", vary ? `${vary}, Authorization` : "Authorization");
  }
  headers.delete("ETag");
  headers.delete("Last-Modified");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

// The versioned, internal static asset store caches immutable app bytes independently.
// Its hop-local cache status is not the status of this authenticated HTTP response.
// Keep upstream telemetry out of the application response only at this binding boundary;
// the rollout still rejects cache hits reported by the outer Cloudflare edge.
function privateAssetBinding(binding: Fetcher): Fetcher {
  return {
    async fetch(input: RequestInfo | URL, init?: RequestInit) {
      const asset = await binding.fetch(input, init);
      const headers = new Headers(asset.headers);
      headers.delete("CF-Cache-Status");
      headers.delete("Age");
      return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
    },
  } as Fetcher;
}

function unavailable(): Response {
  return privateResponse(Response.json({ status: "unavailable" }, { status: 503 }));
}

// Keep the website profile read-only; only the separate existing protected
// identity/CMS configuration flags can coexist with it.
function websiteOperationsDisabled(env: RuntimeEnvironment): boolean {
  const flags = ["ANALYTICS_ENABLED", "PROTECTED_PRIVACY_ENABLED", "PROTECTED_EMPLOYEE_ROSTER_ENABLED",
    "PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED", "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED", "PROTECTED_STAFF_ORDERING_ENABLED",
    "PROTECTED_SERVICE_DAYS_ENABLED", "PROTECTED_ACTUAL_RESERVATIONS_ENABLED", "PROTECTED_ACTUAL_ARRIVALS_ENABLED",
    "PROTECTED_ZONE_LAYOUT_ENABLED", "PROTECTED_ACTUAL_REPORTING_ENABLED", "PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED",
    "PROTECTED_ACTUAL_KITCHEN_ENABLED", "PROTECTED_ACTUAL_FULFILLMENT_ENABLED", "PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED"] as const;
  return flags.every((flag) => env[flag] === undefined || env[flag] === "false");
}

async function markWebsiteDocument(request: Request, response: Response): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (request.method !== "GET" || response.status !== 200 || !response.headers.get("Content-Type")?.includes("text/html")
    || /^\/(?:admin|staff|api|media|assets)(?:\/|$)/.test(path)) return response;
  const original = await response.text();
  const headers = new Headers(response.headers);
  for (const name of ["Content-Length", "Content-Encoding", "Content-Range", "Accept-Ranges"]) headers.delete(name);
  return new Response(original.replace(/<\/head>/i, '<meta name="nonna-staging-website" content="read-only"></head>'), { status: response.status, headers });
}

export function createStagingPreviewWorker(dispatch: Dispatch = (request, env, context) => app.fetch(request, env, context),
  menuReader: typeof stagingMenuSourceResponse = stagingMenuSourceResponse, emailFetcher: typeof fetch = fetch) {
  return {
    async fetch(request: Request, env: PreviewBindings, context?: ExecutionContext): Promise<Response> {
      try {
        const url = new URL(request.url);
        const secret = env.STAGING_PREVIEW_ACCESS_SECRET;
        if (url.protocol !== "https:" || typeof secret !== "string" || !/^[a-f0-9]{64}$/.test(secret) || !configured(env)) return unavailable();
        const website = env.STAGING_PREVIEW_WEBSITE_ENABLED;
        if (website !== undefined && website !== "false" && website !== "true") return unavailable();
        if (website === "true" && (!namedStagingPreviewUrl(url) || !websiteOperationsDisabled(env))) return unavailable();
        const applicationEnv = { ...env };
        delete applicationEnv.STAGING_PREVIEW_ACCESS_SECRET;
        delete applicationEnv.STAGING_PREVIEW_WEBSITE_ENABLED;
        // Enrollment approval is wrapper-only, never a general application binding.
        const approval = (env as PreviewBindings & StagingOwnerEnrollmentBindings).STAGING_OWNER_ENROLLMENT_APPROVAL;
        delete (applicationEnv as PreviewBindings & StagingOwnerEnrollmentBindings).STAGING_OWNER_ENROLLMENT_APPROVAL;
        const mfaKey = (env as PreviewBindings & StagingOwnerMfaBindings).STAGING_OWNER_MFA_KEY;
        delete (applicationEnv as PreviewBindings & StagingOwnerMfaBindings).STAGING_OWNER_MFA_KEY;
        const emailBindings: StagingOwnerEmailBindings = {};
        for (const name of stagingEmailBindingNames) {
          emailBindings[name] = env[name];
          delete applicationEnv[name];
        }
        const headers = new Headers(request.headers);
        headers.delete("Authorization");
        headers.delete("Proxy-Authorization");
        if (request.method === "GET" || request.method === "HEAD") {
          headers.delete("If-None-Match");
          headers.delete("If-Modified-Since");
        }
        // The only anonymous response is the existing reserved, non-sensitive health probe.
        // No application route, even /api/health or a static file, is exempted.
        if (request.method === "GET" && url.pathname === "/healthz") {
          return privateResponse(await smokeWorker.fetch(new Request(request, { headers }), applicationEnv));
        }
        if (!await authorized(request, secret)) {
          return privateResponse(new Response(null, {
            status: 401,
            headers: { "WWW-Authenticate": 'Basic realm="NONNA staging Preview", charset="UTF-8"' },
          }));
        }
        // This private source is never registered on the ordinary application Worker.
        if (url.pathname === "/api/v1/staging-preview/menu-source") {
          if (website !== "true" || request.method !== "GET" || url.search) {
            return privateResponse(Response.json({ status: "not_found" }, { status: 404 }));
          }
          return privateResponse(await menuReader(env.PRIVATE_MEDIA!));
        }
        // Curated customer content is read only from the existing isolated private
        // bucket. This branch follows the same host, opt-in and Basic gate as the menu.
        if (url.pathname.startsWith("/api/v1/staging-preview/curated/")) {
          if (website !== "true" || request.method !== "GET" || url.search || !env.DB || !env.PRIVATE_MEDIA) {
            return privateResponse(Response.json({ status: "not_found" }, { status: 404 }));
          }
          return privateResponse(await stagingCuratedContentResponse(url, env.DB, env.PRIVATE_MEDIA));
        }
        // The long-lived MFA key is separate from the wall secret and never forwarded.
        // Missing key does not open a password-only path; existing owner sessions are denied.
        const wallHash = await digest(secret);
        const mfa = await grantStagingOwnerMfa(applicationEnv, request, mfaKey, wallHash);
        const emailScope = mfa && await grantStagingOwnerEmail(applicationEnv, request, emailBindings, emailFetcher);
        // Never accept the older bootstrap invite while email enrollment is explicitly selected.
        if (emailBindings.STAGING_OWNER_EMAIL_ENABLED === "true" && stagingOwnerBootstrapPath(url.pathname)) {
          return privateResponse(new Response(null, { status: 404 }));
        }
        // The named staging bootstrap may only use an independently delivered proof.
        // This is not a general override of the production or test email paths.
        if (stagingOwnerBootstrapPath(url.pathname)
          && (!mfa || !grantStagingOwnerEnrollment(applicationEnv, request, approval, wallHash))) {
          return privateResponse(new Response(null, { status: 404 }));
        }
        applicationEnv.ASSETS = privateAssetBinding(env.ASSETS);
        // Keep ordinary application cookies, Origin, CSRF headers and bodies intact.
        // Neither the outer credential nor its binding enters the real application.
        if (website === "true") grantStagingWebsiteRead(applicationEnv, url);
        const response = await dispatch(new Request(request, { headers }), applicationEnv, context);
        // WebKit can apply the top-level document policy to a protected POST.
        // Allow only an origin, never an admin path or query, and only on the
        // authenticated named staging admin document with email verification active.
        const adminEmailDocument = emailScope && request.method === "GET" && /^\/admin\/?$/.test(url.pathname)
          && response.status === 200 && response.headers.get("Content-Type")?.startsWith("text/html");
        return privateResponse(website === "true" ? await markWebsiteDocument(request, response) : response,
          adminEmailDocument ? "strict-origin" : "no-referrer");
      } catch {
        // Never log request headers, credentials, bindings, or exception details.
        return unavailable();
      }
    },
  };
}

export default createStagingPreviewWorker();
