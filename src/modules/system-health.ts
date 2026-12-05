import { Hono } from "hono";
import metadata from "../../package.json";
import { AdminConfigurationReadinessSchema, AdminRuntimeReadinessSchema, AdminSystemHealthSchema } from "../../packages/contracts/src";
import { evaluateRuntimePolicy } from "../runtime/environment-policy";
import { runtimeModules } from "../runtime/module-registry";
import { readOperationalEmergency } from "../runtime/operational-emergency";
import { apiFailure, digest, getActor, getProtectedActor, hasCapability, type RequestEnvironment } from "./auth";
import { protectedConfigurationReadiness } from "./business-settings";

export const systemHealthApi = new Hono<RequestEnvironment>();

systemHealthApi.get("/admin/runtime-readiness", async (context) => {
  context.header("Cache-Control", "no-store, private");
  let actor;
  if (context.env.APP_ENV === "development") {
    try { actor = await getActor(context); }
    catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Runtime readiness is temporarily unavailable.", 503); }
  } else {
    const protectedActor = await getProtectedActor(context,
      String(context.env.PROTECTED_CMS_ENABLED) === "true", "system:health:read", false, "configuration");
    if (protectedActor instanceof Response) return protectedActor;
    actor = protectedActor;
  }
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to inspect runtime readiness.", 401);
  if (actor.user.role !== "owner" || !hasCapability(actor, "system:health:read")) {
    return apiFailure(context, "FORBIDDEN", "Only the owner can inspect runtime readiness.", 403);
  }

  const executionMode = String(context.env.APP_ENV) === "test" ? "isolated_test" : "worker";
  const policy = evaluateRuntimePolicy(context.env, { executionMode });
  if (policy.environment === "production") {
    const flags = Object.fromEntries([
      "PROTECTED_AUTH_ENABLED", "PROTECTED_CMS_ENABLED", "PROTECTED_PRIVACY_ENABLED",
      "PROTECTED_EMPLOYEE_ROSTER_ENABLED", "PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED", "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED",
      "PROTECTED_STAFF_ORDERING_ENABLED", "PROTECTED_SERVICE_DAYS_ENABLED",
      "PROTECTED_ACTUAL_RESERVATIONS_ENABLED", "PROTECTED_ACTUAL_ARRIVALS_ENABLED",
      "PROTECTED_ZONE_LAYOUT_ENABLED", "PROTECTED_ACTUAL_REPORTING_ENABLED",
      "PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED", "PROTECTED_ACTUAL_KITCHEN_ENABLED", "PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED",
      "PRODUCTION_AUTH_ENABLED", "PRODUCTION_OWNER_ACCESS_APPROVED", "PRODUCTION_OPERATION_ENABLED",
      "PRODUCTION_PUBLIC_CONTENT_ENABLED", "PRODUCTION_PUBLIC_CONTENT_APPROVED",
      "PRODUCTION_SECURITY_REVIEW_APPROVED", "PRODUCTION_RELEASE_APPROVED",
      "RESEND_DELIVERY_ENABLED", "RESEND_LIVE_DELIVERY_APPROVED", "AUTH_EMAIL_LIVE_ENABLED",
      "RESERVATION_EMAIL_DELIVERY_ENABLED", "SYSTEM_NOTIFICATION_DELIVERY_ENABLED",
      "LINE_DELIVERY_ENABLED", "LINE_LIVE_DELIVERY_APPROVED", "PRIVACY_POLICY_APPROVED",
    ].map((name) => [name, (context.env as unknown as Record<string, unknown>)[name] === "true"]));
    const reviewedState = { lifecycle: policy.lifecycle, flags, bindings: policy.bindings,
      secrets: policy.secrets, providers: policy.providers };
    const fingerprint = await digest(JSON.stringify(reviewedState));
    const now = new Date().toISOString();
    try {
      await context.env.DB!.prepare(`INSERT OR IGNORE INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, ?, 'runtime.activation.policy.reviewed', 'runtime_policy', ?, ?, ?, ?)`)
        .bind(`runtime-policy-${fingerprint}`, actor.user.id, fingerprint, context.get("requestId"), now,
          JSON.stringify(reviewedState)).run();
    } catch {
      return apiFailure(context, "SERVICE_UNAVAILABLE", "Runtime readiness is temporarily unavailable.", 503);
    }
  }
  let emergencyControl = { configured: false, suspendedModules: [] as string[] };
  try {
    if (context.env.DB) {
      const state = await readOperationalEmergency(context.env.DB, context.env.APP_ENV === "development");
      if (state) emergencyControl = { configured: state.configured, suspendedModules: state.suspendedModules };
    }
  } catch { emergencyControl = { configured: false, suspendedModules: [] }; }
  let configuration: ReturnType<typeof AdminConfigurationReadinessSchema.parse> | undefined;
  if (policy.environment === "production" || policy.environment === "staging" || policy.environment === "test") {
    const response = await protectedConfigurationReadiness(context);
    if (!response.ok) return apiFailure(context, "SERVICE_UNAVAILABLE", "Runtime readiness is temporarily unavailable.", 503);
    try { configuration = AdminConfigurationReadinessSchema.parse(await response.json()); }
    catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Runtime readiness is temporarily unavailable.", 503); }
  }
  return context.json(AdminRuntimeReadinessSchema.parse({
    environment: policy.environment,
    executionMode,
    lifecycle: policy.lifecycle,
    provenance: policy.provenance,
    resourceScope: policy.resourceScope,
    state: policy.state,
    activation: {
      protectedAuth: policy.protectedAuthAuthorized,
      ownerAccess: policy.ownerAccessAuthorized,
      productionOperation: policy.productionOperationAuthorized,
      publicContent: policy.publicContentAuthorized,
    },
    bindings: Object.fromEntries(Object.entries(policy.bindings).map(([key, configured]) => [key, configured ? "bound" : "missing"])),
    providers: policy.providers,
    secrets: policy.secrets,
    ...(configuration ? { configuration: configuration.configuration } : {}),
    modules: runtimeModules(context.env, executionMode, emergencyControl.configured, emergencyControl.suspendedModules,
      configuration?.configuration.categories),
    issues: policy.issues,
  }));
});

systemHealthApi.get("/admin/system-health", async (context) => {
  context.header("Cache-Control", "no-store");
  let actor;
  try {
    if (context.env.APP_ENV === "development") actor = await getActor(context);
    else {
      const protectedActor = await getProtectedActor(context,
        String(context.env.PROTECTED_CMS_ENABLED) === "true", "system:health:read", false, "configuration");
      if (protectedActor instanceof Response) return protectedActor;
      actor = protectedActor;
    }
  }
  catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "System health is temporarily unavailable.", 503); }
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to inspect system health.", 401);
  if (!hasCapability(actor, "system:health:read")) return apiFailure(context, "FORBIDDEN", "This account cannot inspect system health.", 403);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "System health is temporarily unavailable.", 503);

  try {
    const [migration, notificationRows] = await Promise.all([
      context.env.DB.prepare("SELECT COUNT(*) AS appliedMigrations, MAX(name) AS latestMigration FROM d1_migrations").first<{ appliedMigrations: number; latestMigration: string | null }>(),
      context.env.DB.prepare("SELECT state, COUNT(*) AS count FROM notification_outbox WHERE state IN ('pending', 'retry', 'failed') GROUP BY state").all<{ state: "pending" | "retry" | "failed"; count: number }>(),
    ]);
    if (!migration || !notificationRows) throw new Error("Health query returned no result");
    const notifications = { pending: 0, retry: 0, failed: 0 };
    for (const row of notificationRows.results) notifications[row.state] = Number(row.count);
    const response = AdminSystemHealthSchema.parse({
      applicationVersion: metadata.version,
      environment: context.env.APP_ENV,
      checkedAt: new Date().toISOString(),
      database: { appliedMigrations: Number(migration.appliedMigrations), latestMigration: migration.latestMigration },
      mediaBinding: context.env.MEDIA ? "bound" : "not_configured",
      features: {
        developmentAuth: context.env.DEV_AUTH_ENABLED === "true",
        reservations: context.env.RESERVATIONS_ENABLED === "true",
        analytics: context.env.ANALYTICS_ENABLED === "true",
        mediaPublishing: context.env.MEDIA_PUBLISHING_ENABLED === "true",
      },
      notifications,
      externalMonitoring: "not_configured",
      providerBackups: "not_configured",
    });
    return context.json(response);
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "System health is temporarily unavailable.", 503);
  }
});
