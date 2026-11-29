import { Hono } from "hono";
import { AnalyticsEventInputSchema, AnalyticsRouteIdSchema } from "../../packages/contracts/src";
import { apiFailure, type RequestEnvironment } from "./auth";

export const analyticsApi = new Hono<RequestEnvironment>();
const maximumBodyBytes = 2048;
const maximumClockSkewMs = 5 * 60 * 1000;
const defaultRetentionDays = 90;
const defaultRateLimit = 60;

analyticsApi.post("/events", async (context) => {
  context.header("Cache-Control", "no-store");
  if (context.env.ANALYTICS_ENABLED !== "true" || context.req.header("dnt") === "1" || context.req.header("sec-gpc") === "1") {
    return context.body(null, 204);
  }
  if (!context.env.DB) return unavailable(context);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "INVALID_REQUEST", "A JSON analytics event is required.", 400);
  }

  const payload = await readBoundedJson(context.req.raw);
  if (payload.tooLarge) return apiFailure(context, "PAYLOAD_TOO_LARGE", "The analytics event is too large.", 413);
  const parsed = AnalyticsEventInputSchema.safeParse(payload.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "The analytics event contains unsupported fields or values.", 400);
  const input = parsed.data;
  const now = new Date();
  const clientTime = Date.parse(input.occurredAt);
  if (!Number.isFinite(clientTime) || Math.abs(now.getTime() - clientTime) > maximumClockSkewMs) {
    return apiFailure(context, "INVALID_REQUEST", "The analytics event timestamp is outside the accepted time window.", 400);
  }

  const db = context.env.DB;
  try {
    const existing = await readClientEvent(db, input.eventKey);
    if (existing) return sameEvent(existing, input)
      ? context.body(null, 204)
      : apiFailure(context, "CONFLICT", "This event key was already used for a different event.", 409);

    if (input.campaignId) {
      const campaign = await db.prepare(`SELECT id FROM campaigns WHERE id = ?
        AND ((is_synthetic = 1 AND ? = 1) OR (is_synthetic = 0 AND owner_publication_approved = 1)) LIMIT 1`)
        .bind(input.campaignId, Number(context.env.APP_ENV !== "production")).first();
      if (!campaign) return apiFailure(context, "INVALID_REQUEST", "The campaign reference is not eligible for analytics.", 400);
    }

    const limit = parseSetting(context.env.ANALYTICS_RATE_LIMIT, defaultRateLimit, 1, 10000);
    const retentionDays = parseSetting(context.env.ANALYTICS_RETENTION_DAYS, defaultRetentionDays, 1, 730);
    if (limit === null || retentionDays === null) return unavailable(context);
    if (!await consumeRateSlot(db, now, limit)) return apiFailure(context, "RATE_LIMITED", "Analytics collection is temporarily busy.", 429);
    await pruneExpiredEvents(db, now, retentionDays);

    try {
      await db.prepare(`INSERT INTO analytics_events
        (id, event_key, event_name, route_id, target_id, locale, campaign_id, campaign_link_id,
         provenance, client_occurred_at, received_at, is_synthetic)
        VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'client_unverified', ?, ?, ?)`)
        .bind(crypto.randomUUID(), input.eventKey, input.eventName, input.routeId, input.targetId ?? null,
          input.locale, input.campaignId ?? null, input.occurredAt, now.toISOString(), Number(context.env.APP_ENV !== "production"))
        .run();
    } catch {
      const raced = await readClientEvent(db, input.eventKey).catch(() => undefined);
      if (raced) return sameEvent(raced, input)
        ? context.body(null, 204)
        : apiFailure(context, "CONFLICT", "This event key was already used for a different event.", 409);
      return unavailable(context);
    }
    return context.body(null, 204);
  } catch {
    return unavailable(context);
  }
});

export async function recordCampaignLinkEvent(
  env: Env,
  event: { eventName: "campaign_link_visit" | "qr_code_visit"; routeId: string; locale: "th-TH" | "en"; campaignId: string; campaignLinkId: string },
) {
  if (env.ANALYTICS_ENABLED !== "true" || !env.DB || !AnalyticsRouteIdSchema.safeParse(event.routeId).success) return;
  const now = new Date();
  try {
    const limit = parseSetting(env.ANALYTICS_RATE_LIMIT, defaultRateLimit, 1, 10000);
    const retentionDays = parseSetting(env.ANALYTICS_RETENTION_DAYS, defaultRetentionDays, 1, 730);
    if (limit === null || retentionDays === null || !await consumeRateSlot(env.DB, now, limit)) return;
    await pruneExpiredEvents(env.DB, now, retentionDays);
    await env.DB.prepare(`INSERT INTO analytics_events
      (id, event_key, event_name, route_id, target_id, locale, campaign_id, campaign_link_id,
       provenance, client_occurred_at, received_at, is_synthetic)
      VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'server_redirect', NULL, ?, ?)`)
      .bind(crypto.randomUUID(), crypto.randomUUID(), event.eventName, event.routeId, event.locale,
        event.campaignId, event.campaignLinkId, now.toISOString(), Number(env.APP_ENV !== "production"))
      .run();
  } catch {
    // Best-effort analytics must never delay or fail the campaign redirect.
  }
}

type ClientEventRow = {
  eventName: string; routeId: string; targetId: string | null; locale: "th-TH" | "en";
  campaignId: string | null; clientOccurredAt: string;
};

async function readClientEvent(db: D1Database, eventKey: string) {
  return db.prepare(`SELECT event_name AS eventName, route_id AS routeId, target_id AS targetId,
      locale, campaign_id AS campaignId, client_occurred_at AS clientOccurredAt
    FROM analytics_events WHERE event_key = ? AND provenance = 'client_unverified' LIMIT 1`)
    .bind(eventKey).first<ClientEventRow>();
}

function sameEvent(existing: ClientEventRow, input: ReturnType<typeof AnalyticsEventInputSchema.parse>) {
  return existing.eventName === input.eventName && existing.routeId === input.routeId
    && existing.targetId === (input.targetId ?? null) && existing.locale === input.locale
    && existing.campaignId === (input.campaignId ?? null) && existing.clientOccurredAt === input.occurredAt;
}

async function consumeRateSlot(db: D1Database, now: Date, limit: number) {
  const window = new Date(now);
  window.setUTCSeconds(0, 0);
  const row = await db.prepare(`INSERT INTO analytics_ingest_guard (singleton, window_started_at, attempts)
    VALUES (1, ?, 1)
    ON CONFLICT(singleton) DO UPDATE SET
      window_started_at = CASE WHEN analytics_ingest_guard.window_started_at < excluded.window_started_at THEN excluded.window_started_at ELSE analytics_ingest_guard.window_started_at END,
      attempts = CASE WHEN analytics_ingest_guard.window_started_at < excluded.window_started_at THEN 1 ELSE analytics_ingest_guard.attempts + 1 END
    WHERE analytics_ingest_guard.window_started_at < excluded.window_started_at OR analytics_ingest_guard.attempts < ?
    RETURNING attempts`).bind(window.toISOString(), limit).first<{ attempts: number }>();
  return Boolean(row);
}

async function pruneExpiredEvents(db: D1Database, now: Date, retentionDays: number) {
  const day = now.toISOString().slice(0, 10);
  const guard = await db.prepare("SELECT retention_swept_day AS sweptDay FROM analytics_ingest_guard WHERE singleton = 1")
    .first<{ sweptDay: string | null }>();
  if (!guard) throw new Error("analytics retention guard is missing");
  if (guard.sweptDay === day) return;
  const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
  await db.prepare("DELETE FROM analytics_events WHERE received_at < ?").bind(cutoff).run();
  await db.prepare(`UPDATE analytics_ingest_guard SET retention_swept_day = ?
    WHERE singleton = 1 AND (retention_swept_day IS NULL OR retention_swept_day < ?)`)
    .bind(day, day).run();
}

function parseSetting(raw: string, fallback: number, min: number, max: number) {
  const value = raw === "" ? fallback : Number(raw);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

async function readBoundedJson(request: Request): Promise<{ value?: unknown; tooLarge: boolean }> {
  if (Number(request.headers.get("content-length")) > maximumBodyBytes) return { tooLarge: true };
  const reader = request.body?.getReader();
  if (!reader) return { tooLarge: false };
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > maximumBodyBytes) {
        await reader.cancel();
        return { tooLarge: true };
      }
      chunks.push(result.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return { value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown, tooLarge: false };
  } catch {
    return { tooLarge: false };
  }
}

function unavailable(context: Parameters<typeof apiFailure>[0]) {
  return apiFailure(context, "SERVICE_UNAVAILABLE", "Analytics is temporarily unavailable; the website can continue.", 503);
}
