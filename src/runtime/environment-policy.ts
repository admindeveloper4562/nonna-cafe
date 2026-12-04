import { z } from "zod";

const booleanFlag = z.enum(["true", "false"]).optional().transform((value) => value === "true");

export const RuntimeConfigurationSchema = z.object({
  APP_ENV: z.enum(["development", "test", "staging", "production"]),
  APP_LIFECYCLE: z.enum(["unconfigured", "maintenance", "operational"]).optional(),
  DATA_PROVENANCE: z.enum(["synthetic", "isolated", "actual"]).optional(),
  RESOURCE_SCOPE: z.enum(["local", "disposable", "staging", "production"]).optional(),
  TEST_RESOURCE_SCOPE: z.enum(["disposable"]).optional(),
  TEST_OPERATION_ENABLED: booleanFlag,
  TEST_PUBLIC_CONTENT_ENABLED: booleanFlag,
  DEV_AUTH_ENABLED: booleanFlag,
  PROTECTED_AUTH_ENABLED: booleanFlag,
  PROTECTED_CMS_ENABLED: booleanFlag,
  PROTECTED_PRIVACY_ENABLED: booleanFlag,
  PROTECTED_EMPLOYEE_ROSTER_ENABLED: booleanFlag,
  PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED: booleanFlag,
  PROTECTED_STAFF_ORDERING_ENABLED: booleanFlag,
  PROTECTED_SERVICE_DAYS_ENABLED: booleanFlag,
  PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED: booleanFlag,
  PROTECTED_ACTUAL_KITCHEN_ENABLED: booleanFlag,
  ANALYTICS_ENABLED: booleanFlag,
  RESERVATIONS_ENABLED: booleanFlag,
  MEDIA_PUBLISHING_ENABLED: booleanFlag,
  RESERVATION_EMAIL_DELIVERY_ENABLED: booleanFlag,
  AUTH_EMAIL_LIVE_ENABLED: booleanFlag,
  PRODUCTION_AUTH_ENABLED: booleanFlag,
  PRODUCTION_OWNER_ACCESS_APPROVED: booleanFlag,
  PRODUCTION_OPERATION_ENABLED: booleanFlag,
  PRODUCTION_PUBLIC_CONTENT_ENABLED: booleanFlag,
  PRODUCTION_SECURITY_REVIEW_APPROVED: booleanFlag,
  PRODUCTION_RELEASE_APPROVED: booleanFlag,
  PUBLIC_CONTENT_ENABLED: booleanFlag,
  RESEND_API_KEY: z.string().optional(),
  RESEND_REPLY_TO: z.string().trim().email().max(254).optional(),
  RESEND_DELIVERY_ENABLED: booleanFlag,
  RESEND_LIVE_DELIVERY_APPROVED: booleanFlag,
  LINE_CHANNEL_ACCESS_TOKEN: z.string().optional(),
  LINE_RECIPIENT_ID: z.string().min(1).optional(),
  PUBLIC_ORIGIN: z.string().url().or(z.literal("")).optional(),
  LINE_DELIVERY_ENABLED: booleanFlag,
  LINE_LIVE_DELIVERY_APPROVED: booleanFlag,
  PROTECTED_OWNER_EMAIL: z.string().trim().email().max(254).optional(),
  RESERVATION_TOKEN_SECRET: z.string().min(32).optional(),
}).strict();

export type ApplicationEnvironment = "development" | "test" | "staging" | "production";
export type DataProvenance = "synthetic" | "isolated" | "actual" | "unknown";
export type ApplicationLifecycle = "unconfigured" | "maintenance" | "operational";
export type ReadinessState = "ready" | "unconfigured" | "maintenance" | "blocked";

export interface RuntimeEnvironment {
  APP_ENV?: string;
  APP_LIFECYCLE?: string;
  DATA_PROVENANCE?: string;
  RESOURCE_SCOPE?: string;
  TEST_RESOURCE_SCOPE?: string;
  TEST_OPERATION_ENABLED?: string;
  TEST_PUBLIC_CONTENT_ENABLED?: string;
  DEV_AUTH_ENABLED?: string;
  PROTECTED_AUTH_ENABLED?: string;
  PROTECTED_CMS_ENABLED?: string;
  PROTECTED_PRIVACY_ENABLED?: string;
  PROTECTED_EMPLOYEE_ROSTER_ENABLED?: string;
  PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED?: string;
  PROTECTED_STAFF_ORDERING_ENABLED?: string;
  PROTECTED_SERVICE_DAYS_ENABLED?: string;
  PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED?: string;
  PROTECTED_ACTUAL_KITCHEN_ENABLED?: string;
  ANALYTICS_ENABLED?: string;
  RESERVATIONS_ENABLED?: string;
  MEDIA_PUBLISHING_ENABLED?: string;
  RESERVATION_EMAIL_DELIVERY_ENABLED?: string;
  AUTH_EMAIL_LIVE_ENABLED?: string;
  PRODUCTION_AUTH_ENABLED?: string;
  PRODUCTION_OWNER_ACCESS_APPROVED?: string;
  PRODUCTION_OPERATION_ENABLED?: string;
  PRODUCTION_PUBLIC_CONTENT_ENABLED?: string;
  PRODUCTION_SECURITY_REVIEW_APPROVED?: string;
  PRODUCTION_RELEASE_APPROVED?: string;
  PUBLIC_CONTENT_ENABLED?: string;
  RESEND_API_KEY?: string;
  RESEND_REPLY_TO?: string;
  RESEND_DELIVERY_ENABLED?: string;
  RESEND_LIVE_DELIVERY_APPROVED?: string;
  LINE_CHANNEL_ACCESS_TOKEN?: string;
  LINE_RECIPIENT_ID?: string;
  PUBLIC_ORIGIN?: string;
  LINE_DELIVERY_ENABLED?: string;
  LINE_LIVE_DELIVERY_APPROVED?: string;
  PROTECTED_OWNER_EMAIL?: string;
  RESERVATION_TOKEN_SECRET?: string;
  DB?: unknown;
  MEDIA?: unknown;
  PRIVATE_MEDIA?: unknown;
  BACKUPS?: unknown;
}

export interface RuntimePolicy {
  environment: ApplicationEnvironment | "invalid";
  lifecycle: ApplicationLifecycle;
  provenance: DataProvenance;
  resourceScope: string;
  state: ReadinessState;
  protectedAuthAuthorized: boolean;
  ownerAccessAuthorized: boolean;
  productionOperationAuthorized: boolean;
  publicContentAuthorized: boolean;
  bindings: { database: boolean; publicMedia: boolean; privateMedia: boolean; backups: boolean };
  secrets: {
    ownerBootstrapEmailConfigured: boolean;
    reservationTokenSecretConfigured: boolean;
    resendApiKeyConfigured: boolean;
    resendReplyToConfigured: boolean;
    lineChannelTokenConfigured: boolean;
    lineRecipientConfigured: boolean;
  };
  providers: {
    resend: { credentialConfigured: boolean; deliveryRequested: boolean; liveDeliveryAuthorized: boolean };
    line: { credentialConfigured: boolean; deliveryRequested: boolean; liveDeliveryAuthorized: boolean };
  };
  issues: string[];
}

function parseConfiguration(env: RuntimeEnvironment) {
  const values = Object.fromEntries(Object.keys(RuntimeConfigurationSchema.shape)
    .map((key) => [key, (env as Record<string, unknown>)[key]]));
  const parsed = RuntimeConfigurationSchema.safeParse(values);
  if (parsed.success) return { config: parsed.data, issues: [] as string[] };
  const issues = [...new Set(parsed.error.issues.map((issue) => `configuration.invalid:${String(issue.path[0] ?? "environment")}`))];
  return { config: null, issues };
}

export function productionOwnerAccessAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  return issues.length === 0 && config?.APP_ENV === "production"
    && config.APP_LIFECYCLE !== undefined
    && config.RESOURCE_SCOPE === "production"
    && config.DEV_AUTH_ENABLED === false
    && config.PROTECTED_AUTH_ENABLED === true
    && config.PRODUCTION_AUTH_ENABLED === true
    && config.PRODUCTION_OWNER_ACCESS_APPROVED === true
    && config.PRODUCTION_SECURITY_REVIEW_APPROVED === true
    && Boolean(config.PROTECTED_OWNER_EMAIL)
    && config.DATA_PROVENANCE === "actual";
}

export function protectedAuthRuntimeEnabled(env: RuntimeEnvironment): boolean {
  if (env.DEV_AUTH_ENABLED !== "false" || env.PROTECTED_AUTH_ENABLED !== "true") return false;
  if (env.APP_ENV === "staging") {
    const { config, issues } = parseConfiguration(env);
    return issues.length === 0 && config?.APP_ENV === "staging"
      && config.APP_LIFECYCLE !== undefined && config.DATA_PROVENANCE === "isolated" && config.RESOURCE_SCOPE === "staging";
  }
  if (env.APP_ENV === "test") {
    const { config, issues } = parseConfiguration(env);
    return issues.length === 0 && config?.APP_ENV === "test" && config.TEST_RESOURCE_SCOPE === "disposable"
      && config.RESOURCE_SCOPE === "disposable" && config.DATA_PROVENANCE === "actual";
  }
  return productionOwnerAccessAuthorized(env);
}

export function productionOperationAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  return issues.length === 0 && config?.APP_ENV === "production"
    && config.APP_LIFECYCLE === "operational"
    && productionOwnerAccessAuthorized(env)
    && config.PRODUCTION_OPERATION_ENABLED === true
    && config.PRODUCTION_RELEASE_APPROVED === true;
}

export function isolatedTestOperationAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  return issues.length === 0 && config?.APP_ENV === "test"
    && config.TEST_RESOURCE_SCOPE === "disposable" && config.RESOURCE_SCOPE === "disposable"
    && config.DATA_PROVENANCE === "actual" && config.DEV_AUTH_ENABLED === false
    && config.TEST_OPERATION_ENABLED === true && protectedAuthRuntimeEnabled(env);
}

function configurationProjection(env: RuntimeEnvironment) {
  const { config, issues } = parseConfiguration(env);
  const environment: ApplicationEnvironment | "invalid" = config?.APP_ENV ?? "invalid";
  const lifecycle: ApplicationLifecycle = config?.APP_LIFECYCLE ?? (environment === "development" || environment === "test" ? "operational" : "unconfigured");
  const provenance: DataProvenance = config?.DATA_PROVENANCE ?? (environment === "development" ? "synthetic" : "unknown");
  const resourceScope = config?.RESOURCE_SCOPE ?? (environment === "development" ? "local" : "unknown");
  return { config, issues, environment, lifecycle, provenance, resourceScope };
}

export function evaluateRuntimePolicy(
  env: RuntimeEnvironment,
  options: { executionMode?: "worker" | "isolated_test" } = {},
): RuntimePolicy {
  const projection = configurationProjection(env);
  const { config, environment, lifecycle, provenance, resourceScope } = projection;
  const issues = [...projection.issues];
  const bindings = {
    database: Boolean(env.DB),
    publicMedia: Boolean(env.MEDIA),
    privateMedia: Boolean(env.PRIVATE_MEDIA),
    backups: Boolean(env.BACKUPS),
  };

  if (environment === "invalid") issues.push("environment.invalid");
  if (!config?.APP_LIFECYCLE && environment !== "development" && environment !== "test") issues.push("lifecycle.required");
  if (!config?.DATA_PROVENANCE && environment !== "development") issues.push("provenance.required");
  if (environment !== "development" && env.DEV_AUTH_ENABLED !== "false") issues.push("authentication.development_must_be_disabled");
  if ((environment === "development" && provenance !== "synthetic")
    || (environment === "test" && !["synthetic", "isolated", "actual"].includes(provenance))
    || (environment === "staging" && provenance !== "isolated")
    || (environment === "production" && provenance !== "actual")) issues.push("provenance.environment_mismatch");
  if (environment === "development" && resourceScope !== "local") issues.push("resources.development_scope_mismatch");
  if (environment === "test" && (options.executionMode !== "isolated_test" || env.TEST_RESOURCE_SCOPE !== "disposable" || resourceScope !== "disposable")) {
    issues.push("resources.test_scope_not_disposable");
  }
  if (environment === "staging" && resourceScope !== "staging") issues.push("resources.staging_scope_mismatch");
  if (environment === "production" && resourceScope !== "production") issues.push("resources.production_scope_mismatch");
  if (environment !== "development" && !bindings.database) issues.push("binding.database_missing");

  const ownerAccess = productionOwnerAccessAuthorized(env);
  const productionOperation = productionOperationAuthorized(env);
  const publicContent = environment === "development"
    || (environment === "test" && config?.TEST_PUBLIC_CONTENT_ENABLED === true && isolatedTestOperationAuthorized(env))
    || (productionOperation && config?.PRODUCTION_PUBLIC_CONTENT_ENABLED === true && config.PUBLIC_CONTENT_ENABLED === true);
  const protectedAuth = protectedAuthRuntimeEnabled(env);

  if (environment === "production") {
    if (!bindings.publicMedia) issues.push("binding.public_media_missing");
    if (!bindings.privateMedia) issues.push("binding.private_media_missing");
    if (!bindings.backups) issues.push("binding.backups_missing");
    if (config?.PRODUCTION_AUTH_ENABLED && (!ownerAccess || !protectedAuth)) issues.push("activation.production_auth_blocked");
    if (config?.PRODUCTION_AUTH_ENABLED && !config.PROTECTED_OWNER_EMAIL) issues.push("identity.owner_bootstrap_email_missing");
    if (config?.PRODUCTION_OPERATION_ENABLED && !productionOperation) issues.push("activation.production_approval_incomplete");
    if (config?.PRODUCTION_PUBLIC_CONTENT_ENABLED && !publicContent) issues.push("activation.public_content_blocked");
    if (config?.RESERVATIONS_ENABLED && !config.RESERVATION_TOKEN_SECRET) issues.push("secret.reservation_token_secret_missing");
    if (config?.PRODUCTION_PUBLIC_CONTENT_ENABLED && (!config.PUBLIC_ORIGIN || !config.PUBLIC_ORIGIN.startsWith("https://"))) {
      issues.push("configuration.production_https_origin_missing");
    }
    if (config?.MEDIA_PUBLISHING_ENABLED && !publicContent) issues.push("activation.media_publication_blocked");
    if (lifecycle === "operational" && !productionOperation) issues.push("lifecycle.operational_not_authorized");
    if ((config?.AUTH_EMAIL_LIVE_ENABLED || config?.RESERVATION_EMAIL_DELIVERY_ENABLED)
      && (!resendLiveDeliveryAuthorized(env) || !config?.RESEND_API_KEY || !config.RESEND_REPLY_TO)) {
      issues.push("provider.resend_live_delivery_not_authorized");
    }
    if (config?.RESEND_DELIVERY_ENABLED && !resendLiveDeliveryAuthorized(env)) issues.push("provider.resend_live_delivery_not_authorized");
    if (config?.LINE_DELIVERY_ENABLED && (!lineLiveDeliveryAuthorized(env) || !config.LINE_CHANNEL_ACCESS_TOKEN || !config.LINE_RECIPIENT_ID)) {
      issues.push("provider.line_live_delivery_not_authorized");
    }
  }

  let state: ReadinessState;
  if (issues.length) state = "blocked";
  else if (lifecycle === "unconfigured") state = "unconfigured";
  else if (lifecycle === "maintenance") state = "maintenance";
  else if (environment === "production" && !productionOperation) state = "unconfigured";
  else state = "ready";

  return {
    environment,
    lifecycle,
    provenance,
    resourceScope,
    state,
    protectedAuthAuthorized: protectedAuth,
    ownerAccessAuthorized: ownerAccess,
    productionOperationAuthorized: productionOperation,
    publicContentAuthorized: publicContent,
    bindings,
    secrets: {
      ownerBootstrapEmailConfigured: Boolean(env.PROTECTED_OWNER_EMAIL?.trim()),
      reservationTokenSecretConfigured: Boolean(env.RESERVATION_TOKEN_SECRET?.trim()),
      resendApiKeyConfigured: Boolean(env.RESEND_API_KEY?.trim()),
      resendReplyToConfigured: Boolean(env.RESEND_REPLY_TO?.trim()),
      lineChannelTokenConfigured: Boolean(env.LINE_CHANNEL_ACCESS_TOKEN?.trim()),
      lineRecipientConfigured: Boolean(env.LINE_RECIPIENT_ID?.trim()),
    },
    providers: {
      resend: {
        credentialConfigured: Boolean(env.RESEND_API_KEY?.trim()),
        deliveryRequested: config?.RESEND_DELIVERY_ENABLED ?? false,
        liveDeliveryAuthorized: resendLiveDeliveryAuthorized(env),
      },
      line: {
        credentialConfigured: Boolean(env.LINE_CHANNEL_ACCESS_TOKEN?.trim()),
        deliveryRequested: config?.LINE_DELIVERY_ENABLED ?? false,
        liveDeliveryAuthorized: lineLiveDeliveryAuthorized(env),
      },
    },
    issues: [...new Set(issues)],
  };
}

export function readyForRequests(env: RuntimeEnvironment, dbCheckSucceeded: boolean) {
  const policy = evaluateRuntimePolicy(env, { executionMode: env.APP_ENV === "test" ? "isolated_test" : "worker" });
  return policy.state === "ready" && dbCheckSucceeded
    && (policy.environment !== "production" || policy.productionOperationAuthorized);
}

function resendLiveDeliveryAuthorized(env: RuntimeEnvironment) {
  return env.APP_ENV === "production" && productionOperationAuthorized(env)
    && env.RESEND_DELIVERY_ENABLED === "true" && env.RESEND_LIVE_DELIVERY_APPROVED === "true";
}

function lineLiveDeliveryAuthorized(env: RuntimeEnvironment) {
  return env.APP_ENV === "production" && productionOperationAuthorized(env)
    && env.LINE_DELIVERY_ENABLED === "true" && env.LINE_LIVE_DELIVERY_APPROVED === "true";
}
