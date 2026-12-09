import { Hono, type Context } from "hono";
import { stagingWebsiteReadAuthorized, stagingWebsiteProjection, stagingWebsiteMediaScope } from "./runtime/staging-website-preview";
import { ApiErrorSchema, HealthResponseSchema, PublicReadinessSchema } from "../packages/contracts/src";
import { mediaKeys } from "./media/manifest";
import { R2MediaProvider } from "./media/provider";
import { publicApi } from "./modules/public-api";
import { publicFallbackRoute, renderPublicFallback } from "./modules/public-fallback";
import { adminApi } from "./modules/admin-api";
import { menuAdminApi } from "./modules/menu-admin";
import { authApi, isLocalDevelopment } from "./modules/auth";
import { employeeAuthApi } from "./modules/employee-auth";
import { credentialAuthApi } from "./modules/credential-auth";
import { reservationApi } from "./modules/reservations";
import { feedbackNotificationApi } from "./modules/feedback-notifications";
import { businessSettingsApi } from "./modules/business-settings";
import { usersAdminApi } from "./modules/users-admin";
import { employeesAdminApi } from "./modules/employees-admin";
import { zoneLayoutApi } from "./modules/zone-layout";
import { marketingCampaignsApi } from "./modules/marketing-campaigns";
import { marketingCalendarApi } from "./modules/marketing-calendar";
import { marketingVouchersApi } from "./modules/marketing-vouchers";
import { campaignLinksApi, campaignLinkRedirectApi } from "./modules/campaign-links";
import { analyticsApi } from "./modules/analytics";
import { analyticsReportsApi } from "./modules/analytics-reports";
import { adminReportsApi } from "./modules/admin-reports";
import { dailyMetricsApi } from "./modules/daily-metrics";
import { systemHealthApi } from "./modules/system-health";
import { privacyApi } from "./modules/privacy";
import { guestOrdersApi } from "./modules/orders";
import { kitchenApi } from "./modules/kitchen-api";
import { fulfillmentApi } from "./modules/fulfillment-api";
import { billingApi } from "./modules/billing";
import { paymentEvidenceApi } from "./modules/payment-evidence";
import { serviceDaysApi } from "./modules/service-days";
import { serviceRequestsApi } from "./modules/service-requests";
import { privateEventsApi } from "./modules/private-events";
import { rmsNotificationApi } from "./modules/rms-notifications";
import { handleSystemNotificationsScheduled, systemNotificationApi } from "./modules/system-notifications";
import { contactApi } from "./modules/contact";
import { handleWeeklySettlementScheduled } from "./modules/weekly-settlement-snapshots";
import { evaluateRuntimePolicy, isolatedTestOperationAuthorized, productionOperationAuthorized, protectedAuthRuntimeEnabled, publicContentServingAuthorized, readyForRequests, type RuntimeEnvironment } from "./runtime/environment-policy";
import { emergencyControlRequired, emergencyIntakeModule, readOperationalEmergency } from "./runtime/operational-emergency";

type WorkerVariables = { requestId: string };
const app = new Hono<{ Bindings: Env; Variables: WorkerVariables }>();
const requestIdPattern = /^[A-Za-z0-9_-]{8,64}$/;

function publicContentAvailable(env: RuntimeEnvironment) {
  return publicContentServingAuthorized(env);
}

app.use("*", async (context, next) => {
  const supplied = context.req.header("x-request-id")?.trim();
  context.set("requestId", supplied && requestIdPattern.test(supplied) ? supplied : crypto.randomUUID());
  context.header("X-Content-Type-Options", "nosniff");
  context.header("Referrer-Policy", "strict-origin-when-cross-origin");
  context.header("X-Frame-Options", "DENY");
  context.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  context.header("Content-Security-Policy", "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data:; font-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'");
  if (new URL(context.req.url).protocol === "https:") context.header("Strict-Transport-Security", "max-age=31536000");
  await next();
  context.header("X-Request-ID", context.get("requestId"));
});

app.get("/healthz", (context) => {
  context.header("Cache-Control", "no-store");
  return context.json(HealthResponseSchema.parse({ status: "ok" }));
});

// Compatibility route for the INIT-001 health contract.
app.get("/api/health", (context) => {
  context.header("Cache-Control", "no-store");
  return context.json({ status: "ok", service: "nonna-cafe" });
});

app.get("/readyz", async (context) => {
  context.header("Cache-Control", "no-store");
  const databaseCheckSucceeded = await context.env.DB?.prepare("SELECT 1 AS ready")
    .first<{ ready: number }>().then((row) => Boolean(row?.ready)).catch(() => false) ?? false;
  const ready = readyForRequests(context.env, databaseCheckSucceeded);
  return context.json(PublicReadinessSchema.parse({ status: ready ? "ready" : "not_ready" }), ready ? 200 : 503);
});

app.use("/api/v1/public", async (context, next) => {
  if (!publicContentAvailable(context.env) && !(stagingWebsiteReadAuthorized(context.env)
    && stagingWebsiteProjection(context.req.path, context.req.method))) {
    return errorResponse(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  await next();
});

app.use("/api/v1/public/*", async (context, next) => {
  if (!publicContentAvailable(context.env) && !(stagingWebsiteReadAuthorized(context.env)
    && stagingWebsiteProjection(context.req.path, context.req.method))) {
    return errorResponse(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  await next();
});

app.use("/api/v1/contact", async (context, next) => {
  if (!publicContentAvailable(context.env)) {
    return errorResponse(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  await next();
});

app.use("/r/*", async (context, next) => {
  if (!publicContentAvailable(context.env)) {
    return errorResponse(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  await next();
});

app.get("/media/assets/:id", async (context) => {
  const preview = stagingWebsiteReadAuthorized(context.env);
  if ((!preview && (!publicContentAvailable(context.env) || context.env.MEDIA_PUBLISHING_ENABLED !== "true")) || !context.env.MEDIA || !context.env.DB) {
    return errorResponse(context, "NOT_FOUND", "The requested media was not found.", 404);
  }
  const approved = await context.env.DB.prepare(`SELECT derivative.object_key AS objectKey FROM media_derivatives derivative
    JOIN media_asset_records asset ON asset.asset_id = derivative.media_id
    WHERE asset.asset_id = COALESCE((SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = ?), ?)
      AND asset.archived_at IS NULL AND asset.rights_state = 'approved'
      AND ((? = 1 AND asset.local_development_approved = 1) OR asset.owner_publication_status = 'approved')
    ${preview ? stagingWebsiteMediaScope() : ''}
    ORDER BY CASE derivative.variant WHEN 'desktop' THEN 0 WHEN 'thumbnail' THEN 1 ELSE 2 END, derivative.width DESC LIMIT 1`)
    .bind(context.req.param("id"), context.req.param("id"), Number(context.env.APP_ENV === "development")).first<{ objectKey: string }>();
  if (!approved) return errorResponse(context, "NOT_FOUND", "The requested media was not found.", 404);
  const response = await new R2MediaProvider(context.env.MEDIA, new Set([approved.objectKey])).get(approved.objectKey);
  return response ?? errorResponse(context, "NOT_FOUND", "The requested media was not found.", 404);
});

app.use("/api/v1/*", async (context, next) => {
  const suspendedModule = emergencyIntakeModule(context.req.method, context.req.path);
  if (!suspendedModule) return next();
  // Guest ordering already applies the QR suspension inside its handlers. Keep its existing
  // route-specific unavailable responses; this shared gate fills in the other synthetic paths.
  const localSyntheticSuspension = isLocalDevelopment(context) && suspendedModule !== "guest_ordering";
  const operationMode = productionOperationAuthorized(context.env)
    || isolatedTestOperationAuthorized(context.env)
    || localSyntheticSuspension
    || (context.env.APP_ENV === "staging" && protectedAuthRuntimeEnabled(context.env));
  if (operationMode && (localSyntheticSuspension || emergencyControlRequired(context.env, suspendedModule))) {
    if (!context.env.DB) return errorResponse(context, "SERVICE_UNAVAILABLE", "The service is temporarily unavailable.", 503);
    try {
      const safety = await readOperationalEmergency(context.env.DB, localSyntheticSuspension);
      if (!safety?.configured) return errorResponse(context, "SERVICE_UNAVAILABLE", "The service is temporarily unavailable.", 503);
      if (safety.suspendedModules.includes(suspendedModule)) {
        return errorResponse(context, "SERVICE_UNAVAILABLE", "This service is temporarily unavailable.", 503);
      }
    } catch {
      return errorResponse(context, "SERVICE_UNAVAILABLE", "The service is temporarily unavailable.", 503);
    }
  }
  await next();
});

app.route("/api/v1/public", publicApi);
app.route("/api/v1/auth", authApi);
app.route("/api/v1/auth", employeeAuthApi);
app.route("/api/v1/auth", credentialAuthApi);
app.route("/api/v1/admin", adminApi);
app.route("/api/v1/admin", menuAdminApi);
app.route("/api/v1/admin", marketingCampaignsApi);
app.route("/api/v1/admin", marketingCalendarApi);
app.route("/api/v1/admin", campaignLinksApi);
app.route("/api/v1", marketingVouchersApi);
app.route("/api/v1", analyticsApi);
app.route("/api/v1", analyticsReportsApi);
app.route("/api/v1", adminReportsApi);
app.route("/api/v1", dailyMetricsApi);
app.route("/r", campaignLinkRedirectApi);
app.route("/api/v1", reservationApi);
app.route("/api/v1", feedbackNotificationApi);
app.route("/api/v1", businessSettingsApi);
app.route("/api/v1", usersAdminApi);
app.route("/api/v1", employeesAdminApi);
app.route("/api/v1", zoneLayoutApi);
app.route("/api/v1", systemHealthApi);
app.route("/api/v1", privacyApi);
app.route("/api/v1", guestOrdersApi);
app.route("/api/v1", kitchenApi);
app.route("/api/v1", fulfillmentApi);
app.route("/api/v1", paymentEvidenceApi);
app.route("/api/v1", billingApi);
app.route("/api/v1", serviceDaysApi);
app.route("/api/v1", serviceRequestsApi);
app.route("/api/v1", privateEventsApi);
app.route("/api/v1", rmsNotificationApi);
app.route("/api/v1", systemNotificationApi);
app.route("/api/v1", contactApi);

app.get("/media/*", async (context) => {
  const preview = stagingWebsiteReadAuthorized(context.env);
  if ((!preview && (!publicContentAvailable(context.env) || context.env.MEDIA_PUBLISHING_ENABLED !== "true")) || !context.env.MEDIA || !context.env.DB) {
    return errorResponse(context, "NOT_FOUND", "The requested media was not found.", 404);
  }

  const key = context.req.path.slice("/media/".length);
  const isUploadedDerivative = /^private\/derivatives\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/.test(key);
  if (!mediaKeys.has(key) && !isUploadedDerivative) return errorResponse(context, "NOT_FOUND", "The requested media was not found.", 404);
  const approved = await context.env.DB.prepare(`
    SELECT derivative.object_key AS objectKey FROM media_derivatives derivative
    JOIN media_asset_records asset ON asset.asset_id = derivative.media_id
    WHERE derivative.object_key = ? AND asset.archived_at IS NULL AND asset.rights_state = 'approved'
      AND ((? = 1 AND asset.local_development_approved = 1) OR asset.owner_publication_status = 'approved')
      ${preview ? stagingWebsiteMediaScope() : ''}
    LIMIT 1
  `).bind(key, Number(context.env.APP_ENV === "development")).first<{ objectKey: string }>();
  if (!approved) return errorResponse(context, "NOT_FOUND", "The requested media was not found.", 404);
  const response = await new R2MediaProvider(context.env.MEDIA, new Set([approved.objectKey])).get(key);
  if (!response) return errorResponse(context, "NOT_FOUND", "The requested media was not found.", 404);
  return response;
});

app.notFound(async (context) => {
  const path = context.req.path;
  if (path.startsWith("/api/") || path.startsWith("/media/") || path.startsWith("/r/")) {
    return errorResponse(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  const policy = evaluateRuntimePolicy(context.env);
  const adminShell = path === "/admin" || path.startsWith("/admin/") || path === "/staff" || path.startsWith("/staff/");
  const htmlDocument = path === "/" || /^\/index\.html?$/i.test(path) || /\.html?$/i.test(path);
  const staticAsset = !htmlDocument && (path.startsWith("/assets/") || /\.[a-z0-9]{2,8}$/i.test(path));
  if (adminShell && context.env.ASSETS?.fetch) {
    const shell = await context.env.ASSETS.fetch(context.req.raw);
    if (shell.status !== 404) return shell;

    // Some local asset adapters do not apply SPA fallback for deep links. Keep the
    // browser URL intact while explicitly loading the built application entry.
    const entry = await context.env.ASSETS.fetch(new Request(new URL("/index.html", context.req.url), {
      method: "GET",
      headers: context.req.raw.headers,
    }));
    return entry.status === 404 ? shell : entry;
  }
  if (policy.environment === "production" && policy.lifecycle === "maintenance" && !staticAsset) {
    context.header("Cache-Control", "no-store");
    return context.html(maintenancePage, 503);
  }
  const websitePreview = stagingWebsiteReadAuthorized(context.env) && context.req.method === "GET";
  if (!publicContentAvailable(context.env) && !websitePreview && !staticAsset) {
    context.header("Cache-Control", "no-store");
    return context.html(unconfiguredPage, 200);
  }
  if (staticAsset && context.env.ASSETS?.fetch) return context.env.ASSETS.fetch(context.req.raw);
  const fallback = context.req.method === "GET" ? publicFallbackRoute(path) : null;
  const renderFallback = (route: NonNullable<typeof fallback>) => renderPublicFallback(route, new URL(context.req.url),
    async (projection) => app.fetch(new Request(new URL(`/api/v1/public${projection}`, context.req.url), {
      headers: { Accept: "application/json" },
    }), context.env), {
      synthetic: context.env.APP_ENV === "development",
      mediaEnabled: (websitePreview || context.env.MEDIA_PUBLISHING_ENABLED === "true") && Boolean(context.env.MEDIA),
      websitePreview,
    });
  if (fallback?.standalone) {
    context.header("Cache-Control", "no-store");
    context.header("X-Robots-Tag", "noindex, nofollow");
    return context.html((await renderFallback(fallback)).document);
  }
  if (!context.env.ASSETS?.fetch) return errorResponse(context, "SERVICE_UNAVAILABLE", "The application is temporarily unavailable.", 503);
  const shell = await context.env.ASSETS.fetch(context.req.raw);
  if (!fallback || shell.status !== 200 || !shell.headers.get("Content-Type")?.includes("text/html")) return shell;
  // Preserve the SPA entry and its scripts. Only replace the marked noscript
  // body; use a string callback so published text cannot expand replacement tokens.
  try {
    const original = await shell.clone().text();
    const marker = /(<noscript\s+id=["']nonna-public-fallback["']\s*>)[\s\S]*?(<\/noscript>)/i;
    if (!marker.test(original)) return shell;
    const { main } = await renderFallback(fallback);
    const headers = new Headers(shell.headers);
    for (const name of ["Content-Length", "Content-Encoding", "ETag", "Last-Modified", "Content-Range", "Accept-Ranges"]) headers.delete(name);
    headers.set("Cache-Control", "no-store");
    return new Response(original.replace(marker, (_match, start: string, end: string) => `${start}${main}${end}`), { status: shell.status, headers });
  } catch {
    // A fallback rendering failure must not prevent the existing SPA loading.
    return shell;
  }
});

app.onError((_error, context) => {
  console.error(JSON.stringify({ level: "error", code: "INTERNAL_ERROR", requestId: context.get("requestId") }));
  return errorResponse(context, "INTERNAL_ERROR", "An unexpected error occurred.", 500);
});

function errorResponse(
  context: Context<{ Bindings: Env; Variables: WorkerVariables }>,
  code: string,
  message: string,
  status: 404 | 500 | 503,
) {
  const payload = ApiErrorSchema.parse({ code, message, requestId: context.get("requestId") });
  return context.json(payload, status, { "Cache-Control": "no-store" });
}

const unconfiguredPage = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NONNA Café</title></head><body><main><h1>NONNA</h1><p>เว็บไซต์กำลังจัดเตรียม</p><p lang="en">The website is being prepared.</p></main></body></html>`;
const maintenancePage = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NONNA Café</title></head><body><main><h1>NONNA</h1><p>ขณะนี้เว็บไซต์กำลังปิดปรับปรุง โปรดกลับมาอีกครั้ง</p><p lang="en">The website is temporarily unavailable for maintenance. Please check back later.</p></main></body></html>`;

async function handleScheduled(event: Pick<ScheduledEvent, "scheduledTime" | "cron">, environment: Env) {
  await Promise.all([
    handleWeeklySettlementScheduled(event, environment),
    handleSystemNotificationsScheduled(event, environment),
  ]);
}

export default Object.assign(app, { scheduled: handleScheduled });
