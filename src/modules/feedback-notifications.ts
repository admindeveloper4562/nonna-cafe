import { Hono } from "hono";
import {
  AdminFeedbackListSchema,
  AdminFeedbackSummarySchema,
  FeedbackAvailabilitySchema,
  FeedbackModerationInputSchema,
  FeedbackReceiptSchema,
  FeedbackSubmissionSchema,
  NotificationProcessInputSchema,
  NotificationProcessResultSchema,
  NotificationQueueSchema,
  NotificationRetryInputSchema,
  ReservationEmailSubmissionResultSchema,
} from "../../packages/contracts/src";
import { createResendAdapter, ProviderAdapterError, type EmailMessage } from "../providers/notification-adapters";
import { apiFailure, getActor, getProtectedActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { actualFeedbackIntakeAuthorized, evaluateRuntimePolicy, protectedFeedbackAuthorized } from "../runtime/environment-policy";

export const feedbackNotificationApi = new Hono<RequestEnvironment>();
const maxFeedbackBody = 4096;
const maxDeliveryAttempts = 4;
type ReservationEmailRuntime = Env & {
  RESERVATION_EMAIL_DELIVERY_ENABLED?: string;
  RESEND_API_KEY?: string;
  RESEND_REPLY_TO?: string;
};

type FeedbackPrerequisites = { noticeId: string; noticeRevision: number; policyId: string | null; policyRevision: number | null };

function feedbackIntakeScope(context: RequestContext): 0 | 1 | null {
  if (!context.env.DB) return null;
  if (context.env.APP_ENV === "development") {
    const policy = evaluateRuntimePolicy(context.env);
    return policy.state === "ready" && policy.provenance === "synthetic" && policy.resourceScope === "local" ? 1 : null;
  }
  return actualFeedbackIntakeAuthorized(context.env) ? 0 : null;
}

// Match the public page projection exactly: actual privacy pages are addressed by protected routes,
// never by the internal draft slug. The active retention policy is a separate owner approval.
function feedbackPrerequisiteQuery(synthetic: 0 | 1) {
  return synthetic ? `SELECT revision.id AS noticeId, revision.revision AS noticeRevision,
      NULL AS policyId, NULL AS policyRevision
    FROM pages page JOIN page_publications publication ON publication.page_id = page.id AND publication.locale = ?
    JOIN content_page_revisions revision ON revision.id = publication.revision_id AND revision.page_id = page.id
    WHERE page.slug = 'privacy' AND page.kind = 'page' AND page.archived_at IS NULL
      AND page.is_synthetic = 1 AND revision.is_synthetic = 1 AND revision.locale = publication.locale AND revision.state = 'published'`
    : `SELECT revision.id AS noticeId, revision.revision AS noticeRevision,
      policy.id AS policyId, policy.revision AS policyRevision
    FROM protected_page_routes route JOIN pages page ON page.id = route.page_id
    JOIN page_publications publication ON publication.page_id = page.id AND publication.locale = ?
    JOIN content_page_revisions revision ON revision.id = publication.revision_id AND revision.page_id = page.id
    JOIN retention_policies policy ON policy.record_type = 'feedback' AND policy.is_synthetic = 0
      AND policy.state = 'active' AND policy.retention_days IS NOT NULL AND policy.approved_by IS NOT NULL AND policy.approved_at IS NOT NULL
    WHERE route.public_slug = 'privacy' AND page.kind = 'page' AND page.archived_at IS NULL
      AND page.is_synthetic = 0 AND revision.is_synthetic = 0 AND revision.locale = publication.locale AND revision.state = 'published'`;
}

async function feedbackPrerequisites(db: D1Database, locale: "th-TH" | "en", synthetic: 0 | 1) {
  return db.prepare(`${feedbackPrerequisiteQuery(synthetic)} LIMIT 1`).bind(locale === "th-TH" ? "th" : "en").first<FeedbackPrerequisites>();
}

feedbackNotificationApi.get("/feedback/availability", async (context) => {
  context.header("Cache-Control", "no-store");
  const locale = context.req.query("locale") ?? "th-TH";
  if (locale !== "th-TH" && locale !== "en") return apiFailure(context, "INVALID_REQUEST", "Choose a supported language.", 400);
  const synthetic = feedbackIntakeScope(context);
  if (synthetic === null) return context.json(FeedbackAvailabilitySchema.parse({ state: "disabled" }));
  try {
    const current = await feedbackPrerequisites(context.env.DB!, locale, synthetic);
    return current ? context.json(FeedbackAvailabilitySchema.parse({ state: "ready", noticeVersion: String(current.noticeRevision), synthetic: Boolean(synthetic) }))
      : context.json(FeedbackAvailabilitySchema.parse({ state: "unconfigured" }));
  } catch { return context.json(FeedbackAvailabilitySchema.parse({ state: "unconfigured" })); }
});

feedbackNotificationApi.post("/feedback", async (context) => {
  context.header("Cache-Control", "no-store");
  const synthetic = feedbackIntakeScope(context);
  if (synthetic === null) return apiFailure(context, "SERVICE_UNAVAILABLE", "Feedback is not open for submissions.", 503);
  const db = context.env.DB!;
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
  const secret = context.env.RESERVATION_TOKEN_SECRET;
  // Retain existing local retry hashes; actual payload and IP digests are keyed and domain separated.
  try {
    const keyHash = await hash(synthetic ? key : `feedback:actual:key:${key}`);
    const payloadHash = synthetic ? await hash(JSON.stringify(input)) : await keyedFeedbackHash(secret!, "payload", JSON.stringify(input));
    const priorReceipt = () => db.prepare(`SELECT idempotency.payload_hash AS payloadHash, feedback.public_reference AS reference,
        feedback.created_at AS createdAt
      FROM feedback_idempotency idempotency JOIN customer_feedback feedback ON feedback.id = idempotency.feedback_id
      WHERE idempotency.idempotency_key_hash = ? AND feedback.is_synthetic = ?`)
      .bind(keyHash, synthetic).first<{ payloadHash: string; reference: string; createdAt: string }>();
    const prior = await priorReceipt();
    if (prior) {
      if (prior.payloadHash !== payloadHash) return apiFailure(context, "CONFLICT", "This request key was already used for different feedback.", 409);
      return context.json(FeedbackReceiptSchema.parse({ reference: prior.reference, createdAt: prior.createdAt, synthetic: Boolean(synthetic) }));
    }
    const current = await feedbackPrerequisites(db, input.locale, synthetic);
    if (!current) return apiFailure(context, "SERVICE_UNAVAILABLE", "The published privacy notice or retention policy is unavailable. Feedback is paused.", 503);
    if (input.noticeVersion !== String(current.noticeRevision)) return apiFailure(context, "CONFLICT", "Review the current privacy notice before submitting.", 409);
    const now = new Date();
    const createdAt = now.toISOString();
    const ip = context.req.header("cf-connecting-ip")?.trim();
    const fingerprint = synthetic ? await hash(`${secret ?? "local-only"}:${ip || "local-development"}`)
      : await keyedFeedbackHash(secret!, "rate", ip || "missing-edge-address");
    const cutoff = new Date(now.getTime() - 15 * 60_000).toISOString();
    const limit = await db.prepare(`INSERT INTO feedback_rate_limits (identifier_hash, window_started_at, attempts)
      VALUES (?, ?, 1)
      ON CONFLICT (identifier_hash) DO UPDATE SET
        window_started_at = CASE WHEN feedback_rate_limits.window_started_at < ? THEN excluded.window_started_at ELSE feedback_rate_limits.window_started_at END,
        attempts = CASE WHEN feedback_rate_limits.window_started_at < ? THEN 1 ELSE feedback_rate_limits.attempts + 1 END
      WHERE feedback_rate_limits.window_started_at < ? OR feedback_rate_limits.attempts < 3`)
      .bind(fingerprint, createdAt, cutoff, cutoff, cutoff).run();
    if (limit.meta.changes !== 1) {
      const raced = await priorReceipt();
      if (raced?.payloadHash === payloadHash) return context.json(FeedbackReceiptSchema.parse({ reference: raced.reference, createdAt: raced.createdAt, synthetic: Boolean(synthetic) }));
      return apiFailure(context, "RATE_LIMITED", "Too many feedback submissions. Try again later.", 429);
    }
    const id = crypto.randomUUID();
    const reference = `FB-${crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60_000).toISOString();
    try {
      // The guarded insert, mandatory FK-linked receipt, and audit are one atomic D1 batch.
      // If the policy/publication changes, no row is inserted and the receipt FK rolls back the batch.
      const committed = await db.batch([
        db.prepare(`INSERT INTO customer_feedback (id, public_reference, locale, overall_rating, food_rating, service_rating,
          atmosphere_rating, comment, notice_version, moderation_state, revision, is_synthetic, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM (${feedbackPrerequisiteQuery(synthetic)}) current
            WHERE current.noticeId = ? AND current.noticeRevision = ? AND current.policyId IS ? AND current.policyRevision IS ?)`)
          .bind(id, reference, input.locale, input.overallRating, input.foodRating, input.serviceRating, input.atmosphereRating,
            input.comment, input.noticeVersion, synthetic, createdAt, createdAt, input.locale === "th-TH" ? "th" : "en",
            current.noticeId, current.noticeRevision, current.policyId, current.policyRevision),
        db.prepare("INSERT INTO feedback_idempotency (idempotency_key_hash, payload_hash, feedback_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
          .bind(keyHash, payloadHash, id, createdAt, expiresAt),
        db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
          VALUES (?, NULL, 'feedback.submitted', 'feedback', ?, ?, ?, ?)`)
          .bind(crypto.randomUUID(), id, context.get("requestId"), createdAt, JSON.stringify({ synthetic: Boolean(synthetic), noticeRevision: current.noticeRevision, retentionPolicyId: current.policyId, retentionPolicyRevision: current.policyRevision })),
      ]);
      if (committed.length !== 3 || committed.some((result) => result.meta.changes !== 1)) {
        return apiFailure(context, "SERVICE_UNAVAILABLE", "Feedback could not be safely confirmed. Retry with the same request key.", 503);
      }
    } catch {
      const replay = await priorReceipt();
      if (replay) {
        if (replay.payloadHash !== payloadHash) return apiFailure(context, "CONFLICT", "This request key was already used for different feedback.", 409);
        return context.json(FeedbackReceiptSchema.parse({ reference: replay.reference, createdAt: replay.createdAt, synthetic: Boolean(synthetic) }));
      }
      return apiFailure(context, "SERVICE_UNAVAILABLE", "Feedback could not be safely saved. Refresh the privacy notice and retry with the same request key.", 503);
    }
    return context.json(FeedbackReceiptSchema.parse({ reference, createdAt, synthetic: Boolean(synthetic) }), 201);
  } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Feedback is temporarily unavailable.", 503); }
});

async function keyedFeedbackHash(secret: string, purpose: string, value: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(`nonna:feedback:${purpose}:${value}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function authorizeFeedback(context: RequestContext, capability: string, mutation = false) {
  if (context.env.APP_ENV === "development") return authorize(context, capability, mutation);
  return getProtectedActor(context, protectedFeedbackAuthorized(context.env), capability, mutation);
}

feedbackNotificationApi.get("/admin/feedback/summary", async (context) => {
  const actor = await authorizeFeedback(context, "feedback:aggregate");
  if (actor instanceof Response) return actor;
  const synthetic = Number(context.env.APP_ENV === "development");
  const filter = dateFilter(context);
  if (filter instanceof Response) return filter;
  const where = "is_synthetic = ? AND (is_synthetic = 1 OR moderation_state = 'reviewed') AND (? IS NULL OR created_at >= ?) AND (? IS NULL OR created_at <= ?)";
  const [totals, byRating] = await Promise.all([
    context.env.DB!.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(is_synthetic), 0) AS synthetic,
        AVG(overall_rating) AS averageOverall, AVG(food_rating) AS averageFood,
        AVG(service_rating) AS averageService, AVG(atmosphere_rating) AS averageAtmosphere
      FROM customer_feedback WHERE ${where}`).bind(synthetic, filter.start, filter.start, filter.end, filter.end).first<Record<string, number | null>>(),
    context.env.DB!.prepare(`SELECT overall_rating AS rating, COUNT(*) AS count FROM customer_feedback
      WHERE ${where} GROUP BY overall_rating ORDER BY overall_rating`).bind(synthetic, filter.start, filter.start, filter.end, filter.end).all<{ rating: number; count: number }>(),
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
  const actor = await authorizeFeedback(context, "feedback:read");
  if (actor instanceof Response) return actor;
  const synthetic = Number(context.env.APP_ENV === "development");
  const filter = dateFilter(context);
  if (filter instanceof Response) return filter;
  const state = context.req.query("state") ?? "pending";
  if (!(["pending", "reviewed", "spam", "archived", "all"] as const).includes(state as "pending")) return apiFailure(context, "INVALID_REQUEST", "The feedback state filter is invalid.", 400);
  const where = `is_synthetic = ? AND (? = 'all' OR moderation_state = ?) AND (? IS NULL OR created_at >= ?) AND (? IS NULL OR created_at <= ?)`;
  const [rows, count] = await Promise.all([
    context.env.DB!.prepare(`SELECT id, public_reference AS reference, locale, overall_rating AS overallRating,
        food_rating AS foodRating, service_rating AS serviceRating, atmosphere_rating AS atmosphereRating,
        comment, moderation_state AS moderationState, revision, is_synthetic AS synthetic, created_at AS createdAt
      FROM customer_feedback WHERE ${where} ORDER BY created_at DESC LIMIT 100`)
      .bind(synthetic, state, state, filter.start, filter.start, filter.end, filter.end).all<Record<string, unknown>>(),
    context.env.DB!.prepare(`SELECT COUNT(*) AS total FROM customer_feedback WHERE ${where}`)
      .bind(synthetic, state, state, filter.start, filter.start, filter.end, filter.end).first<{ total: number }>(),
  ]);
  context.header("Cache-Control", "no-store");
  return context.json(AdminFeedbackListSchema.parse({ entries: rows.results.map((row) => ({
    ...row, foodRating: row.foodRating ?? null, serviceRating: row.serviceRating ?? null,
    atmosphereRating: row.atmosphereRating ?? null, comment: row.comment ?? null,
    synthetic: Boolean(row.synthetic),
  })), total: count?.total ?? 0 }));
});

feedbackNotificationApi.post("/admin/feedback/:id/moderation", async (context) => {
  const actor = await authorizeFeedback(context, "feedback:moderate", true);
  if (actor instanceof Response) return actor;
  const body = await readLimitedJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the moderation request.", body.kind === "too-large" ? 413 : 400);
  const parsed = FeedbackModerationInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the moderation state and revision.", 422);
  const synthetic = Number(context.env.APP_ENV === "development");
  const { expectedRevision, state } = parsed.data;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const allowed = state === "reviewed" ? ["pending"] : ["pending", "reviewed", "spam"];
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE customer_feedback SET moderation_state = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND is_synthetic = ? AND moderation_state IN (?, ?, ?)`)
        .bind(state, now, id, expectedRevision, synthetic, allowed[0], allowed[1] ?? allowed[0], allowed[2] ?? allowed[0]),
      context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'feedback.moderated', 'feedback', ?, ?, ?, ? WHERE changes() = 1 AND EXISTS
          (SELECT 1 FROM customer_feedback WHERE id = ? AND revision = ? AND moderation_state = ? AND is_synthetic = ?)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now, JSON.stringify({ state, revision: expectedRevision + 1, synthetic: Boolean(synthetic) }), id, expectedRevision + 1, state, synthetic),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Feedback changed or cannot make that moderation transition.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "Feedback changed or cannot make that moderation transition.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: expectedRevision + 1, state });
});

feedbackNotificationApi.get("/admin/feedback/export", async (context) => {
  const actor = await authorizeFeedback(context, "feedback:export");
  if (actor instanceof Response) return actor;
  const synthetic = Number(context.env.APP_ENV === "development");
  const filter = dateFilter(context);
  if (filter instanceof Response) return filter;
  const result = await context.env.DB!.prepare(`SELECT public_reference, created_at, locale, overall_rating,
      food_rating, service_rating, atmosphere_rating, moderation_state, comment, is_synthetic
    FROM customer_feedback WHERE is_synthetic = ? AND (? IS NULL OR created_at >= ?) AND (? IS NULL OR created_at <= ?)
    ORDER BY created_at DESC LIMIT 500`).bind(synthetic, filter.start, filter.start, filter.end, filter.end).all<Record<string, string | number | null>>();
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
  const emailEnabled = reservationEmailDeliveryEnabled(context.env as ReservationEmailRuntime);
  const now = new Date().toISOString();
  const [totals, rows, accepted, emailRows] = await Promise.all([
    context.env.DB!.prepare(`SELECT outbox.state AS state, COUNT(*) AS count FROM notification_outbox outbox
      JOIN reservation_requests request ON request.id = outbox.reservation_id WHERE request.is_synthetic = 1
      AND outbox.channel = 'synthetic' AND outbox.state IN ('pending', 'sending', 'retry', 'failed', 'delivered') GROUP BY outbox.state`).all<{ state: string; count: number }>(),
    context.env.DB!.prepare(`SELECT outbox.id, request.public_reference AS reference, outbox.event_type AS eventType,
        outbox.channel, CASE WHEN outbox.provider_state = 'accepted' THEN 'accepted'
          WHEN outbox.channel = 'email' AND outbox.state = 'sending' AND outbox.lease_until <= ? THEN 'retry'
          ELSE outbox.state END AS state,
        outbox.attempts, outbox.last_error_code AS errorCode, outbox.updated_at AS updatedAt,
        outbox.next_attempt_at AS nextAttemptAt, outbox.lease_until AS leaseUntil,
        outbox.provider_request_id AS providerRequestId
      FROM notification_outbox outbox JOIN reservation_requests request ON request.id = outbox.reservation_id
      WHERE request.is_synthetic = 1 AND outbox.channel IN ('synthetic', 'email')
        AND outbox.state IN ('pending', 'sending', 'retry', 'failed', 'delivered')
      ORDER BY outbox.updated_at DESC LIMIT 50`).bind(now).all<Record<string, unknown>>(),
    context.env.DB!.prepare(`SELECT COUNT(*) AS count FROM notification_outbox outbox
      JOIN reservation_requests request ON request.id = outbox.reservation_id
      WHERE request.is_synthetic = 1 AND outbox.channel = 'email' AND outbox.provider_state = 'accepted'`).first<{ count: number }>(),
    context.env.DB!.prepare(`SELECT CASE WHEN outbox.state = 'sending' THEN 'retry' ELSE outbox.state END AS state,
        COUNT(*) AS count FROM notification_outbox outbox
      JOIN reservation_requests request ON request.id = outbox.reservation_id
      WHERE request.is_synthetic = 1 AND outbox.channel = 'email' AND outbox.provider_state = 'not_submitted'
        AND (outbox.state IN ('pending', 'retry') OR (outbox.state = 'sending' AND outbox.lease_until <= ?))
      GROUP BY CASE WHEN outbox.state = 'sending' THEN 'retry' ELSE outbox.state END`).bind(now)
      .all<{ state: string; count: number }>(),
  ]);
  const count = new Map(totals.results.map((row) => [row.state, row.count]));
  const emailCount = new Map(emailRows.results.map((row) => [row.state, row.count]));
  context.header("Cache-Control", "no-store");
  return context.json(NotificationQueueSchema.parse({
    totals: { pending: count.get("pending") ?? 0, retry: count.get("retry") ?? 0, sending: count.get("sending") ?? 0, failed: count.get("failed") ?? 0, delivered: count.get("delivered") ?? 0,
      emailPending: emailCount.get("pending") ?? 0, emailRetry: emailCount.get("retry") ?? 0, providerAccepted: accepted?.count ?? 0 },
    items: rows.results.map((row) => ({ ...row, errorCode: row.errorCode ?? null })), synthetic: true,
    emailDeliveryEnabled: emailEnabled,
  }));
});

feedbackNotificationApi.post("/admin/notifications/:id/send-email", async (context) => {
  const actor = await authorize(context, "notifications:write", true);
  if (actor instanceof Response) return actor;
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const runtime = context.env as ReservationEmailRuntime;
  if (!reservationEmailDeliveryEnabled(runtime)) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);

  const id = context.req.param("id");
  const row = await context.env.DB!.prepare(`SELECT outbox.id, outbox.event_type AS eventType, outbox.idempotency_key AS idempotencyKey,
      outbox.state, outbox.attempts, outbox.next_attempt_at AS nextAttemptAt, outbox.provider_state AS providerState,
      outbox.provider_request_id AS providerRequestId, outbox.lease_until AS leaseUntil,
      request.public_reference AS reference, request.locale,
      request.contact_value AS recipient, request.business_date AS businessDate, request.requested_time_local AS requestedTime,
      request.party_size AS partySize
    FROM notification_outbox outbox JOIN reservation_requests request ON request.id = outbox.reservation_id
    WHERE outbox.id = ? AND outbox.channel = 'email' AND request.is_synthetic = 1 AND request.contact_type = 'email'
      AND outbox.event_type IN ('reservation.confirmed', 'reservation.declined', 'reservation.cancelled')
      AND EXISTS (SELECT 1 FROM reservation_events event WHERE event.reservation_id = request.id
        AND outbox.event_type = 'reservation.' || event.next_state
        AND outbox.idempotency_key = 'reservation-change:' || request.id || ':' || event.revision
        AND event.revision = request.revision)
    LIMIT 1`).bind(id).first<ReservationEmailRow>();
  if (!row) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  if (row.providerState === "accepted") {
    context.header("Cache-Control", "no-store");
    return context.json(ReservationEmailSubmissionResultSchema.parse({ id, state: "accepted", providerRequestId: row.providerRequestId, providerAccepted: true }));
  }
  const now = new Date().toISOString();
  if (row.state === "sending" && row.leaseUntil && row.leaseUntil <= now) {
    const recoveredState = row.attempts >= maxDeliveryAttempts ? "failed" : "retry";
    const recoveredNextAttempt = recoveredState === "retry" ? now : null;
    try {
      await context.env.DB!.batch([
        context.env.DB!.prepare(`UPDATE notification_outbox SET state = ?, next_attempt_at = ?, lease_until = NULL,
          last_error_code = 'provider_transport_failed', updated_at = ? WHERE id = ? AND channel = 'email'
          AND provider_state = 'not_submitted' AND state = 'sending' AND lease_until <= ? AND attempts = ?`)
          .bind(recoveredState, recoveredNextAttempt, now, id, now, row.attempts),
        context.env.DB!.prepare(`UPDATE notification_attempts SET state = ?, error_code = 'provider_transport_failed', finished_at = ?
          WHERE outbox_id = ? AND attempt_number = ? AND state = 'sending'`)
          .bind(recoveredState, now, id, row.attempts),
        context.env.DB!.prepare(`INSERT OR IGNORE INTO notification_provider_events
          (id, outbox_id, event_key, event_type, occurred_at, details_json) VALUES (?, ?, ?, ?, ?, '{"code":"provider_transport_failed"}')`)
          .bind(crypto.randomUUID(), id, `${id}:${row.attempts}:lease-expired`,
            recoveredState === "retry" ? "retry_scheduled" : "failed", now),
      ]);
      row.state = recoveredState;
      row.nextAttemptAt = recoveredNextAttempt;
    } catch {
      return apiFailure(context, "CONFLICT", "This reservation email could not recover its expired attempt.", 409);
    }
  }
  if (!Number.isInteger(row.attempts) || row.attempts >= maxDeliveryAttempts
    || !["pending", "retry"].includes(row.state)
    || (row.nextAttemptAt && row.nextAttemptAt > now)) {
    return apiFailure(context, "CONFLICT", "This reservation email is not ready for another bounded attempt.", 409);
  }
  const message = buildReservationEmail(row);
  if (!message) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const attempt = row.attempts + 1;
  const leaseUntil = new Date(Date.now() + 60_000).toISOString();
  let claim;
  try {
    claim = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE notification_outbox SET state = 'sending', attempts = ?, lease_until = ?, next_attempt_at = NULL,
        last_error_code = NULL, updated_at = ? WHERE id = ? AND channel = 'email' AND provider_state = 'not_submitted'
          AND state = ? AND attempts = ? AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
          AND EXISTS (SELECT 1 FROM reservation_requests request WHERE request.id = notification_outbox.reservation_id
            AND request.is_synthetic = 1 AND request.contact_type = 'email')`)
        .bind(attempt, leaseUntil, now, id, row.state, row.attempts, now),
      context.env.DB!.prepare(`INSERT INTO notification_attempts (id, outbox_id, attempt_number, state, started_at)
        SELECT ?, id, ?, 'sending', ? FROM notification_outbox WHERE id = ? AND state = 'sending'
          AND provider_state = 'not_submitted' AND attempts = ?`)
        .bind(crypto.randomUUID(), attempt, now, id, attempt),
    ]);
  } catch {
    return apiFailure(context, "CONFLICT", "This reservation email changed before it could be claimed.", 409);
  }
  if (claim[0]?.meta.changes !== 1 || claim[1]?.meta.changes !== 1) {
    return apiFailure(context, "CONFLICT", "This reservation email changed before it could be claimed.", 409);
  }

  const adapter = createResendAdapter({
    deliveryEnabled: runtime.RESERVATION_EMAIL_DELIVERY_ENABLED,
    apiKey: runtime.RESEND_API_KEY,
    replyTo: runtime.RESEND_REPLY_TO,
  });
  try {
    const provider = await adapter.sendEmail(message);
    const acceptedAt = new Date().toISOString();
    await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE notification_outbox SET provider_state = 'accepted', provider_accepted_at = ?,
        provider_request_id = ?, lease_until = NULL, next_attempt_at = NULL, last_error_code = NULL, updated_at = ?
        WHERE id = ? AND state = 'sending' AND attempts = ? AND provider_state = 'not_submitted'`)
        .bind(acceptedAt, provider.providerRequestId ?? null, acceptedAt, id, attempt),
      context.env.DB!.prepare(`UPDATE notification_attempts SET state = 'accepted', provider_request_id = ?, finished_at = ?
        WHERE outbox_id = ? AND attempt_number = ? AND state = 'sending'`)
        .bind(provider.providerRequestId ?? null, acceptedAt, id, attempt),
      context.env.DB!.prepare(`INSERT OR IGNORE INTO notification_provider_events
        (id, outbox_id, event_key, event_type, occurred_at, details_json) VALUES (?, ?, ?, 'accepted', ?, ?)`)
        .bind(crypto.randomUUID(), id, `${id}:${attempt}:provider-accepted`, acceptedAt,
          JSON.stringify(provider.providerRequestId ? { providerRequestId: provider.providerRequestId } : {})),
    ]);
    context.header("Cache-Control", "no-store");
    return context.json(ReservationEmailSubmissionResultSchema.parse({ id, state: "accepted",
      providerRequestId: provider.providerRequestId ?? null, providerAccepted: true }), 202);
  } catch (error) {
    const providerError = error instanceof ProviderAdapterError ? error : new ProviderAdapterError("provider_transport_failed", true);
    const errorCode = notificationProviderErrorCode(providerError);
    const state = providerError.retryable && attempt < maxDeliveryAttempts ? "retry" : "failed";
    const failedAt = new Date().toISOString();
    const nextAttemptAt = state === "retry" ? new Date(Date.now() + Math.min(60_000 * 2 ** (attempt - 1), 15 * 60_000)).toISOString() : null;
    await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE notification_outbox SET state = ?, next_attempt_at = ?, lease_until = NULL,
        last_error_code = ?, updated_at = ? WHERE id = ? AND state = 'sending' AND attempts = ? AND provider_state = 'not_submitted'`)
        .bind(state, nextAttemptAt, errorCode, failedAt, id, attempt),
      context.env.DB!.prepare(`UPDATE notification_attempts SET state = ?, error_code = ?, finished_at = ?
        WHERE outbox_id = ? AND attempt_number = ? AND state = 'sending'`)
        .bind(state, errorCode, failedAt, id, attempt),
      context.env.DB!.prepare(`INSERT OR IGNORE INTO notification_provider_events
        (id, outbox_id, event_key, event_type, occurred_at, details_json) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), id, `${id}:${attempt}:${state === "retry" ? "retry" : "failed"}`,
          state === "retry" ? "retry_scheduled" : "failed", failedAt, JSON.stringify({ code: errorCode })),
    ]);
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The reservation email was not accepted by the provider.", 503);
  }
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

type ReservationEmailRow = {
  id: string;
  eventType: "reservation.confirmed" | "reservation.declined" | "reservation.cancelled";
  idempotencyKey: string;
  state: string;
  attempts: number;
  nextAttemptAt: string | null;
  leaseUntil: string | null;
  providerState: "not_submitted" | "accepted";
  providerRequestId: string | null;
  reference: string;
  locale: "th-TH" | "en";
  recipient: string;
  businessDate: string;
  requestedTime: string;
  partySize: number;
};

export function buildReservationEmail(row: Pick<ReservationEmailRow,
  "eventType" | "idempotencyKey" | "reference" | "locale" | "recipient" | "businessDate" | "requestedTime" | "partySize">): EmailMessage | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.recipient) || !/^reservation-change:[^:]+:[1-9]\d*$/.test(row.idempotencyKey)
    || !/^\d{4}-\d{2}-\d{2}$/.test(row.businessDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.requestedTime)
    || !Number.isInteger(row.partySize) || row.partySize < 1 || row.partySize > 100) return null;
  const th = row.locale === "th-TH";
  const copy = {
    "reservation.confirmed": th ? ["ยืนยันการจองแล้ว", "การจองได้รับการยืนยันแล้ว"] : ["Reservation confirmed", "Your reservation is confirmed"],
    "reservation.declined": th ? ["ผลคำขอจอง", "ขออภัย ไม่สามารถยืนยันคำขอจองนี้ได้"] : ["Reservation update", "We could not confirm this reservation request"],
    "reservation.cancelled": th ? ["ยกเลิกการจองแล้ว", "การจองนี้ถูกยกเลิกแล้ว"] : ["Reservation cancelled", "This reservation has been cancelled"],
  }[row.eventType];
  if (!copy) return null;
  const details = th
    ? `เลขอ้างอิง: ${row.reference}\nวันที่: ${row.businessDate}\nเวลา: ${row.requestedTime}\nจำนวนผู้เข้าร่วม: ${row.partySize}`
    : `Reference: ${row.reference}\nDate: ${row.businessDate}\nTime: ${row.requestedTime}\nParty size: ${row.partySize}`;
  return { idempotencyKey: row.idempotencyKey, to: [row.recipient], subject: copy[0], text: `${copy[1]}\n\n${details}` };
}

function reservationEmailDeliveryEnabled(runtime: ReservationEmailRuntime) {
  return runtime.APP_ENV === "development" && String(runtime.RESERVATION_EMAIL_DELIVERY_ENABLED) === "true"
    && Boolean(runtime.RESEND_API_KEY?.trim()) && Boolean(runtime.RESEND_REPLY_TO?.trim());
}

function notificationProviderErrorCode(error: ProviderAdapterError) {
  if (error.code === "provider_transport_failed" || error.code === "provider_request_rejected") return error.code;
  return "provider_invalid_message";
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

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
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
