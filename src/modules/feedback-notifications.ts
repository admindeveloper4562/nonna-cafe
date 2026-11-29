import { Hono } from "hono";
import {
  AdminFeedbackListSchema,
  AdminFeedbackSummarySchema,
  FeedbackModerationInputSchema,
  FeedbackReceiptSchema,
  FeedbackSubmissionSchema,
  NotificationProcessInputSchema,
  NotificationProcessResultSchema,
  NotificationQueueSchema,
  NotificationRetryInputSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";

export const feedbackNotificationApi = new Hono<RequestEnvironment>();
const feedbackNotice = "synthetic-feedback-v1";
const maxFeedbackBody = 4096;
const maxDeliveryAttempts = 4;

feedbackNotificationApi.post("/feedback", async (context) => {
  const db = localDatabase(context);
  if (db instanceof Response) return db;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send feedback as JSON.", 415);
  if (context.req.header("origin") && context.req.header("origin") !== new URL(context.req.url).origin) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) return apiFailure(context, "INVALID_REQUEST", "A request key is required for safe retry.", 400);
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The feedback is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The feedback is not valid JSON.", 400);
  const parsed = FeedbackSubmissionSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the feedback and privacy notice.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "feedback", [issue.message]])));
  const input = parsed.data;
  if (input.noticeVersion !== feedbackNotice) return apiFailure(context, "INVALID_REQUEST", "Review the current privacy notice before submitting.", 422);
  const keyHash = await hash(key);
  const payloadHash = await hash(JSON.stringify(input));
  const prior = await db.prepare(`SELECT idempotency.payload_hash AS payloadHash, feedback.public_reference AS reference,
      feedback.created_at AS createdAt
    FROM feedback_idempotency idempotency JOIN customer_feedback feedback ON feedback.id = idempotency.feedback_id
    WHERE idempotency.idempotency_key_hash = ?`).bind(keyHash).first<{ payloadHash: string; reference: string; createdAt: string }>();
  if (prior) {
    if (prior.payloadHash !== payloadHash) return apiFailure(context, "CONFLICT", "This request key was already used for different feedback.", 409);
    context.header("Cache-Control", "no-store");
    return context.json(FeedbackReceiptSchema.parse({ reference: prior.reference, createdAt: prior.createdAt, synthetic: true }));
  }

  const now = new Date();
  const createdAt = now.toISOString();
  const fingerprint = await hash(`${context.env.RESERVATION_TOKEN_SECRET ?? "local-only"}:${context.req.header("cf-connecting-ip") ?? "local-development"}`);
  const limit = await db.prepare(`INSERT INTO feedback_rate_limits (identifier_hash, window_started_at, attempts)
    VALUES (?, ?, 1)
    ON CONFLICT (identifier_hash) DO UPDATE SET
      window_started_at = CASE WHEN feedback_rate_limits.window_started_at < ? THEN excluded.window_started_at ELSE feedback_rate_limits.window_started_at END,
      attempts = CASE WHEN feedback_rate_limits.window_started_at < ? THEN 1 ELSE feedback_rate_limits.attempts + 1 END
    WHERE feedback_rate_limits.window_started_at < ? OR feedback_rate_limits.attempts < 3`)
    .bind(fingerprint, createdAt, new Date(now.getTime() - 15 * 60_000).toISOString(), new Date(now.getTime() - 15 * 60_000).toISOString(), new Date(now.getTime() - 15 * 60_000).toISOString()).run();
  if (limit.meta.changes !== 1) return apiFailure(context, "RATE_LIMITED", "Too many feedback submissions. Try again later.", 429);

  const id = crypto.randomUUID();
  const reference = `FB-${crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60_000).toISOString();
  try {
    await db.batch([
      db.prepare(`INSERT INTO customer_feedback (id, public_reference, locale, overall_rating, food_rating, service_rating,
        atmosphere_rating, comment, notice_version, moderation_state, revision, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1, 1, ?, ?)`)
        .bind(id, reference, input.locale, input.overallRating, input.foodRating, input.serviceRating, input.atmosphereRating,
          input.comment, input.noticeVersion, createdAt, createdAt),
      db.prepare("INSERT INTO feedback_idempotency (idempotency_key_hash, payload_hash, feedback_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
        .bind(keyHash, payloadHash, id, createdAt, expiresAt),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, NULL, 'feedback.submitted', 'feedback', ?, ?, ?, '{"synthetic":true}')`)
        .bind(crypto.randomUUID(), id, context.get("requestId"), createdAt),
    ]);
  } catch {
    return apiFailure(context, "CONFLICT", "Feedback was already submitted. Check the receipt or retry with the same request key.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(FeedbackReceiptSchema.parse({ reference, createdAt, synthetic: true }), 201);
});

feedbackNotificationApi.get("/admin/feedback/summary", async (context) => {
  const actor = await authorize(context, "feedback:aggregate");
  if (actor instanceof Response) return actor;
  const filter = dateFilter(context);
  if (filter instanceof Response) return filter;
  const where = "(? IS NULL OR created_at >= ?) AND (? IS NULL OR created_at <= ?)";
  const [totals, byRating] = await Promise.all([
    context.env.DB!.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(is_synthetic), 0) AS synthetic,
        AVG(overall_rating) AS averageOverall, AVG(food_rating) AS averageFood,
        AVG(service_rating) AS averageService, AVG(atmosphere_rating) AS averageAtmosphere
      FROM customer_feedback WHERE ${where}`).bind(filter.start, filter.start, filter.end, filter.end).first<Record<string, number | null>>(),
    context.env.DB!.prepare(`SELECT overall_rating AS rating, COUNT(*) AS count FROM customer_feedback
      WHERE ${where} GROUP BY overall_rating ORDER BY overall_rating`).bind(filter.start, filter.start, filter.end, filter.end).all<{ rating: number; count: number }>(),
  ]);
  const histogram = new Map((byRating.results ?? []).map((item) => [item.rating, item.count]));
  context.header("Cache-Control", "no-store");
  return context.json(AdminFeedbackSummarySchema.parse({
    total: totals?.total ?? 0, synthetic: totals?.synthetic ?? 0,
    averageOverall: roundAverage(totals?.averageOverall), averageFood: roundAverage(totals?.averageFood),
    averageService: roundAverage(totals?.averageService), averageAtmosphere: roundAverage(totals?.averageAtmosphere),
    byRating: [1, 2, 3, 4, 5].map((rating) => ({ rating, count: histogram.get(rating) ?? 0 })), window: filter,
  }));
});

feedbackNotificationApi.get("/admin/feedback", async (context) => {
  const actor = await authorize(context, "feedback:read");
  if (actor instanceof Response) return actor;
  const filter = dateFilter(context);
  if (filter instanceof Response) return filter;
  const state = context.req.query("state") ?? "pending";
  if (!(["pending", "reviewed", "spam", "archived", "all"] as const).includes(state as "pending")) return apiFailure(context, "INVALID_REQUEST", "The feedback state filter is invalid.", 400);
  const where = `(? = 'all' OR moderation_state = ?) AND (? IS NULL OR substr(created_at, 1, 10) >= ?) AND (? IS NULL OR substr(created_at, 1, 10) <= ?)`;
  const [rows, count] = await Promise.all([
    context.env.DB!.prepare(`SELECT id, public_reference AS reference, locale, overall_rating AS overallRating,
        food_rating AS foodRating, service_rating AS serviceRating, atmosphere_rating AS atmosphereRating,
        comment, moderation_state AS moderationState, revision, is_synthetic AS synthetic, created_at AS createdAt
      FROM customer_feedback WHERE ${where} ORDER BY created_at DESC LIMIT 100`)
      .bind(state, state, filter.start, filter.start, filter.end, filter.end).all<Record<string, unknown>>(),
    context.env.DB!.prepare(`SELECT COUNT(*) AS total FROM customer_feedback WHERE ${where}`)
      .bind(state, state, filter.start, filter.start, filter.end, filter.end).first<{ total: number }>(),
  ]);
  context.header("Cache-Control", "no-store");
  return context.json(AdminFeedbackListSchema.parse({ entries: rows.results.map((row) => ({
    ...row, foodRating: row.foodRating ?? null, serviceRating: row.serviceRating ?? null,
    atmosphereRating: row.atmosphereRating ?? null, comment: row.comment ?? null,
    synthetic: Boolean(row.synthetic),
  })), total: count?.total ?? 0 }));
});

feedbackNotificationApi.post("/admin/feedback/:id/moderation", async (context) => {
  const actor = await authorize(context, "feedback:moderate", true);
  if (actor instanceof Response) return actor;
  const body = await readLimitedJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the moderation request.", body.kind === "too-large" ? 413 : 400);
  const parsed = FeedbackModerationInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the moderation state and revision.", 422);
  const { expectedRevision, state } = parsed.data;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const allowed = state === "reviewed" ? ["pending"] : ["pending", "reviewed", "spam"];
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE customer_feedback SET moderation_state = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND is_synthetic = 1 AND moderation_state IN (?, ?, ?)`)
        .bind(state, now, id, expectedRevision, allowed[0], allowed[1] ?? allowed[0], allowed[2] ?? allowed[0]),
      context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'feedback.moderated', 'feedback', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM customer_feedback WHERE id = ? AND revision = ? AND moderation_state = ?)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now, JSON.stringify({ state, revision: expectedRevision + 1 }), id, expectedRevision + 1, state),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Feedback changed or cannot make that moderation transition.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "Feedback changed or cannot make that moderation transition.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: expectedRevision + 1, state });
});

feedbackNotificationApi.get("/admin/feedback/export", async (context) => {
  const actor = await authorize(context, "feedback:export");
  if (actor instanceof Response) return actor;
  const filter = dateFilter(context);
  if (filter instanceof Response) return filter;
  const result = await context.env.DB!.prepare(`SELECT public_reference, created_at, locale, overall_rating,
      food_rating, service_rating, atmosphere_rating, moderation_state, comment, is_synthetic
    FROM customer_feedback WHERE (? IS NULL OR created_at >= ?) AND (? IS NULL OR created_at <= ?)
    ORDER BY created_at DESC LIMIT 500`).bind(filter.start, filter.start, filter.end, filter.end).all<Record<string, string | number | null>>();
  const rows = [
    ["reference", "created_at_utc", "locale", "overall_rating", "food_rating", "service_rating", "atmosphere_rating", "moderation_state", "comment", "synthetic"],
    ...(result.results ?? []).map((row) => [row.public_reference, row.created_at, row.locale, row.overall_rating,
      row.food_rating, row.service_rating, row.atmosphere_rating, row.moderation_state, row.comment, row.is_synthetic]),
  ];
  context.header("Cache-Control", "no-store");
  context.header("Content-Disposition", "attachment; filename=nonna-feedback.csv");
  context.header("X-Content-Type-Options", "nosniff");
  return context.body(rows.map((row) => row.map(csvCell).join(",")).join("\r\n"), 200, { "Content-Type": "text/csv; charset=utf-8" });
});

feedbackNotificationApi.get("/admin/notifications", async (context) => {
  const actor = await authorize(context, "notifications:write");
  if (actor instanceof Response) return actor;
  const [totals, rows] = await Promise.all([
    context.env.DB!.prepare(`SELECT outbox.state AS state, COUNT(*) AS count FROM notification_outbox outbox
      JOIN reservation_requests request ON request.id = outbox.reservation_id WHERE request.is_synthetic = 1
      AND outbox.state IN ('pending', 'sending', 'retry', 'failed', 'delivered') GROUP BY outbox.state`).all<{ state: string; count: number }>(),
    context.env.DB!.prepare(`SELECT outbox.id, request.public_reference AS reference, outbox.event_type AS eventType,
        outbox.state, outbox.attempts, outbox.last_error_code AS errorCode, outbox.updated_at AS updatedAt
      FROM notification_outbox outbox JOIN reservation_requests request ON request.id = outbox.reservation_id
      WHERE request.is_synthetic = 1 AND outbox.state IN ('pending', 'sending', 'retry', 'failed', 'delivered')
      ORDER BY outbox.updated_at DESC LIMIT 50`).all<Record<string, unknown>>(),
  ]);
  const count = new Map(totals.results.map((row) => [row.state, row.count]));
  context.header("Cache-Control", "no-store");
  return context.json(NotificationQueueSchema.parse({
    totals: { pending: count.get("pending") ?? 0, retry: count.get("retry") ?? 0, sending: count.get("sending") ?? 0, failed: count.get("failed") ?? 0, delivered: count.get("delivered") ?? 0 },
    items: rows.results.map((row) => ({ ...row, errorCode: row.errorCode ?? null })), synthetic: true,
  }));
});

feedbackNotificationApi.post("/admin/notifications/process", async (context) => {
  const actor = await authorize(context, "notifications:write", true);
  if (actor instanceof Response) return actor;
  const body = await readLimitedJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the notification processor request.", body.kind === "too-large" ? 413 : 400);
  const parsed = NotificationProcessInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the notification processor request.", 422);
  const outcome = parsed.data.syntheticOutcome;
  const now = new Date().toISOString();
  await context.env.DB!.batch([
    context.env.DB!.prepare(`UPDATE notification_attempts SET state = 'retry', error_code = 'synthetic_lease_expired', finished_at = ?
      WHERE state = 'sending' AND EXISTS (SELECT 1 FROM notification_outbox outbox JOIN reservation_requests request
        ON request.id = outbox.reservation_id WHERE outbox.id = notification_attempts.outbox_id AND request.is_synthetic = 1
        AND outbox.state = 'sending' AND outbox.lease_until <= ? AND outbox.attempts = notification_attempts.attempt_number
        AND outbox.attempts < ?)`)
      .bind(now, now, maxDeliveryAttempts),
    context.env.DB!.prepare(`UPDATE notification_outbox SET state = CASE WHEN attempts >= ? THEN 'failed' ELSE 'retry' END,
      next_attempt_at = ?, lease_until = NULL, last_error_code = 'synthetic_lease_expired', updated_at = ?
      WHERE state = 'sending' AND lease_until <= ? AND channel = 'synthetic' AND attempts > 0
        AND EXISTS (SELECT 1 FROM reservation_requests WHERE id = notification_outbox.reservation_id AND is_synthetic = 1)`)
      .bind(maxDeliveryAttempts, now, now, now),
    context.env.DB!.prepare(`INSERT OR IGNORE INTO notification_provider_events (id, outbox_id, event_key, event_type, occurred_at, details_json)
      SELECT ?, outbox.id, outbox.id || ':' || outbox.attempts || ':lease-expired',
        CASE WHEN outbox.attempts >= ? THEN 'failed' ELSE 'retry_scheduled' END, ?, '{"code":"synthetic_lease_expired"}'
      FROM notification_outbox outbox JOIN reservation_requests request ON request.id = outbox.reservation_id
      WHERE outbox.updated_at = ? AND outbox.last_error_code = 'synthetic_lease_expired' AND request.is_synthetic = 1`)
      .bind(crypto.randomUUID(), maxDeliveryAttempts, now, now),
  ]);
  const selected = await context.env.DB!.prepare(`SELECT outbox.id, outbox.state, outbox.attempts
    FROM notification_outbox outbox JOIN reservation_requests request ON request.id = outbox.reservation_id
    WHERE request.is_synthetic = 1 AND outbox.channel = 'synthetic' AND outbox.attempts < ?
      AND outbox.state IN ('pending', 'retry') AND (outbox.next_attempt_at IS NULL OR outbox.next_attempt_at <= ?)
    ORDER BY CASE outbox.state WHEN 'retry' THEN 0 ELSE 1 END, outbox.created_at LIMIT ?`).bind(maxDeliveryAttempts, now, parsed.data.limit).all<{ id: string; state: "pending" | "retry"; attempts: number }>();
  let delivered = 0, retry = 0, failed = 0;
  for (const item of selected.results) {
    const attempt = item.attempts + 1;
    const leaseUntil = new Date(Date.now() + 60_000).toISOString();
    let claim;
    try {
      claim = await context.env.DB!.batch([
        context.env.DB!.prepare(`UPDATE notification_outbox SET state = 'sending', attempts = ?, lease_until = ?, updated_at = ?
          WHERE id = ? AND state = ? AND attempts = ? AND (next_attempt_at IS NULL OR next_attempt_at <= ?)`)
          .bind(attempt, leaseUntil, now, item.id, item.state, item.attempts, now),
        context.env.DB!.prepare(`INSERT INTO notification_attempts (id, outbox_id, attempt_number, state, started_at)
          SELECT ?, id, ?, 'sending', ? FROM notification_outbox WHERE id = ? AND state = 'sending' AND attempts = ?`)
          .bind(crypto.randomUUID(), attempt, now, item.id, attempt),
      ]);
    } catch { continue; }
    if (claim[0]?.meta.changes !== 1 || claim[1]?.meta.changes !== 1) continue;
    const didFail = outcome === "transient_failure";
    const state = didFail ? (attempt >= maxDeliveryAttempts ? "failed" : "retry") : "delivered";
    const finishedAt = new Date().toISOString();
    const nextAttempt = didFail && state === "retry" ? new Date(Date.now() + Math.min(60_000 * 2 ** (attempt - 1), 15 * 60_000)).toISOString() : null;
    const errorCode = didFail ? "synthetic_transient_failure" : null;
    const eventType = state === "delivered" ? "delivered" : state === "failed" ? "failed" : "retry_scheduled";
    const eventKey = `${item.id}:${attempt}:${eventType}`;
    await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE notification_outbox SET state = ?, next_attempt_at = ?, lease_until = NULL,
        last_error_code = ?, delivered_at = ?, updated_at = ? WHERE id = ? AND state = 'sending' AND attempts = ?`)
        .bind(state, nextAttempt, errorCode, state === "delivered" ? finishedAt : null, finishedAt, item.id, attempt),
      context.env.DB!.prepare(`UPDATE notification_attempts SET state = ?, error_code = ?, finished_at = ?
        WHERE outbox_id = ? AND attempt_number = ? AND state = 'sending'`)
        .bind(state, errorCode, finishedAt, item.id, attempt),
      context.env.DB!.prepare(`INSERT OR IGNORE INTO notification_provider_events (id, outbox_id, event_key, event_type, occurred_at, details_json)
        VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), item.id, eventKey, eventType, finishedAt, JSON.stringify(didFail ? { code: errorCode } : { adapter: "synthetic" })),
    ]);
    if (state === "delivered") delivered++; else if (state === "retry") retry++; else failed++;
  }
  const result = NotificationProcessResultSchema.parse({ processed: delivered + retry + failed, delivered, retry, failed, synthetic: true });
  context.header("Cache-Control", "no-store");
  return context.json(result);
});

feedbackNotificationApi.post("/admin/notifications/:id/retry", async (context) => {
  const actor = await authorize(context, "notifications:write", true);
  if (actor instanceof Response) return actor;
  const body = await readLimitedJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the retry request.", body.kind === "too-large" ? 413 : 400);
  const parsed = NotificationRetryInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the retry attempt count.", 422);
  const id = context.req.param("id");
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE notification_outbox SET state = 'retry', next_attempt_at = ?, updated_at = ?, lease_until = NULL
        WHERE id = ? AND state IN ('retry', 'failed') AND attempts = ? AND attempts < ? AND channel = 'synthetic'
          AND EXISTS (SELECT 1 FROM reservation_requests WHERE id = notification_outbox.reservation_id AND is_synthetic = 1)`)
        .bind(now, now, id, parsed.data.expectedAttempts, maxDeliveryAttempts),
      context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'notification.retry.requested', 'notification', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM notification_outbox WHERE id = ? AND state = 'retry' AND updated_at = ?)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now, JSON.stringify({ expectedAttempts: parsed.data.expectedAttempts }), id, now),
      context.env.DB!.prepare(`INSERT OR IGNORE INTO notification_provider_events (id, outbox_id, event_key, event_type, occurred_at, details_json)
        SELECT ?, id, ?, 'retry_scheduled', ?, '{"manual":true}' FROM notification_outbox WHERE id = ? AND state = 'retry' AND updated_at = ?`)
        .bind(crypto.randomUUID(), `${id}:${parsed.data.expectedAttempts}:manual-retry:${now}`, now, id, now),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "This notification cannot be retried with the current attempt count.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "This notification cannot be retried with the current attempt count.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ id, state: "retry", attempts: parsed.data.expectedAttempts });
});

async function authorize(context: RequestContext, capability: string, mutation = false) {
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local operations workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot access this operations data.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

function localDatabase(context: RequestContext) {
  if (context.env.APP_ENV !== "development" || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  return context.env.DB;
}

function dateFilter(context: RequestContext) {
  const from = context.req.query("from") ?? null;
  const to = context.req.query("to") ?? null;
  if ((from && !isDate(from)) || (to && !isDate(to)) || (from && to && from > to)) return apiFailure(context, "INVALID_REQUEST", "Choose a valid date range.", 400);
  return {
    from, to,
    start: from ? new Date(`${from}T00:00:00+07:00`).toISOString() : null,
    end: to ? new Date(`${to}T23:59:59.999+07:00`).toISOString() : null,
  };
}

function isDate(value: string) { return /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value; }
function roundAverage(value: number | null | undefined) { return value === null || value === undefined ? null : Math.round(value * 100) / 100; }
function csvCell(value: string | number | null) {
  let text = String(value ?? "");
  if (/^\s*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
async function hash(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function readLimitedJson(request: Request): Promise<{ kind: "valid"; value: unknown } | { kind: "invalid" } | { kind: "too-large" }> {
  const reader = request.body?.getReader();
  if (!reader) return { kind: "invalid" };
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxFeedbackBody) { await reader.cancel(); return { kind: "too-large" }; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return { kind: "valid", value: JSON.parse(new TextDecoder().decode(bytes)) as unknown }; }
  catch { return { kind: "invalid" }; }
}
