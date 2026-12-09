import { z } from "zod";

const booleanFlag = z.enum(["true", "false"]).optional().transform((value) => value === "true");

export const RuntimeConfigurationSchema = z.object({
  APP_ENV: z.enum(["development", "test", "staging", "production"]),
  APP_LIFECYCLE: z.enum(["unconfigured", "configured", "maintenance", "operational"]).optional(),
  DATA_PROVENANCE: z.enum(["synthetic", "isolated", "actual"]).optional(),
  RESOURCE_SCOPE: z.enum(["local", "disposable", "staging", "production"]).optional(),
  TEST_RESOURCE_SCOPE: z.enum(["disposable"]).optional(),
  TEST_OPERATION_ENABLED: booleanFlag,
  TEST_PUBLIC_CONTENT_ENABLED: booleanFlag,
  TEST_AUTH_EMAIL_SINK_ENABLED: booleanFlag,
  DEV_AUTH_ENABLED: booleanFlag,
  PROTECTED_AUTH_ENABLED: booleanFlag,
  PROTECTED_CMS_ENABLED: booleanFlag,
  PROTECTED_PRIVACY_ENABLED: booleanFlag,
  PROTECTED_EMPLOYEE_ROSTER_ENABLED: booleanFlag,
  PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED: booleanFlag,
  PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED: booleanFlag,
  PROTECTED_STAFF_ORDERING_ENABLED: booleanFlag,
  PROTECTED_SERVICE_DAYS_ENABLED: booleanFlag,
  PROTECTED_ACTUAL_RESERVATIONS_ENABLED: booleanFlag,
  PROTECTED_ACTUAL_ARRIVALS_ENABLED: booleanFlag,
  PROTECTED_ZONE_LAYOUT_ENABLED: booleanFlag,
  PROTECTED_ACTUAL_REPORTING_ENABLED: booleanFlag,
  PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED: booleanFlag,
  PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED: booleanFlag,
  PROTECTED_ACTUAL_KITCHEN_ENABLED: booleanFlag,
  PROTECTED_ACTUAL_FULFILLMENT_ENABLED: booleanFlag,
  PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED: booleanFlag,
  ANALYTICS_ENABLED: booleanFlag,
  ANALYTICS_RATE_LIMIT: z.string().regex(/^[1-9][0-9]{0,3}$/).optional(),
  ANALYTICS_RETENTION_DAYS: z.string().regex(/^[1-9][0-9]{0,3}$/).optional(),
  RESERVATIONS_ENABLED: booleanFlag,
  PUBLIC_FEEDBACK_ENABLED: booleanFlag,
  FEEDBACK_SURVEY_APPROVED: booleanFlag,
  PROTECTED_ACTUAL_FEEDBACK_ENABLED: booleanFlag,
  MEDIA_PUBLISHING_ENABLED: booleanFlag,
  RESERVATION_EMAIL_DELIVERY_ENABLED: booleanFlag,
  AUTH_EMAIL_LIVE_ENABLED: booleanFlag,
  PRODUCTION_AUTH_ENABLED: booleanFlag,
  PRODUCTION_OWNER_ACCESS_APPROVED: booleanFlag,
  PRODUCTION_OPERATION_ENABLED: booleanFlag,
  PRODUCTION_PUBLIC_CONTENT_ENABLED: booleanFlag,
  PRODUCTION_PUBLIC_CONTENT_APPROVED: booleanFlag,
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
  SYSTEM_NOTIFICATION_DELIVERY_ENABLED: booleanFlag,
  SYSTEM_NOTIFICATION_RECIPIENT: z.string().trim().email().max(254).optional(),
  NONNA_APPLICATION_BASE_URL: z.string().url().optional(),
  PRIVACY_POLICY_APPROVED: booleanFlag,
  PROTECTED_OWNER_EMAIL: z.string().trim().email().max(254).optional(),
  RESERVATION_TOKEN_SECRET: z.string().min(32).optional(),
}).strict();

export type ApplicationEnvironment = "development" | "test" | "staging" | "production";
export type DataProvenance = "synthetic" | "isolated" | "actual" | "unknown";
export type ApplicationLifecycle = "unconfigured" | "configured" | "maintenance" | "operational";
export type ReadinessState = "ready" | "unconfigured" | "configured" | "maintenance" | "blocked";

export interface RuntimeEnvironment {
  APP_ENV?: string;
  APP_LIFECYCLE?: string;
  DATA_PROVENANCE?: string;
  RESOURCE_SCOPE?: string;
  TEST_RESOURCE_SCOPE?: string;
  TEST_OPERATION_ENABLED?: string;
  TEST_PUBLIC_CONTENT_ENABLED?: string;
  TEST_AUTH_EMAIL_SINK_ENABLED?: string;
  DEV_AUTH_ENABLED?: string;
  PROTECTED_AUTH_ENABLED?: string;
  PROTECTED_CMS_ENABLED?: string;
  PROTECTED_PRIVACY_ENABLED?: string;
  PROTECTED_EMPLOYEE_ROSTER_ENABLED?: string;
  PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED?: string;
  PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED?: string;
  PROTECTED_STAFF_ORDERING_ENABLED?: string;
  PROTECTED_SERVICE_DAYS_ENABLED?: string;
  PROTECTED_ACTUAL_RESERVATIONS_ENABLED?: string;
  PROTECTED_ACTUAL_ARRIVALS_ENABLED?: string;
  PROTECTED_ZONE_LAYOUT_ENABLED?: string;
  PROTECTED_ACTUAL_REPORTING_ENABLED?: string;
  PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED?: string;
  PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED?: string;
  PROTECTED_ACTUAL_KITCHEN_ENABLED?: string;
  PROTECTED_ACTUAL_FULFILLMENT_ENABLED?: string;
  PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED?: string;
  ANALYTICS_ENABLED?: string;
  ANALYTICS_RATE_LIMIT?: string;
  ANALYTICS_RETENTION_DAYS?: string;
  RESERVATIONS_ENABLED?: string;
  PUBLIC_FEEDBACK_ENABLED?: string;
  FEEDBACK_SURVEY_APPROVED?: string;
  PROTECTED_ACTUAL_FEEDBACK_ENABLED?: string;
  MEDIA_PUBLISHING_ENABLED?: string;
  RESERVATION_EMAIL_DELIVERY_ENABLED?: string;
  AUTH_EMAIL_LIVE_ENABLED?: string;
  PRODUCTION_AUTH_ENABLED?: string;
  PRODUCTION_OWNER_ACCESS_APPROVED?: string;
  PRODUCTION_OPERATION_ENABLED?: string;
  PRODUCTION_PUBLIC_CONTENT_ENABLED?: string;
  PRODUCTION_PUBLIC_CONTENT_APPROVED?: string;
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
  SYSTEM_NOTIFICATION_DELIVERY_ENABLED?: string;
  SYSTEM_NOTIFICATION_RECIPIENT?: string;
  NONNA_APPLICATION_BASE_URL?: string;
  PRIVACY_POLICY_APPROVED?: string;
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
    systemNotificationRecipientConfigured: boolean;
  };
  providers: {
    resend: { credentialConfigured: boolean; deliveryRequested: boolean; liveDeliveryAuthorized: boolean };
    line: { credentialConfigured: boolean; deliveryRequested: boolean; liveDeliveryAuthorized: boolean };
    authEmail: { deliveryRequested: boolean; liveDeliveryAuthorized: boolean };
    systemNotifications: { deliveryRequested: boolean; liveDeliveryAuthorized: boolean; recipientConfigured: boolean; applicationBaseUrlConfigured: boolean };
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

/** First-owner setup is allowed only before operations start, under explicit owner and security approval. */
export function productionOwnerBootstrapAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  return issues.length === 0 && config?.APP_ENV === "production"
    && config.APP_LIFECYCLE !== undefined && config.APP_LIFECYCLE !== "operational"
    && config.RESOURCE_SCOPE === "production" && config.DATA_PROVENANCE === "actual"
    && config.DEV_AUTH_ENABLED === false && config.PROTECTED_AUTH_ENABLED === true
    && config.PRODUCTION_AUTH_ENABLED === true && config.PRODUCTION_OWNER_ACCESS_APPROVED === true
    && config.PRODUCTION_SECURITY_REVIEW_APPROVED === true && Boolean(config.PROTECTED_OWNER_EMAIL)
    && Boolean(env.DB);
}

/** Owner bootstrap email has a separate explicit provider gate because no owner session exists yet. */
export function productionOwnerBootstrapEmailAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  if (issues.length !== 0 || !config) return false;
  return productionOwnerBootstrapAuthorized(env)
    && config.AUTH_EMAIL_LIVE_ENABLED === true && config.RESEND_DELIVERY_ENABLED === true
    && config.RESEND_LIVE_DELIVERY_APPROVED === true && Boolean(config.RESEND_API_KEY?.trim())
    && Boolean(config.RESEND_REPLY_TO);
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

/** The non-network owner-verification sink exists only for a fresh, isolated bootstrap acceptance run. */
export function isolatedOwnerBootstrapEmailSinkAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  if (issues.length !== 0 || !config || !env.DB) return false;
  const policy = evaluateRuntimePolicy(env, { executionMode: "isolated_test" });
  const protectedOperationFlags = [
    config.PROTECTED_PRIVACY_ENABLED,
    config.PROTECTED_EMPLOYEE_ROSTER_ENABLED,
    config.PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED,
    config.PROTECTED_STAFF_ORDERING_ENABLED,
    config.PROTECTED_SERVICE_DAYS_ENABLED,
    config.PROTECTED_ACTUAL_RESERVATIONS_ENABLED,
    config.PROTECTED_ACTUAL_ARRIVALS_ENABLED,
    config.PROTECTED_ZONE_LAYOUT_ENABLED,
    config.PROTECTED_ACTUAL_REPORTING_ENABLED,
    config.PROTECTED_ACTUAL_FEEDBACK_ENABLED,
    config.PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED,
    config.PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED,
    config.PROTECTED_ACTUAL_KITCHEN_ENABLED,
    config.PROTECTED_ACTUAL_FULFILLMENT_ENABLED,
    config.PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED,
  ];
  const productionFlags = [
    config.PRODUCTION_AUTH_ENABLED,
    config.PRODUCTION_OWNER_ACCESS_APPROVED,
    config.PRODUCTION_OPERATION_ENABLED,
    config.PRODUCTION_PUBLIC_CONTENT_ENABLED,
    config.PRODUCTION_PUBLIC_CONTENT_APPROVED,
    config.PRODUCTION_SECURITY_REVIEW_APPROVED,
    config.PRODUCTION_RELEASE_APPROVED,
    config.PRIVACY_POLICY_APPROVED,
  ];
  const providerFlags = [
    config.AUTH_EMAIL_LIVE_ENABLED,
    config.RESEND_DELIVERY_ENABLED,
    config.RESEND_LIVE_DELIVERY_APPROVED,
    config.LINE_DELIVERY_ENABLED,
    config.LINE_LIVE_DELIVERY_APPROVED,
    config.SYSTEM_NOTIFICATION_DELIVERY_ENABLED,
    config.RESERVATION_EMAIL_DELIVERY_ENABLED,
    config.RESERVATIONS_ENABLED,
    config.PUBLIC_FEEDBACK_ENABLED,
    config.FEEDBACK_SURVEY_APPROVED,
    config.MEDIA_PUBLISHING_ENABLED,
    config.PUBLIC_CONTENT_ENABLED,
  ];
  return policy.issues.length === 0
    && config.APP_ENV === "test" && config.APP_LIFECYCLE === "unconfigured"
    && config.DATA_PROVENANCE === "actual" && config.RESOURCE_SCOPE === "disposable"
    && config.TEST_RESOURCE_SCOPE === "disposable" && config.TEST_AUTH_EMAIL_SINK_ENABLED === true
    && config.TEST_OPERATION_ENABLED !== true && config.TEST_PUBLIC_CONTENT_ENABLED !== true
    && config.DEV_AUTH_ENABLED === false && config.PROTECTED_AUTH_ENABLED === true
    && config.PROTECTED_CMS_ENABLED === true && Boolean(config.PROTECTED_OWNER_EMAIL)
    && !protectedOperationFlags.some(Boolean) && !productionFlags.some(Boolean) && !providerFlags.some(Boolean)
    && !config.RESEND_API_KEY?.trim() && !config.LINE_CHANNEL_ACCESS_TOKEN?.trim();
}

export function productionOperationAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  return issues.length === 0 && config?.APP_ENV === "production"
    && config.APP_LIFECYCLE === "operational"
    && productionOwnerAccessAuthorized(env)
    && config.PRODUCTION_OPERATION_ENABLED === true
    && config.PRODUCTION_RELEASE_APPROVED === true;
}

export function protectedEmployeePhotoWriteAuthorized(env: RuntimeEnvironment): boolean {
  if (env.PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED !== "true"
    || env.PROTECTED_EMPLOYEE_ROSTER_ENABLED !== "true" || !env.PRIVATE_MEDIA) return false;
  if (env.APP_ENV === "staging") return protectedAuthRuntimeEnabled(env);
  return env.APP_ENV === "production" && env.PRIVACY_POLICY_APPROVED === "true"
    && productionOperationAuthorized(env);
}

/** Employee PIN enrollment is a protected identity configuration action, separate from restaurant operations. */
export function protectedEmployeePinSetupAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  if (issues.length !== 0 || !config || !env.DB
    || config.PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED !== true
    || config.PROTECTED_EMPLOYEE_ROSTER_ENABLED !== true
    || config.DEV_AUTH_ENABLED !== false || config.PROTECTED_AUTH_ENABLED !== true
    || !protectedAuthRuntimeEnabled(env)) return false;

  if (config.APP_ENV === "production") return productionOwnerAccessAuthorized(env);
  if (config.APP_ENV === "staging") return config.RESOURCE_SCOPE === "staging" && config.DATA_PROVENANCE === "isolated";
  if (config.APP_ENV === "test") {
    return config.TEST_OPERATION_ENABLED === true && config.TEST_RESOURCE_SCOPE === "disposable"
      && config.RESOURCE_SCOPE === "disposable" && config.DATA_PROVENANCE === "actual";
  }
  return false;
}

/** Owner bootstrap, verification and recovery can run before restaurant operations. */
export function authEmailLiveDeliveryAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  if (issues.length !== 0 || !config
    || config.AUTH_EMAIL_LIVE_ENABLED !== true
    || config.RESEND_DELIVERY_ENABLED !== true
    || config.RESEND_LIVE_DELIVERY_APPROVED !== true
    || !config.RESEND_API_KEY?.trim()
    || !config.RESEND_REPLY_TO) return false;

  if (config.APP_ENV === "production") {
    return productionOwnerAccessAuthorized(env) || productionOwnerBootstrapEmailAuthorized(env);
  }
  if (config.APP_ENV === "staging") return protectedAuthRuntimeEnabled(env);
  return false;
}

/** Live operational email is distinct from the owner bootstrap and recovery email gate. */
export function systemNotificationLiveDeliveryAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  return issues.length === 0 && config?.APP_ENV === "production"
    && productionOperationAuthorized(env)
    && config.PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED === true
    && config.SYSTEM_NOTIFICATION_DELIVERY_ENABLED === true
    && config.RESEND_DELIVERY_ENABLED === true && config.RESEND_LIVE_DELIVERY_APPROVED === true
    && Boolean(config.RESEND_API_KEY?.trim()) && Boolean(config.RESEND_REPLY_TO)
    && Boolean(config.SYSTEM_NOTIFICATION_RECIPIENT)
    && validApplicationBaseUrl(config.NONNA_APPLICATION_BASE_URL);
}

export function productionPublicContentAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  return issues.length === 0 && config?.APP_ENV === "production"
    && (config.APP_LIFECYCLE === "configured" || config.APP_LIFECYCLE === "operational")
    && config.RESOURCE_SCOPE === "production" && config.DATA_PROVENANCE === "actual"
    && config.DEV_AUTH_ENABLED === false
    && config.PRODUCTION_SECURITY_REVIEW_APPROVED === true
    && config.PRODUCTION_PUBLIC_CONTENT_ENABLED === true && config.PRODUCTION_PUBLIC_CONTENT_APPROVED === true
    && config.PUBLIC_CONTENT_ENABLED === true
    && validHttpsOrigin(config.PUBLIC_ORIGIN)
    && Boolean(env.DB);
}

/** Every public renderer must share the same validated, fail-closed publication decision. */
export function publicContentServingAuthorized(env: RuntimeEnvironment): boolean {
  const policy = evaluateRuntimePolicy(env, { executionMode: env.APP_ENV === "test" ? "isolated_test" : "worker" });
  return policy.issues.length === 0 && policy.publicContentAuthorized;
}

/** Feedback administration remains available when intake is paused, for existing private records. */
export function protectedFeedbackAuthorized(env: RuntimeEnvironment): boolean {
  const policy = evaluateRuntimePolicy(env, { executionMode: env.APP_ENV === "test" ? "isolated_test" : "worker" });
  return policy.issues.length === 0 && policy.state === "ready" && policy.lifecycle === "operational"
    && env.PROTECTED_ACTUAL_FEEDBACK_ENABLED === "true" && env.PROTECTED_PRIVACY_ENABLED === "true"
    && (productionOperationAuthorized(env) || isolatedTestOperationAuthorized(env));
}

/** The disposable actual-shape test runtime exercises the identical public persistence path. */
export function actualFeedbackIntakeAuthorized(env: RuntimeEnvironment): boolean {
  return protectedFeedbackAuthorized(env) && publicContentServingAuthorized(env)
    && env.PUBLIC_FEEDBACK_ENABLED === "true" && env.FEEDBACK_SURVEY_APPROVED === "true"
    && Boolean(env.RESERVATION_TOKEN_SECRET?.trim())
    && env.RESERVATION_TOKEN_SECRET !== "nonna-local-synthetic-reservation-token-key-v1"
    && (env.APP_ENV === "production" ? env.PRIVACY_POLICY_APPROVED === "true" : env.APP_ENV === "test");
}

export function isolatedTestOperationAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  return issues.length === 0 && config?.APP_ENV === "test"
    && config.TEST_RESOURCE_SCOPE === "disposable" && config.RESOURCE_SCOPE === "disposable"
    && config.DATA_PROVENANCE === "actual" && config.DEV_AUTH_ENABLED === false
    && config.TEST_OPERATION_ENABLED === true && protectedAuthRuntimeEnabled(env);
}

/** Synthetic scheduled work is restricted to a disposable test resource with development auth off. */
export function isolatedSyntheticOperationAuthorized(env: RuntimeEnvironment): boolean {
  const { config, issues } = parseConfiguration(env);
  if (issues.length !== 0 || !config) return false;
  const policy = evaluateRuntimePolicy(env, { executionMode: "isolated_test" });
  return policy.issues.length === 0 && config.APP_ENV === "test"
    && config.APP_LIFECYCLE === "operational" && config.DATA_PROVENANCE === "synthetic"
    && config.RESOURCE_SCOPE === "disposable" && config.TEST_RESOURCE_SCOPE === "disposable"
    && config.TEST_OPERATION_ENABLED === true && config.DEV_AUTH_ENABLED === false
    && config.PROTECTED_AUTH_ENABLED === false && Boolean(env.DB);
}

function configurationProjection(env: RuntimeEnvironment) {
  const { config, issues } = parseConfiguration(env);
  const declaredEnvironment = env.APP_ENV;
  const environment: ApplicationEnvironment | "invalid" = config?.APP_ENV
    ?? (declaredEnvironment === "development" || declaredEnvironment === "test"
      || declaredEnvironment === "staging" || declaredEnvironment === "production" ? declaredEnvironment : "invalid");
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
  if (config && environment !== "production" && [
    config.PRODUCTION_AUTH_ENABLED,
    config.PRODUCTION_OWNER_ACCESS_APPROVED,
    config.PRODUCTION_OPERATION_ENABLED,
    config.PRODUCTION_PUBLIC_CONTENT_ENABLED,
    config.PRODUCTION_PUBLIC_CONTENT_APPROVED,
    config.PRODUCTION_SECURITY_REVIEW_APPROVED,
    config.PRODUCTION_RELEASE_APPROVED,
  ].some(Boolean)) issues.push("configuration.production_flags_outside_production");
  if (config && environment !== "production" && config.PRIVACY_POLICY_APPROVED) {
    issues.push("configuration.production_privacy_approval_outside_production");
  }
  if (config && environment !== "test" && (config.TEST_OPERATION_ENABLED || config.TEST_PUBLIC_CONTENT_ENABLED
    || config.TEST_AUTH_EMAIL_SINK_ENABLED)) {
    issues.push("configuration.test_flags_outside_test");
  }
  if (config?.DEV_AUTH_ENABLED && config.PROTECTED_AUTH_ENABLED) issues.push("authentication.modes_conflict");
  if (config?.PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED) {
    if (!config.PROTECTED_EMPLOYEE_ROSTER_ENABLED) issues.push("activation.employee_pin_setup_requires_employee_roster");
    if (environment === "development") issues.push("activation.employee_pin_setup_forbidden_in_development");
    if (environment === "test" && !config.TEST_OPERATION_ENABLED) issues.push("activation.employee_pin_setup_requires_test_operation");
    if (environment === "staging" && !protectedAuthRuntimeEnabled(env)) issues.push("activation.employee_pin_setup_requires_protected_identity");
  }
  if (config?.PROTECTED_EMPLOYEE_ROSTER_ENABLED && environment !== "development" && !protectedAuthRuntimeEnabled(env)) {
    issues.push("activation.employee_roster_requires_protected_identity");
  }
  if (config?.PROTECTED_EMPLOYEE_ROSTER_ENABLED && environment === "development") {
    issues.push("activation.employee_roster_forbidden_in_development");
  }
  if (config?.PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED && !config.PROTECTED_ZONE_LAYOUT_ENABLED) {
    issues.push("activation.actual_table_operations_requires_floor_layout");
  }
  if (config?.PROTECTED_ACTUAL_FULFILLMENT_ENABLED && [
    config.PROTECTED_AUTH_ENABLED,
    config.PROTECTED_CMS_ENABLED,
    config.PROTECTED_EMPLOYEE_ROSTER_ENABLED,
    config.PROTECTED_ZONE_LAYOUT_ENABLED,
    config.PROTECTED_STAFF_ORDERING_ENABLED,
    config.PROTECTED_ACTUAL_KITCHEN_ENABLED,
    config.PROTECTED_SERVICE_DAYS_ENABLED,
  ].some((enabled) => enabled !== true)) {
    issues.push("activation.actual_fulfillment_dependency_missing");
  }
  if (environment !== "development" && !bindings.database) issues.push("binding.database_missing");

  const ownerAccess = productionOwnerAccessAuthorized(env);
  const productionOperation = productionOperationAuthorized(env);
  const publicContent = environment === "development"
    || (environment === "test" && config?.TEST_PUBLIC_CONTENT_ENABLED === true && isolatedTestOperationAuthorized(env))
    || (environment === "production" && productionPublicContentAuthorized(env));
  const protectedAuth = protectedAuthRuntimeEnabled(env);

  if (environment === "production") {
    if (!bindings.publicMedia) issues.push("binding.public_media_missing");
    if (!bindings.privateMedia) issues.push("binding.private_media_missing");
    if (!bindings.backups) issues.push("binding.backups_missing");
    if (config?.PRODUCTION_AUTH_ENABLED && (!ownerAccess || !protectedAuth)) issues.push("activation.production_auth_blocked");
    if (config?.PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED && !ownerAccess) issues.push("activation.employee_pin_setup_blocked");
    if (config?.PROTECTED_CMS_ENABLED && !protectedAuth) issues.push("activation.protected_cms_blocked");
    if (config?.PRODUCTION_AUTH_ENABLED && !config.PROTECTED_OWNER_EMAIL) issues.push("identity.owner_bootstrap_email_missing");
    if (config?.PRODUCTION_OPERATION_ENABLED && !productionOperation) issues.push("activation.production_approval_incomplete");
    const protectedOperationRequested = [
      config?.PROTECTED_PRIVACY_ENABLED,
      config?.PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED,
      config?.PROTECTED_STAFF_ORDERING_ENABLED,
      config?.PROTECTED_SERVICE_DAYS_ENABLED,
      config?.PROTECTED_ACTUAL_RESERVATIONS_ENABLED,
      config?.PROTECTED_ACTUAL_ARRIVALS_ENABLED,
      config?.PROTECTED_ZONE_LAYOUT_ENABLED,
      config?.PROTECTED_ACTUAL_REPORTING_ENABLED,
      config?.PROTECTED_ACTUAL_FEEDBACK_ENABLED,
      config?.PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED,
      config?.PROTECTED_ACTUAL_KITCHEN_ENABLED,
      config?.PROTECTED_ACTUAL_FULFILLMENT_ENABLED,
      config?.PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED,
      config?.PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED,
    ].some(Boolean);
    if (protectedOperationRequested && !productionOperation) issues.push("activation.protected_operation_blocked");
    if (config?.PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED
      && (config.PROTECTED_EMPLOYEE_ROSTER_ENABLED !== true
        || config.PRIVACY_POLICY_APPROVED !== true || !bindings.privateMedia)) {
      issues.push("activation.employee_photo_write_blocked");
    }
    if ((config?.PRODUCTION_PUBLIC_CONTENT_ENABLED || config?.PRODUCTION_PUBLIC_CONTENT_APPROVED) && !publicContent) {
      issues.push("activation.public_content_blocked");
    }
    if ((config?.RESERVATIONS_ENABLED || config?.PROTECTED_ACTUAL_RESERVATIONS_ENABLED)
      && !config.RESERVATION_TOKEN_SECRET) issues.push("secret.reservation_token_secret_missing");
    if (config?.RESERVATION_TOKEN_SECRET === "nonna-local-synthetic-reservation-token-key-v1") {
      issues.push("secret.reservation_token_secret_is_development_default");
    }
    if ((config?.PRODUCTION_PUBLIC_CONTENT_ENABLED || config?.PRODUCTION_PUBLIC_CONTENT_APPROVED)
      && !validHttpsOrigin(config.PUBLIC_ORIGIN)) {
      issues.push("configuration.production_https_origin_missing");
    }
    if (config?.MEDIA_PUBLISHING_ENABLED && !publicContent) issues.push("activation.media_publication_blocked");
    if (lifecycle === "operational" && !productionOperation) issues.push("lifecycle.operational_not_authorized");
    if (config?.AUTH_EMAIL_LIVE_ENABLED && !authEmailLiveDeliveryAuthorized(env)) {
      issues.push("provider.auth_email_live_delivery_not_authorized");
    }
    if (config?.RESERVATION_EMAIL_DELIVERY_ENABLED
      && (!resendLiveDeliveryAuthorized(env) || !config?.RESEND_API_KEY || !config.RESEND_REPLY_TO)) {
      issues.push("provider.resend_live_delivery_not_authorized");
    }
    if (config?.RESEND_DELIVERY_ENABLED && !resendLiveDeliveryAuthorized(env) && !authEmailLiveDeliveryAuthorized(env)) {
      issues.push("provider.resend_live_delivery_not_authorized");
    }
    if (config?.SYSTEM_NOTIFICATION_DELIVERY_ENABLED && (!resendLiveDeliveryAuthorized(env)
      || !config.RESEND_API_KEY || !config.RESEND_REPLY_TO || !config.SYSTEM_NOTIFICATION_RECIPIENT
      || !validApplicationBaseUrl(config.NONNA_APPLICATION_BASE_URL)
      || !systemNotificationLiveDeliveryAuthorized(env))) {
      issues.push("provider.system_notifications_not_authorized");
    }
    if (config?.LINE_DELIVERY_ENABLED && (!lineLiveDeliveryAuthorized(env) || !config.LINE_CHANNEL_ACCESS_TOKEN || !config.LINE_RECIPIENT_ID)) {
      issues.push("provider.line_live_delivery_not_authorized");
    }
  }

  let state: ReadinessState;
  if (issues.length) state = "blocked";
  else if (lifecycle === "unconfigured") state = "unconfigured";
  else if (environment === "production" && lifecycle === "configured" && !productionOperation) state = "configured";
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
      systemNotificationRecipientConfigured: Boolean(config?.SYSTEM_NOTIFICATION_RECIPIENT),
    },
    providers: {
      authEmail: {
        deliveryRequested: config?.AUTH_EMAIL_LIVE_ENABLED ?? false,
        liveDeliveryAuthorized: authEmailLiveDeliveryAuthorized(env),
      },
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
      systemNotifications: {
        deliveryRequested: config?.SYSTEM_NOTIFICATION_DELIVERY_ENABLED ?? false,
        liveDeliveryAuthorized: systemNotificationLiveDeliveryAuthorized(env),
        recipientConfigured: Boolean(config?.SYSTEM_NOTIFICATION_RECIPIENT),
        applicationBaseUrlConfigured: validApplicationBaseUrl(config?.NONNA_APPLICATION_BASE_URL),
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

function validApplicationBaseUrl(value: string | undefined): boolean {
  if (!value || value.length > 300) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash
      && url.pathname === "/" && /(^|\.)nonnacafe\.cc\.cd$/i.test(url.hostname);
  } catch { return false; }
}

function validHttpsOrigin(value: string | undefined): boolean {
  if (!value || value.length > 300) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      && !url.search && !url.hash && url.pathname === "/";
  } catch { return false; }
}
