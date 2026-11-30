import { Hono } from "hono";
import {
  RmsNotificationProcessInputSchema,
  RmsNotificationProcessResultSchema,
  RmsNotificationQueueSchema,
  type RmsNotificationProcessInput,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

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
        updated_at AS updatedAt, delivered_at AS deliveredAt
      FROM rms_notification_outbox WHERE is_synthetic = 1
      ORDER BY created_at DESC, id LIMIT 100`).all<Record<string, unknown>>();
    context.header("Cache-Control", "no-store");
    return context.json(RmsNotificationQueueSchema.parse({
      items: result.results.map((row) => ({ ...row, nextAttemptAt: row.nextAttemptAt ?? null,
        errorCode: row.errorCode ?? null, deliveredAt: row.deliveredAt ?? null,
        attempts: Number(row.attempts), maxAttempts: Number(row.maxAttempts), revision: Number(row.revision) })),
      synthetic: true, externalDeliveryEnabled: false,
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
  const replay = await findReplay(access.db, id, requestKey, requestHash);
  if (replay?.kind === "conflict") return apiFailure(context, "CONFLICT", "This retry key was already used for a different notification outcome.", 409);
  if (replay?.kind === "replay") {
    context.header("Cache-Control", "no-store");
    return context.json(replay.result);
  }

  const current = await access.db.prepare(`SELECT id, state, attempt_count AS attempts,
      max_attempts AS maxAttempts, next_attempt_at AS nextAttemptAt, revision
    FROM rms_notification_outbox WHERE id = ? AND is_synthetic = 1 LIMIT 1`)
    .bind(id).first<OutboxCurrent>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The notification record was not found.", 404);
  if (current.revision !== parsed.data.expectedRevision || !["pending", "retry"].includes(current.state)
    || current.attempts >= current.maxAttempts || (current.nextAttemptAt && current.nextAttemptAt > new Date().toISOString())) {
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
        (id, outbox_id, attempt_number, idempotency_key, request_hash, synthetic_outcome, result_state, error_code,
         started_at, finished_at, result_revision)
        SELECT ?, id, ?, ?, ?, ?, ?, ?, ?, ?, revision FROM rms_notification_outbox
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
      const raced = await findReplay(access.db, id, requestKey, requestHash);
      if (raced?.kind === "conflict") return apiFailure(context, "CONFLICT", "This retry key was already used for a different notification outcome.", 409);
      if (raced?.kind === "replay") {
        context.header("Cache-Control", "no-store");
        return context.json(raced.result);
      }
      return apiFailure(context, "CONFLICT", "The notification changed during its synthetic attempt.", 409);
    }
  } catch {
    const raced = await findReplay(access.db, id, requestKey, requestHash);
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

export function resolveSyntheticState(outcome: RmsNotificationProcessInput["syntheticOutcome"], attempt: number, limit = maxAttempts) {
  if (outcome === "delivered") return { state: "delivered" as const, errorCode: null };
  if (outcome === "permanent_failure") return { state: "failed" as const, errorCode: "synthetic_permanent_failure" as const };
  if (attempt >= limit) return { state: "failed" as const, errorCode: "synthetic_retry_exhausted" as const };
  return { state: "retry" as const, errorCode: "synthetic_transient_failure" as const };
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

async function findReplay(db: D1Database, id: string, key: string, requestHash: string) {
  const attempt = await db.prepare(`SELECT request_hash AS requestHash,
      result_state AS state, attempt_number AS attempts, result_revision AS revision
    FROM rms_notification_attempts WHERE outbox_id = ? AND idempotency_key = ? LIMIT 1`)
    .bind(id, key).first<ReplayRow>();
  if (!attempt) return null;
  if (attempt.requestHash !== requestHash) return { kind: "conflict" as const };
  return { kind: "replay" as const, result: RmsNotificationProcessResultSchema.parse({ id,
    state: attempt.state, attempts: attempt.attempts, revision: attempt.revision, created: false, synthetic: true }) };
}

async function hashRequest(id: string, input: RmsNotificationProcessInput) {
  const bytes = new TextEncoder().encode(JSON.stringify({ id, expectedRevision: input.expectedRevision, syntheticOutcome: input.syntheticOutcome }));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

type OutboxCurrent = { id: string; state: string; attempts: number; maxAttempts: number; nextAttemptAt: string | null; revision: number };
type ReplayRow = { requestHash: string; state: "retry" | "delivered" | "failed"; attempts: number; revision: number };
