import { Hono } from "hono";
import { z } from "zod";
import { SystemNotificationIncidentInputSchema, SystemNotificationIncidentResultSchema, SystemNotificationDispatchResultSchema, SystemNotificationQueueSchema } from "../../packages/contracts/src";
import { createResendAdapter, ProviderAdapterError } from "../providers/notification-adapters";
import { apiFailure, getActor, getProtectedActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";
import { isolatedTestOperationAuthorized, systemNotificationLiveDeliveryAuthorized, type RuntimeEnvironment } from "../runtime/environment-policy";

const recipientKey = "owner-operations";
const maxAttempts = 4;
export const systemNotificationCron = "*/5 * * * *";
const maxScheduledBatch = 10;
type Runtime = Env & {
  SYSTEM_NOTIFICATION_DELIVERY_ENABLED?: string;
  RESEND_DELIVERY_ENABLED?: string;
  RESEND_API_KEY?: string;
  RESEND_REPLY_TO?: string;
  SYSTEM_NOTIFICATION_RECIPIENT?: string;
  NONNA_APPLICATION_BASE_URL?: string;
  PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED?: string;
};
type NotificationRow = {
  id: string; eventKey: string; classification: string; reference: string; cmsPath: string;
  requestType: string | null; recordType: string | null; requestStatus: string | null;
  incidentType: string | null; recipient: string; occurredAt: string; isSynthetic: number;
  state: "pending" | "retry" | "accepted" | "failed"; attempts: number; maxAttempts: number;
  nextAttemptAt: string | null; revision: number;
};

export const systemNotificationApi = new Hono<RequestEnvironment>();

systemNotificationApi.get("/admin/system-notifications", async (context) => {
  const access = await authorize(context, false, "rms:notifications:manage", "cms");
  if (access instanceof Response) return access;
  try {
    const env = context.env as Runtime;
    const result = await access.db.prepare(`SELECT id, event_key AS eventKey, classification, reference, cms_path AS cmsPath,
        request_type AS requestType, record_type AS recordType, request_status AS requestStatus,
        incident_type AS incidentType, occurred_at AS occurredAt, is_synthetic AS isSynthetic,
        state, attempt_count AS attempts, max_attempts AS maxAttempts, next_attempt_at AS nextAttemptAt,
        last_error_code AS errorCode, provider_accepted_at AS providerAcceptedAt, revision
      FROM system_notification_outbox WHERE is_synthetic = ? ORDER BY created_at DESC, id DESC LIMIT 100`)
      .bind(Number(context.env.APP_ENV === "development")).all<Record<string, unknown>>();
    context.header("Cache-Control", "no-store");
    return context.json(SystemNotificationQueueSchema.parse({
      items: result.results.map((row) => ({ ...row, isSynthetic: Boolean(row.isSynthetic),
        attempts: Number(row.attempts), maxAttempts: Number(row.maxAttempts),
        requestType: row.requestType ?? null, recordType: row.recordType ?? null,
        requestStatus: row.requestStatus ?? null, incidentType: row.incidentType ?? null,
        nextAttemptAt: row.nextAttemptAt ?? null, errorCode: row.errorCode ?? null,
        providerAcceptedAt: row.providerAcceptedAt ?? null })),
      deliveryEnabled: notificationDeliveryReady(env),
      recipientConfigured: configuredRecipient(env) !== null,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The system notification queue is unavailable.", 503);
  }
});

systemNotificationApi.post("/admin/system-notifications/:id/dispatch", async (context) => {
  const access = await authorize(context, true, "rms:notifications:manage");
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 1024);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
    "The notification revision is invalid.", body.kind === "too-large" ? 413 : 400);
  const parsed = z.object({ expectedRevision: z.number().int().positive() }).strict().safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "The notification revision is invalid.", 400);
  const result = await dispatchSystemNotification(access.db, context.env as Runtime, context.req.param("id"), parsed.data.expectedRevision,
    fetch, { actorId: access.actor.user.id, requestId: context.get("requestId") });
  if (result.kind === "disabled") return apiFailure(context, "FORBIDDEN", "System notification delivery is not enabled.", 403);
  if (result.kind === "not_found") return apiFailure(context, "NOT_FOUND", "The notification was not found.", 404);
  if (result.kind === "deferred") return apiFailure(context, "CONFLICT", "The notification is not ready for another attempt.", 409);
  if (result.kind === "conflict") return apiFailure(context, "CONFLICT", "The notification changed during delivery.", 409);
  context.header("Cache-Control", "no-store");
  return context.json(SystemNotificationDispatchResultSchema.parse({ id: result.id, state: result.state, attempts: result.attempts,
    revision: result.revision, providerAccepted: result.state === "accepted" }));
});

systemNotificationApi.post("/admin/system-health/incidents", async (context) => {
  const access = await authorize(context, true, "system:health:read");
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
    "Provide a verified incident source reference.", body.kind === "too-large" ? 413 : 400);
  const input = SystemNotificationIncidentInputSchema.safeParse(body.value);
  if (!input.success) return apiFailure(context, "INVALID_REQUEST", "The incident classification or source reference is invalid.", 422);
  const now = new Date().toISOString();
  try {
    const result = await createVerifiedSystemIncident(access.db, access.actor.user,
      { ...input.data, isSynthetic: access.synthetic, requestId: context.get("requestId"), now });
    context.header("Cache-Control", "no-store");
    return context.json(SystemNotificationIncidentResultSchema.parse(result), 201);
  } catch {
    return apiFailure(context, "CONFLICT", "The source reference was already recorded or could not be verified.", 409);
  }
});

export async function dispatchSystemNotification(db: D1Database, env: Runtime, id: string,
  expectedRevision?: number, fetcher: typeof fetch = fetch,
  auditContext: { actorId?: string; requestId?: string } = {}) {
  const syntheticScope = notificationSyntheticScope(env, fetcher);
  if (syntheticScope === null || !notificationDeliveryReady(env, fetcher)) return { kind: "disabled" as const };
  const row = await db.prepare(`SELECT id, event_key AS eventKey, classification, reference, cms_path AS cmsPath,
      request_type AS requestType, record_type AS recordType, request_status AS requestStatus,
      incident_type AS incidentType, recipient, occurred_at AS occurredAt, is_synthetic AS isSynthetic,
      state, attempt_count AS attempts, max_attempts AS maxAttempts, next_attempt_at AS nextAttemptAt, revision
    FROM system_notification_outbox WHERE id = ?`).bind(id).first<NotificationRow>();
  if (!row) return { kind: "not_found" as const };
  if (row.isSynthetic !== Number(syntheticScope)) {
    return { kind: "disabled" as const };
  }
  if (row.state === "accepted" || row.state === "failed") {
    return { kind: "complete" as const, id, state: row.state, attempts: row.attempts, revision: row.revision };
  }
  const now = new Date();
  const startedAt = now.toISOString();
  if ((expectedRevision !== undefined && row.revision !== expectedRevision) || row.attempts >= row.maxAttempts
    || (row.nextAttemptAt && row.nextAttemptAt > startedAt)) return { kind: "deferred" as const };
  const message = notificationMessage(row, env.NONNA_APPLICATION_BASE_URL);
  const recipient = row.recipient === recipientKey ? configuredRecipient(env) : null;
  if (!message || !recipient) return { kind: "disabled" as const };
  const attemptNumber = row.attempts + 1;
  const attemptId = crypto.randomUUID();
  const idempotencyKey = `nonna-system:${row.eventKey}`;
  let outcome: "accepted" | "transient_failure" | "permanent_failure";
  let errorCode: SystemNotificationError | null = null;
  let providerRequestId: string | null = null;
  try {
    const submission = await createResendAdapter({ deliveryEnabled: "true", apiKey: env.RESEND_API_KEY,
      replyTo: env.RESEND_REPLY_TO, fetcher }).sendEmail({ idempotencyKey, to: [recipient], ...message });
    outcome = submission.accepted ? "accepted" : "permanent_failure";
    providerRequestId = safeRequestId(submission.providerRequestId);
    if (!submission.accepted) errorCode = "provider_request_rejected";
  } catch (error) {
    const failure = mapFailure(error);
    outcome = failure.retryable ? "transient_failure" : "permanent_failure";
    errorCode = failure.code;
  }
  const resolved = resolveSystemNotificationState(outcome, errorCode, attemptNumber, row.maxAttempts);
  const finishedAt = new Date().toISOString();
  const nextAttemptAt = resolved.state === "retry"
    ? new Date(now.getTime() + [5, 15, 30][attemptNumber - 1] * 60_000).toISOString() : null;
  const requestHash = await sha256(JSON.stringify({ id, expectedRevision: row.revision, attemptNumber, eventKey: row.eventKey }));
  try {
    const changed = await db.batch([
      db.prepare(`UPDATE system_notification_outbox SET state = ?, attempt_count = ?, next_attempt_at = ?,
          last_error_code = ?, provider_request_id = ?, provider_accepted_at = ?, updated_at = ?, revision = revision + 1
        WHERE id = ? AND revision = ? AND state IN ('pending', 'retry') AND attempt_count = ?
          AND (next_attempt_at IS NULL OR next_attempt_at <= ?) AND attempt_count < max_attempts`)
        .bind(resolved.state, attemptNumber, nextAttemptAt, resolved.errorCode,
          resolved.state === "accepted" ? providerRequestId : null,
          resolved.state === "accepted" ? finishedAt : null, finishedAt,
          id, row.revision, row.attempts, finishedAt),
      db.prepare(`INSERT INTO system_notification_attempts
        (id, outbox_id, attempt_number, idempotency_key, request_hash, outcome, result_state,
          error_code, provider_request_id, started_at, finished_at, result_revision)
        SELECT ?, id, ?, ?, ?, ?, ?, ?, ?, ?, ?, revision
        FROM system_notification_outbox WHERE id = ? AND revision = ? AND attempt_count = ? AND state = ?`)
        .bind(attemptId, attemptNumber, `attempt:${row.eventKey}:${attemptNumber}`, requestHash,
          outcome, resolved.state, resolved.errorCode,
          resolved.state === "accepted" ? providerRequestId : null, startedAt, finishedAt,
          id, row.revision + 1, attemptNumber, resolved.state),
      db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'system.notification.provider_attempt', 'system_notification', ?, ?, ?,
          json_object('attempt', ?, 'outcome', ?, 'state', ?)
        WHERE EXISTS (SELECT 1 FROM system_notification_attempts WHERE id = ? AND outbox_id = ? AND attempt_number = ?)`)
        .bind(crypto.randomUUID(), auditContext.actorId ?? null, id, auditContext.requestId ?? `scheduled:${startedAt}`,
          finishedAt, attemptNumber, outcome, resolved.state, attemptId, id, attemptNumber),
    ]);
    if (changed[0]?.meta.changes !== 1 || changed[1]?.meta.changes !== 1 || changed[2]?.meta.changes !== 1) return { kind: "conflict" as const };
  } catch {
    return { kind: "conflict" as const };
  }
  return { kind: "complete" as const, id, state: resolved.state, attempts: attemptNumber, revision: row.revision + 1 };
}

export async function handleSystemNotificationsScheduled(event: { scheduledTime: number; cron: string }, env: Runtime,
  fetcher: typeof fetch = fetch) {
  const syntheticScope = notificationSyntheticScope(env, fetcher);
  if (event.cron !== systemNotificationCron || !env.DB || syntheticScope === null
    || !notificationDeliveryReady(env, fetcher)) return { kind: "skipped" as const };
  const now = new Date().toISOString();
  const due = await env.DB.prepare(`SELECT id, revision FROM system_notification_outbox
    WHERE is_synthetic = ? AND state IN ('pending', 'retry') AND attempt_count < max_attempts
      AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
    ORDER BY created_at, id LIMIT ?`).bind(Number(syntheticScope), now, maxScheduledBatch).all<{ id: string; revision: number }>();
  const results = [];
  for (const row of due.results) results.push(await dispatchSystemNotification(env.DB, env, row.id, row.revision, fetcher));
  return {
    kind: "processed" as const,
    attempted: results.length,
    accepted: results.filter((result) => result.kind === "complete" && result.state === "accepted").length,
    retrying: results.filter((result) => result.kind === "complete" && result.state === "retry").length,
    failed: results.filter((result) => result.kind === "complete" && result.state === "failed").length,
  };
}

export function resolveSystemNotificationState(outcome: "accepted" | "transient_failure" | "permanent_failure",
  errorCode: SystemNotificationError | null, attempt: number, limit = maxAttempts) {
  if (outcome === "accepted") return { state: "accepted" as const, errorCode: null };
  if (outcome === "permanent_failure") return { state: "failed" as const, errorCode: errorCode ?? "provider_invalid_message" as const };
  if (attempt >= limit) return { state: "failed" as const, errorCode: "provider_retry_exhausted" as const };
  return { state: "retry" as const, errorCode: errorCode ?? "provider_transport_failed" as const };
}

export async function createVerifiedSystemIncident(db: D1Database, actor: { id: string }, input: {
  classification: "backup_failure" | "recovery_failure" | "critical_operational";
  evidenceReference: string;
  isSynthetic: boolean;
  requestId: string;
  now?: string;
}) {
  const now = input.now ?? new Date().toISOString();
  const id = crypto.randomUUID();
  await db.batch([
    db.prepare(`INSERT INTO system_incidents (id, classification, evidence_reference, verified_by, verified_at, is_synthetic)
      VALUES (?, ?, ?, ?, ?, ?)`).bind(id, input.classification, input.evidenceReference, actor.id, now, Number(input.isSynthetic)),
    db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      VALUES (?, ?, 'system.incident.verified', 'system_incident', ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), actor.id, id, input.requestId, now,
        JSON.stringify({ classification: input.classification, evidenceReference: input.evidenceReference })),
  ]);
  return { id, reference: `INC-${id.replaceAll("-", "").slice(0, 8).toUpperCase()}`, verifiedAt: now };
}

type SystemNotificationError = "provider_transport_failed" | "provider_request_rejected" | "provider_invalid_message" | "provider_retry_exhausted";

function notificationMessage(row: NotificationRow, baseUrl: string | undefined) {
  const origin = applicationOrigin(baseUrl);
  if (!origin || !/^\/admin\/[A-Za-z0-9?=&_-]+$/.test(row.cmsPath)) return null;
  const link = new URL(row.cmsPath, origin).toString();
  const subject = row.classification === "critical_system_incident"
    ? `NONNA critical system alert · ${row.reference}` : `NONNA privacy request · ${row.reference}`;
  const classification = row.classification === "critical_system_incident"
    ? `Verified critical condition: ${row.incidentType ?? "operational incident"}.`
    : `Privacy request: ${row.requestType ?? "request"} / ${row.recordType ?? "record"}; status ${row.requestStatus ?? "open"}.`;
  const text = [classification, `Reference: ${row.reference}`, `Time: ${row.occurredAt}`,
    `Open the protected NONNA CMS: ${link}`, "This notice contains no requester contact details, credentials, photographs, or payment evidence."].join("\n");
  return { subject, text };
}

function notificationDeliveryReady(env: Runtime, fetcher: typeof fetch = fetch) {
  const liveAuthorized = systemNotificationLiveDeliveryAuthorized(env);
  const isolatedAdapter = String(env.APP_ENV) === "test" && fetcher !== fetch
    && isolatedTestOperationAuthorized(env as RuntimeEnvironment);
  const isolatedDeliveryConfigured = String(env.SYSTEM_NOTIFICATION_DELIVERY_ENABLED) === "true"
    && String(env.RESEND_DELIVERY_ENABLED) === "true"
    && Boolean(env.RESEND_API_KEY?.trim())
    && Boolean(env.RESEND_REPLY_TO && z.string().email().max(254).safeParse(env.RESEND_REPLY_TO).success)
    && configuredRecipient(env) !== null
    && applicationOrigin(env.NONNA_APPLICATION_BASE_URL) !== null;
  return liveAuthorized || (isolatedAdapter && isolatedDeliveryConfigured);
}

function notificationSyntheticScope(env: Runtime, fetcher: typeof fetch): boolean | null {
  if (String(env.APP_ENV) === "test" && fetcher !== fetch
    && isolatedTestOperationAuthorized(env as RuntimeEnvironment)) return true;
  if (systemNotificationLiveDeliveryAuthorized(env)) return false;
  return null;
}

function configuredRecipient(env: Runtime) {
  const value = env.SYSTEM_NOTIFICATION_RECIPIENT?.trim();
  return value && z.string().email().max(254).safeParse(value).success ? value : null;
}

function applicationOrigin(value: string | undefined) {
  if (!value || value.length > 300) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash
      || !/(^|\.)nonnacafe\.cc\.cd$/i.test(url.hostname) || url.pathname !== "/") return null;
    return url.origin;
  } catch { return null; }
}

function mapFailure(error: unknown): { code: SystemNotificationError; retryable: boolean } {
  if (error instanceof ProviderAdapterError) {
    if (error.code === "invalid_message") return { code: "provider_invalid_message", retryable: false };
    if (error.code === "provider_transport_failed") return { code: error.code, retryable: true };
    if (error.code === "provider_request_rejected") return { code: error.code, retryable: error.retryable };
  }
  return { code: "provider_transport_failed", retryable: true };
}

function safeRequestId(value: string | undefined) {
  return value && value.length <= 200 && /^[A-Za-z0-9._-]+$/.test(value) ? value : null;
}

function sha256(value: string) {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)).then((bytes) =>
    [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join(""));
}

async function authorize(context: RequestContext, mutation = false, capability = "rms:notifications:manage",
  feature: "cms" | "systemNotifications" = "systemNotifications") {
  if (!context.env.DB) return apiFailure(context, "NOT_FOUND", "The operations workspace is unavailable.", 404);
  let actor;
  if (isLocalDevelopment(context)) {
    actor = await getActor(context);
    if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the operations workspace.", 401);
    if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot manage system notifications.", 403);
    if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  } else {
    const protectedActor = await getProtectedActor(context,
      feature === "cms" ? String(context.env.PROTECTED_CMS_ENABLED) === "true"
        : String((context.env as Runtime).PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED) === "true",
      capability, mutation, feature === "cms" ? "configuration" : "operation");
    if (protectedActor instanceof Response) return protectedActor;
    actor = protectedActor;
  }
  if ((actor.user.role !== "owner" && actor.user.role !== "manager")) {
    return apiFailure(context, "FORBIDDEN", "This account cannot manage system notifications.", 403);
  }
  return { actor, db: context.env.DB, synthetic: isLocalDevelopment(context) };
}
