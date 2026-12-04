import { Hono } from "hono";
import metadata from "../../package.json";
import { AdminRuntimeReadinessSchema, AdminSystemHealthSchema } from "../../packages/contracts/src";
import { evaluateRuntimePolicy } from "../runtime/environment-policy";
import { runtimeModules } from "../runtime/module-registry";
import { apiFailure, getActor, getProtectedActor, hasCapability, type RequestEnvironment } from "./auth";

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

  const policy = evaluateRuntimePolicy(context.env);
  return context.json(AdminRuntimeReadinessSchema.parse({
    environment: policy.environment,
    executionMode: "worker",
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
    modules: runtimeModules(context.env),
    issues: policy.issues,
  }));
});

systemHealthApi.get("/admin/system-health", async (context) => {
  context.header("Cache-Control", "no-store");
  let actor;
  try { actor = await getActor(context); }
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
