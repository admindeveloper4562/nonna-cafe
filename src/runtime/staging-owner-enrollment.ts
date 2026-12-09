import { evaluateRuntimePolicy, type RuntimeEnvironment } from "./environment-policy";

export const stagingOwnerOrigin = "https://staging-nonna.admin-developer4562.workers.dev";
export function configuredStagingOwnerEmail(env: RuntimeEnvironment): string | undefined {
  const email = env.PROTECTED_OWNER_EMAIL?.trim().toLowerCase();
  return email && /^[^\s@]+@[^\s@]+$/.test(email) ? email : undefined;
}
const lifetimeMs = 15 * 60 * 1000;
const hashPattern = /^[a-f0-9]{64}$/;

export interface StagingOwnerEnrollmentBindings {
  // Digest and independent human delivery attestation only, never the raw code.
  STAGING_OWNER_ENROLLMENT_APPROVAL?: string;
}

export type StagingOwnerProof = {
  email: string;
  tokenHash: string;
  issuedAt: string;
  expiresAt: string;
  wallSecretHash: string;
};

const authorizedBindings = new WeakMap<object, StagingOwnerProof>();
const disabledFlags = [
  "ANALYTICS_ENABLED", "PROTECTED_PRIVACY_ENABLED", "PROTECTED_EMPLOYEE_ROSTER_ENABLED",
  "PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED", "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED", "PROTECTED_STAFF_ORDERING_ENABLED",
  "PROTECTED_SERVICE_DAYS_ENABLED", "PROTECTED_ACTUAL_RESERVATIONS_ENABLED", "PROTECTED_ACTUAL_ARRIVALS_ENABLED",
  "PROTECTED_ZONE_LAYOUT_ENABLED", "PROTECTED_ACTUAL_REPORTING_ENABLED", "PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED",
  "PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED", "PROTECTED_ACTUAL_KITCHEN_ENABLED", "PROTECTED_ACTUAL_FULFILLMENT_ENABLED",
  "PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED", "PROTECTED_ACTUAL_FEEDBACK_ENABLED", "PUBLIC_FEEDBACK_ENABLED",
  "FEEDBACK_SURVEY_APPROVED", "PUBLIC_CONTENT_ENABLED", "MEDIA_PUBLISHING_ENABLED", "RESERVATIONS_ENABLED",
  "AUTH_EMAIL_LIVE_ENABLED", "RESEND_DELIVERY_ENABLED", "RESEND_LIVE_DELIVERY_APPROVED", "LINE_DELIVERY_ENABLED",
  "LINE_LIVE_DELIVERY_APPROVED", "RESERVATION_EMAIL_DELIVERY_ENABLED", "SYSTEM_NOTIFICATION_DELIVERY_ENABLED",
  "PRODUCTION_AUTH_ENABLED", "PRODUCTION_OWNER_ACCESS_APPROVED", "PRODUCTION_OPERATION_ENABLED",
  "PRODUCTION_PUBLIC_CONTENT_ENABLED", "PRODUCTION_PUBLIC_CONTENT_APPROVED", "PRODUCTION_SECURITY_REVIEW_APPROVED",
  "PRODUCTION_RELEASE_APPROVED", "PRIVACY_POLICY_APPROVED", "TEST_OPERATION_ENABLED", "TEST_PUBLIC_CONTENT_ENABLED",
  "TEST_AUTH_EMAIL_SINK_ENABLED",
] as const satisfies readonly (keyof RuntimeEnvironment)[];

export function stagingOwnerBootstrapPath(path: string): boolean {
  return /^\/api\/v1\/auth\/protected\/owner\/bootstrap\/(?:request|prepare|complete)\/?$/.test(path);
}

// Called only by the staging entry point after its successful outer challenge.
// A fresh environment object is the capability; no request header carries it.
export function grantStagingOwnerEnrollment(env: RuntimeEnvironment, request: Request,
  approval: string | undefined, wallSecretHash: string): boolean {
  const ownerEmail = configuredStagingOwnerEmail(env);
  if (!ownerEmail || !approval || approval.length > 2048 || !hashPattern.test(wallSecretHash)
    || env.APP_ENV !== "staging" || env.APP_LIFECYCLE !== "maintenance"
    || env.DATA_PROVENANCE !== "isolated" || env.RESOURCE_SCOPE !== "staging"
    || env.DEV_AUTH_ENABLED !== "false" || env.PROTECTED_AUTH_ENABLED !== "true"
    || env.PROTECTED_CMS_ENABLED !== "true" || !env.DB
    || evaluateRuntimePolicy(env).issues.length !== 0
    || disabledFlags.some((flag) => env[flag] !== undefined && env[flag] !== "false")
    || env.RESEND_API_KEY || env.LINE_CHANNEL_ACCESS_TOKEN || "AUTH_EMAIL_SINK" in env || "AUTH_EMAIL_FETCHER" in env) return false;
  const url = new URL(request.url);
  if (url.origin !== stagingOwnerOrigin || url.search || request.method !== "POST"
    || request.headers.get("Origin") !== stagingOwnerOrigin || !stagingOwnerBootstrapPath(url.pathname)
    || !/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") ?? "")) return false;
  try {
    const value: unknown = JSON.parse(approval);
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    if (Object.keys(record).sort().join(",") !== "deliveryApproved,deliveryConfirmed,email,expiresAt,issuedAt,origin,tokenHash"
      || record.deliveryApproved !== true || record.deliveryConfirmed !== true || record.email !== ownerEmail
      || record.origin !== stagingOwnerOrigin || typeof record.tokenHash !== "string" || !hashPattern.test(record.tokenHash)
      || record.tokenHash === wallSecretHash || typeof record.issuedAt !== "string" || typeof record.expiresAt !== "string") return false;
    const issued = Date.parse(record.issuedAt);
    const expires = Date.parse(record.expiresAt);
    const now = Date.now();
    if (!Number.isFinite(issued) || !Number.isFinite(expires) || new Date(issued).toISOString() !== record.issuedAt
      || new Date(expires).toISOString() !== record.expiresAt || issued > now || expires <= now
      || expires <= issued || expires - issued > lifetimeMs) return false;
    authorizedBindings.set(env, { email: ownerEmail, tokenHash: record.tokenHash,
      issuedAt: record.issuedAt, expiresAt: record.expiresAt, wallSecretHash });
    return true;
  } catch { return false; }
}

export function stagingOwnerProof(env: RuntimeEnvironment): StagingOwnerProof | undefined {
  return authorizedBindings.get(env);
}
