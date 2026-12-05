import { Hono } from "hono";
import {
  RestaurantSettingsSchema,
  RmsNotificationDeliveryInputSchema,
  RmsNotificationDeliveryResultSchema,
  RmsNotificationProcessInputSchema,
  RmsNotificationProcessResultSchema,
  RmsNotificationQueueSchema,
  RmsNotificationServiceDaySummaryPayloadSchema,
  type RmsNotificationProcessInput,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";
import { createLineAdapter, ProviderAdapterError } from "../providers/notification-adapters";

const maxAttempts = 4;
const idempotencyKeyPattern = /^[A-Za-z0-9_-]{16,100}$/;

export const rmsNotificationApi = new Hono<RequestEnvironment>();

rmsNotificationApi.get("/admin/rms-notifications", async (context) => {
  const access = await authorize(context);
  if (access instanceof Response) return access;
  try {
    const result = await access.db.prepare(`SELECT id, event_type AS eventType, channel,
        bill_reference_snapshot AS billReference, state, attempt_count AS attempts,
        max_attempts AS maxAttempts, next_attempt_at AS nextAttemptAt,
        last_error_code AS errorCode, revision, created_at AS createdAt,
        updated_at AS updatedAt, accepted_at AS acceptedAt, delivered_at AS deliveredAt,
        service_day_date_snapshot AS serviceDayDate,
        (SELECT attempt_kind FROM rms_notification_attempts attempt
          WHERE attempt.outbox_id = rms_notification_outbox.id ORDER BY attempt_number DESC LIMIT 1) AS deliveryMode
      FROM rms_notification_outbox WHERE is_synthetic = 1
      ORDER BY created_at DESC, id LIMIT 100`).all<Record<string, unknown>>();
    const lineConfig = await lineDeliveryConfiguration(context.env, access.db);
    context.header("Cache-Control", "no-store");
    return context.json(RmsNotificationQueueSchema.parse({
      items: result.results.map((row) => ({ ...row, nextAttemptAt: row.nextAttemptAt ?? null,
        billReference: row.billReference ?? null, serviceDayDate: row.serviceDayDate ?? null,
        errorCode: row.errorCode ?? null, acceptedAt: row.acceptedAt ?? null, deliveredAt: row.deliveredAt ?? null,
        deliveryMode: row.deliveryMode ?? null,
        attempts: Number(row.attempts), maxAttempts: Number(row.maxAttempts), revision: Number(row.revision) })),
      synthetic: true, externalDeliveryEnabled: lineConfig !== null,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The local notification outbox is unavailable.", 503);
  }
});

rmsNotificationApi.post("/admin/rms-notifications/:id/process", async (context) => {
  const access = await authorize(context, true);
  if (access instanceof Response) return access;
  const requestKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(requestKey)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The notification update is too large.", 413);
  if (body.kind !== "valid") return apiFailure(context, "INVALID_REQUEST", "Check the notification update.", 400);
  const parsed = RmsNotificationProcessInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid synthetic delivery outcome and current revision.", 422);

  const id = context.req.param("id");
  const requestHash = await hashRequest(id, parsed.data);
  const replay = await findReplay(access.db, id, requestKey, requestHash, "synthetic");
  if (replay?.kind === "conflict") return apiFailure(context, "CONFLICT", "This retry key was already used for a different notification outcome.", 409);
  if (replay?.kind === "replay") {
    context.header("Cache-Control", "no-store");
    return context.json(replay.result);
  }

  const current = await access.db.prepare(`SELECT id, state, attempt_count AS attempts,
      max_attempts AS maxAttempts, next_attempt_at AS nextAttemptAt, revision,
      (SELECT attempt_kind FROM rms_notification_attempts attempt
        WHERE attempt.outbox_id = rms_notification_outbox.id ORDER BY attempt_number DESC LIMIT 1) AS deliveryMode
    FROM rms_notification_outbox WHERE id = ? AND is_synthetic = 1 LIMIT 1`)
    .bind(id).first<OutboxCurrent & { deliveryMode: "synthetic" | "provider" | null }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The notification record was not found.", 404);
  if (current.revision !== parsed.data.expectedRevision || !["pending", "retry"].includes(current.state)
    || current.deliveryMode === "provider" || current.attempts >= current.maxAttempts
    || (current.nextAttemptAt && current.nextAttemptAt > new Date().toISOString())) {
    return apiFailure(context, "CONFLICT", "The notification changed or is not ready for a bounded synthetic attempt.", 409);
  }

  const attemptNumber = current.attempts + 1;
  const state = resolveSyntheticState(parsed.data.syntheticOutcome, attemptNumber, current.maxAttempts);
  const now = new Date().toISOString();
  const nextAttemptAt = state.state === "retry" ? now : null;
  try {
    const result = await access.db.batch([
      access.db.prepare(`UPDATE rms_notification_outbox SET state = ?, attempt_count = ?, next_attempt_at = ?,
          last_error_code = ?, updated_at = ?, delivered_at = ?, revision = revision + 1
        WHERE id = ? AND is_synthetic = 1 AND state = ? AND revision = ? AND attempt_count = ?
          AND attempt_count < max_attempts AND (next_attempt_at IS NULL OR next_attempt_at <= ?)`)
        .bind(state.state, attemptNumber, nextAttemptAt, state.errorCode, now,
          state.state === "delivered" ? now : null, id, current.state, parsed.data.expectedRevision, current.attempts, now),
      access.db.prepare(`INSERT INTO rms_notification_attempts
        (id, outbox_id, attempt_number, idempotency_key, request_hash, attempt_kind, outcome, result_state, error_code,
         provider_request_id, started_at, finished_at, result_revision)
        SELECT ?, id, ?, ?, ?, 'synthetic', ?, ?, ?, NULL, ?, ?, revision FROM rms_notification_outbox
        WHERE id = ? AND revision = ? AND attempt_count = ? AND state = ?`)
        .bind(crypto.randomUUID(), attemptNumber, requestKey, requestHash, parsed.data.syntheticOutcome,
          state.state, state.errorCode, now, now, id, parsed.data.expectedRevision + 1, attemptNumber, state.state),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'rms.notification.synthetic_attempt', 'rms_notification', ?, ?, ?, json_object('attempt', ?, 'outcome', ?, 'state', ?)
        WHERE EXISTS (SELECT 1 FROM rms_notification_attempts WHERE outbox_id = ? AND idempotency_key = ? AND request_hash = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
          attemptNumber, parsed.data.syntheticOutcome, state.state, id, requestKey, requestHash),
    ]);
    if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
      const raced = await findReplay(access.db, id, requestKey, requestHash, "synthetic");
      if (raced?.kind === "conflict") return apiFailure(context, "CONFLICT", "This retry key was already used for a different notification outcome.", 409);
      if (raced?.kind === "replay") {
        context.header("Cache-Control", "no-store");
        return context.json(raced.result);
      }
      return apiFailure(context, "CONFLICT", "The notification changed during its synthetic attempt.", 409);
    }
  } catch {
    const raced = await findReplay(access.db, id, requestKey, requestHash, "synthetic");
    if (raced?.kind === "conflict") return apiFailure(context, "CONFLICT", "This retry key was already used for a different notification outcome.", 409);
    if (raced?.kind === "replay") {
      context.header("Cache-Control", "no-store");
      return context.json(raced.result);
    }
    return apiFailure(context, "CONFLICT", "The notification changed during its synthetic attempt.", 409);
  }

  context.header("Cache-Control", "no-store");
  return context.json(RmsNotificationProcessResultSchema.parse({
    id, state: state.state, attempts: attemptNumber, revision: current.revision + 1, created: true, synthetic: true,
  }));
});

rmsNotificationApi.post("/admin/rms-notifications/:id/deliver", async (context) => {
  const access = await authorize(context, true);
  if (access instanceof Response) return access;
  const requestKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(requestKey)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The notification update is too large.", 413);
  if (body.kind !== "valid") return apiFailure(context, "INVALID_REQUEST", "Check the notification update.", 400);
  const parsed = RmsNotificationDeliveryInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Provide the current notification revision.", 422);

  const id = context.req.param("id");
  const requestHash = await hashDeliveryRequest(id, parsed.data.expectedRevision);
  const replay = await findReplay(access.db, id, requestKey, requestHash, "provider");
  if (replay?.kind === "conflict") return apiFailure(context, "CONFLICT", "This retry key was already used for a different notification operation.", 409);
  if (replay?.kind === "replay") {
    context.header("Cache-Control", "no-store");
    return context.json(RmsNotificationDeliveryResultSchema.parse(replay.result));
  }

  const current = await access.db.prepare(`SELECT id, event_type AS eventType,
      bill_reference_snapshot AS billReference, evidence_id AS evidenceId, payload_json AS payloadJson,
      state, attempt_count AS attempts,
      max_attempts AS maxAttempts, next_attempt_at AS nextAttemptAt, revision,
      (SELECT attempt_kind FROM rms_notification_attempts attempt
        WHERE attempt.outbox_id = rms_notification_outbox.id ORDER BY attempt_number DESC LIMIT 1) AS deliveryMode
    FROM rms_notification_outbox WHERE id = ? AND is_synthetic = 1 LIMIT 1`)
    .bind(id).first<OutboxCurrent & { eventType: string; billReference: string | null; evidenceId: string | null; payloadJson: string; deliveryMode: "synthetic" | "provider" | null }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The notification record was not found.", 404);
  if (current.revision !== parsed.data.expectedRevision || !["pending", "retry"].includes(current.state)
    || current.deliveryMode === "synthetic" || current.attempts >= current.maxAttempts
    || (current.nextAttemptAt && current.nextAttemptAt > new Date().toISOString())) {
    return apiFailure(context, "CONFLICT", "The notification changed or is not ready for a bounded provider attempt.", 409);
  }

  const lineConfig = await lineDeliveryConfiguration(context.env, access.db);
  if (!lineConfig) return apiFailure(context, "FORBIDDEN", "LINE delivery is disabled for this local workspace.", 403);
  const evidenceUrl = paymentEvidenceUrl(lineConfig.applicationBaseUrl, current.evidenceId);
  if (current.evidenceId && !evidenceUrl) {
    return apiFailure(context, "FORBIDDEN", "A secure evidence URL is required before this notification can be sent.", 403);
  }
  const retryKey = stableLineRetryKey(id);
  if (!retryKey) return apiFailure(context, "SERVICE_UNAVAILABLE", "The notification identifier cannot be used for a safe provider retry.", 503);

  const attemptNumber = current.attempts + 1;
  const now = new Date();
  const startedAt = now.toISOString();
  let outcome: "accepted" | "transient_failure" | "permanent_failure";
  let providerRequestId: string | null = null;
  let failureCode: ProviderErrorCode | null = null;
  try {
    const submission = await createLineAdapter({
      deliveryEnabled: lineConfig.deliveryEnabled,
      channelAccessToken: lineConfig.channelAccessToken,
    }).sendText({ retryKey, recipientId: lineConfig.recipientId,
      text: lineMessage(current.eventType, current.billReference, evidenceUrl, current.payloadJson) });
    outcome = submission.accepted ? "accepted" : "permanent_failure";
    providerRequestId = safeProviderRequestId(submission.providerRequestId);
    if (!submission.accepted) failureCode = "provider_request_rejected";
  } catch (error) {
    const mapped = mapProviderError(error);
    outcome = mapped.retryable ? "transient_failure" : "permanent_failure";
    failureCode = mapped.code;
  }

  const state = resolveProviderState(outcome, failureCode, attemptNumber, current.maxAttempts);
  const finishedAt = new Date().toISOString();
  const nextAttemptAt = state.state === "retry" ? new Date(now.getTime() + Math.min(15, attemptNumber * 5) * 60_000).toISOString() : null;
  try {
    const result = await access.db.batch([
      access.db.prepare(`UPDATE rms_notification_outbox SET state = ?, attempt_count = ?, next_attempt_at = ?,
          last_error_code = ?, updated_at = ?, accepted_at = ?, delivered_at = NULL, revision = revision + 1
        WHERE id = ? AND is_synthetic = 1 AND state = ? AND revision = ? AND attempt_count = ?
          AND attempt_count < max_attempts AND (next_attempt_at IS NULL OR next_attempt_at <= ?)`)
        .bind(state.state, attemptNumber, nextAttemptAt, state.errorCode, finishedAt,
          state.state === "accepted" ? finishedAt : null, id, current.state, parsed.data.expectedRevision, current.attempts, finishedAt),
      access.db.prepare(`INSERT INTO rms_notification_attempts
        (id, outbox_id, attempt_number, idempotency_key, request_hash, attempt_kind, outcome, result_state, error_code,
         provider_request_id, started_at, finished_at, result_revision)
        SELECT ?, id, ?, ?, ?, 'provider', ?, ?, ?, ?, ?, ?, revision FROM rms_notification_outbox
        WHERE id = ? AND revision = ? AND attempt_count = ? AND state = ?`)
        .bind(crypto.randomUUID(), attemptNumber, requestKey, requestHash, outcome, state.state, state.errorCode,
          providerRequestId, startedAt, finishedAt, id, parsed.data.expectedRevision + 1, attemptNumber, state.state),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'rms.notification.provider_attempt', 'rms_notification', ?, ?, ?, json_object('attempt', ?, 'outcome', ?, 'state', ?)
        WHERE EXISTS (SELECT 1 FROM rms_notification_attempts WHERE outbox_id = ? AND idempotency_key = ? AND request_hash = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), finishedAt,
          attemptNumber, outcome, state.state, id, requestKey, requestHash),
    ]);
    if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
      const raced = await findReplay(access.db, id, requestKey, requestHash, "provider");
      if (raced?.kind === "conflict") return apiFailure(context, "CONFLICT", "This retry key was already used for a different notification operation.", 409);
      if (raced?.kind === "replay") {
        context.header("Cache-Control", "no-store");
        return context.json(RmsNotificationDeliveryResultSchema.parse(raced.result));
      }
      return apiFailure(context, "CONFLICT", "The notification changed during its provider attempt.", 409);
    }
  } catch {
    const raced = await findReplay(access.db, id, requestKey, requestHash, "provider");
    if (raced?.kind === "conflict") return apiFailure(context, "CONFLICT", "This retry key was already used for a different notification operation.", 409);
    if (raced?.kind === "replay") {
      context.header("Cache-Control", "no-store");
      return context.json(RmsNotificationDeliveryResultSchema.parse(raced.result));
    }
    return apiFailure(context, "CONFLICT", "The notification changed during its provider attempt.", 409);
  }

  context.header("Cache-Control", "no-store");
  return context.json(RmsNotificationDeliveryResultSchema.parse({
    id, state: state.state, attempts: attemptNumber, revision: current.revision + 1, created: true, synthetic: false,
  }));
});

export function resolveSyntheticState(outcome: RmsNotificationProcessInput["syntheticOutcome"], attempt: number, limit = maxAttempts) {
  if (outcome === "delivered") return { state: "delivered" as const, errorCode: null };
  if (outcome === "permanent_failure") return { state: "failed" as const, errorCode: "synthetic_permanent_failure" as const };
  if (attempt >= limit) return { state: "failed" as const, errorCode: "synthetic_retry_exhausted" as const };
  return { state: "retry" as const, errorCode: "synthetic_transient_failure" as const };
}

export function resolveProviderState(outcome: ProviderOutcome, errorCode: ProviderErrorCode | null, attempt: number, limit = maxAttempts) {
  if (outcome === "accepted") return { state: "accepted" as const, errorCode: null };
  if (outcome === "permanent_failure") return { state: "failed" as const, errorCode: errorCode ?? "provider_request_rejected" as const };
  if (attempt >= limit) return { state: "failed" as const, errorCode: "provider_retry_exhausted" as const };
  return { state: "retry" as const, errorCode: errorCode ?? "provider_transport_failed" as const };
}

async function authorize(context: RequestContext, mutation = false) {
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The local synthetic notification workspace is unavailable.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local operations workspace.", 401);
  if ((actor.user.role !== "owner" && actor.user.role !== "manager") || !hasCapability(actor, "rms:notifications:manage")) {
    return apiFailure(context, "FORBIDDEN", "This account cannot manage RMS notifications.", 403);
  }
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return { actor, db: context.env.DB };
}

async function findReplay(db: D1Database, id: string, key: string, requestHash: string, kind: "synthetic" | "provider") {
  const attempt = await db.prepare(`SELECT request_hash AS requestHash,
      attempt_kind AS attemptKind, result_state AS state, attempt_number AS attempts, result_revision AS revision
    FROM rms_notification_attempts WHERE outbox_id = ? AND idempotency_key = ? LIMIT 1`)
    .bind(id, key).first<ReplayRow>();
  if (!attempt) return null;
  if (attempt.requestHash !== requestHash || attempt.attemptKind !== kind) return { kind: "conflict" as const };
  return { kind: "replay" as const, result: RmsNotificationProcessResultSchema.parse({ id,
    state: attempt.state, attempts: attempt.attempts, revision: attempt.revision, created: false, synthetic: kind === "synthetic" }) };
}

async function hashRequest(id: string, input: RmsNotificationProcessInput) {
  const bytes = new TextEncoder().encode(JSON.stringify({ id, expectedRevision: input.expectedRevision, syntheticOutcome: input.syntheticOutcome }));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashDeliveryRequest(id: string, expectedRevision: number) {
  const bytes = new TextEncoder().encode(JSON.stringify({ id, expectedRevision, delivery: "provider" }));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function lineDeliveryConfiguration(env: Env, db: D1Database) {
  const runtime = env as Env & { LINE_DELIVERY_ENABLED?: string; LINE_CHANNEL_ACCESS_TOKEN?: string; LINE_RECIPIENT_ID?: string; NONNA_APPLICATION_BASE_URL?: string };
  if (runtime.APP_ENV !== "development" || String(runtime.LINE_DELIVERY_ENABLED) !== "true"
    || !runtime.LINE_CHANNEL_ACCESS_TOKEN?.trim() || !runtime.LINE_RECIPIENT_ID?.trim()) return null;
  try {
    const row = await db.prepare(`SELECT value_json AS valueJson FROM settings_revisions
      WHERE setting_key = 'restaurant_profile' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
      .first<{ valueJson: string }>();
    if (!row) return null;
    const settings = RestaurantSettingsSchema.safeParse(JSON.parse(row.valueJson));
    if (!settings.success || !settings.data.lineNotificationsEnabled) return null;
  } catch {
    return null;
  }
  return { deliveryEnabled: runtime.LINE_DELIVERY_ENABLED, channelAccessToken: runtime.LINE_CHANNEL_ACCESS_TOKEN,
    recipientId: runtime.LINE_RECIPIENT_ID, applicationBaseUrl: runtime.NONNA_APPLICATION_BASE_URL };
}

function stableLineRetryKey(outboxId: string) {
  const hex = outboxId.toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(hex)) return null;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function lineMessage(eventType: string, billReference: string | null, evidenceUrl: string | null, payloadJson: string) {
  if (eventType === "service_day_summary") {
    let payload: unknown;
    try { payload = JSON.parse(payloadJson); }
    catch { throw new ProviderAdapterError("invalid_message"); }
    const summary = RmsNotificationServiceDaySummaryPayloadSchema.safeParse(payload);
    if (!summary.success) throw new ProviderAdapterError("invalid_message");
    const value = summary.data;
    return `สรุปวันบริการ ${value.businessDate} · ยืนยัน ${value.verifiedPayments} รายการ · ยอดชำระ ${value.settledRevenueSatang} สตางค์ · รับสด ${value.cashReceivedSatang} สตางค์ · เงินทอน ${value.cashChangeSatang} สตางค์ · เงินสดสุทธิ ${value.cashSettledSatang} สตางค์ · โอน ${value.bankTransferSettledSatang} สตางค์ · ทิป ${value.tipSatang} สตางค์ · คืนเงิน ${value.refundSatang} สตางค์ · คืนทิป ${value.refundedTipSatang} สตางค์ · กู้คืน ${value.recoveredPayments} รายการ`;
  }
  const summary = eventType === "payment_evidence_uploaded" ? "มีหลักฐานการชำระเงินใหม่"
    : eventType === "payment_verified" ? "ตรวจสอบการชำระเงินแล้ว"
      : "ปฏิเสธหลักฐานการชำระเงิน";
  if (!billReference) throw new ProviderAdapterError("invalid_message");
  const safeReference = billReference.trim().replace(/\s+/g, " ").slice(0, 80);
  return `${summary} · ${safeReference}${evidenceUrl ? `\nหลักฐาน: ${evidenceUrl}` : ""}`;
}

function httpsApplicationOrigin(value: string | undefined) {
  if (!value?.trim() || value.length > 300) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function paymentEvidenceUrl(applicationBaseUrl: string | undefined, evidenceId: string | null) {
  const origin = httpsApplicationOrigin(applicationBaseUrl);
  if (!origin || !evidenceId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(evidenceId)) return null;
  return `${origin}/api/v1/staff/payment-evidence/${evidenceId}/file`;
}

function safeProviderRequestId(value: string | undefined) {
  return value && /^[A-Za-z0-9._:-]{1,200}$/.test(value) ? value : null;
}

function mapProviderError(error: unknown): { code: ProviderErrorCode; retryable: boolean } {
  if (!(error instanceof ProviderAdapterError)) return { code: "provider_transport_failed", retryable: true };
  if (error.code === "invalid_message") return { code: "provider_invalid_message", retryable: false };
  if (error.code === "provider_transport_failed") return { code: "provider_transport_failed", retryable: true };
  if (error.code === "provider_request_rejected") return { code: "provider_request_rejected", retryable: error.retryable };
  return { code: "provider_request_rejected", retryable: false };
}

type ProviderErrorCode = "provider_transport_failed" | "provider_request_rejected" | "provider_invalid_message" | "provider_retry_exhausted";
type ProviderOutcome = "accepted" | "transient_failure" | "permanent_failure";
type OutboxCurrent = { id: string; state: string; attempts: number; maxAttempts: number; nextAttemptAt: string | null; revision: number };
type ReplayRow = { requestHash: string; attemptKind: "synthetic" | "provider"; state: "retry" | "accepted" | "delivered" | "failed"; attempts: number; revision: number };
