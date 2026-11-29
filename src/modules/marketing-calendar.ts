import { Hono } from "hono";
import {
  CalendarDraftInputSchema,
  CalendarEditInputSchema,
  CalendarItemSchema,
  CalendarItemResponseSchema,
  CalendarListResponseSchema,
  CalendarOptionsSchema,
  CalendarRangeSchema,
  CalendarRevisionsSchema,
  CalendarRescheduleInputSchema,
  CalendarWorkflowInputSchema,
  type CalendarDraftInput,
  type CalendarItem,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, type RequestContext, type RequestEnvironment, validCsrf } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const marketingCalendarApi = new Hono<RequestEnvironment>();

type CalendarRow = Omit<CalendarItem, "isSynthetic" | "hashtags"> & { isSynthetic: number; hashtagsJson: string };
const selectItem = `SELECT item.id, item.campaign_id AS campaignId, item.channel, item.content_type AS contentType,
  item.scheduled_at AS scheduledAt, item.status, item.assigned_user_id AS assignedUserId,
  assigned.display_name AS assignedUserName, item.media_asset_id AS mediaAssetId,
  CASE WHEN media.asset_id IS NOT NULL THEN '/media/assets/' || media.asset_id END AS mediaPreviewUrl,
  mediaTranslation.alt AS mediaAlt,
  item.title_th AS titleTh, item.title_en AS titleEn, item.caption_th AS captionTh, item.caption_en AS captionEn,
  item.hook_th AS hookTh, item.hook_en AS hookEn, item.cta_th AS ctaTh, item.cta_en AS ctaEn,
  item.hashtags_json AS hashtagsJson, item.series,
  item.review_notes AS reviewNotes, item.revision, item.is_synthetic AS isSynthetic,
  item.created_by AS createdBy, item.reviewed_by AS reviewedBy, item.approved_at AS approvedAt,
  item.published_at AS publishedAt, item.created_at AS createdAt, item.updated_at AS updatedAt,
  campaign.slug AS campaignSlug, campaignTitle.title AS campaignTitleTh
  FROM content_calendar item
  LEFT JOIN users assigned ON assigned.id = item.assigned_user_id
  LEFT JOIN campaigns campaign ON campaign.id = item.campaign_id
  LEFT JOIN campaign_translations campaignTitle ON campaignTitle.campaign_id = campaign.id AND campaignTitle.locale = 'th-TH'
  LEFT JOIN media_asset_records media ON media.asset_id = item.media_asset_id AND media.archived_at IS NULL
    AND media.rights_state = 'approved' AND ((media.local_development_approved = 1 AND ? = 1) OR media.owner_publication_status = 'approved')
  LEFT JOIN media_translations mediaTranslation ON mediaTranslation.media_id = media.asset_id AND mediaTranslation.locale = 'th-TH'`;

marketingCalendarApi.get("/calendar/options", async (context) => {
  const access = await requireAccess(context, "campaigns:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const dev = Number(context.env.APP_ENV === "development");
    const [campaigns, assignees, media] = await Promise.all([
      db.prepare(`SELECT campaign.id, campaign.slug, translation.title AS titleTh FROM campaigns campaign
        JOIN campaign_translations translation ON translation.campaign_id = campaign.id AND translation.locale = 'th-TH'
        ORDER BY campaign.updated_at DESC LIMIT 100`).all<{ id: string; slug: string; titleTh: string }>(),
      db.prepare("SELECT id, display_name AS name, role FROM users WHERE status = 'active' ORDER BY display_name LIMIT 100")
        .all<{ id: string; name: string; role: "owner" | "manager" | "marketing" | "staff" }>(),
      db.prepare(`SELECT asset.asset_id AS id,
          '/media/assets/' || asset.asset_id AS url, translation.alt
        FROM media_asset_records asset
        JOIN media_translations translation ON translation.media_id = asset.asset_id AND translation.locale = 'th-TH'
        WHERE asset.archived_at IS NULL AND asset.rights_state = 'approved'
          AND ((asset.local_development_approved = 1 AND ? = 1) OR asset.owner_publication_status = 'approved')
        ORDER BY asset.created_at DESC LIMIT 100`).bind(dev).all<{ id: string; url: string; alt: string }>(),
    ]);
    context.header("Cache-Control", "no-store");
    return context.json(CalendarOptionsSchema.parse({ campaigns: campaigns.results, assignees: assignees.results, media: media.results }));
  } catch {
    return unavailable(context);
  }
});

marketingCalendarApi.get("/calendar", async (context) => {
  const access = await requireAccess(context, "campaigns:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const range = CalendarRangeSchema.safeParse({ from: context.req.query("from"), to: context.req.query("to") });
  if (!range.success) {
    return apiFailure(context, "INVALID_REQUEST", "Choose a date range no longer than 62 days.", 422);
  }
  const fromDate = Date.parse(range.data.from);
  const toDate = Date.parse(range.data.to);
  const channel = context.req.query("channel");
  const campaignId = context.req.query("campaignId");
  const status = context.req.query("status");
  const allowedStatuses = new Set(["draft", "review", "approved", "published"]);
  if (channel && !["facebook", "instagram", "tiktok", "line", "google-business-profile", "website", "print", "event"].includes(channel)) {
    return apiFailure(context, "INVALID_REQUEST", "The selected channel is not available.", 422);
  }
  if (status && !allowedStatuses.has(status)) return apiFailure(context, "INVALID_REQUEST", "The selected status is not available.", 422);
  if (campaignId && campaignId.length > 80) return apiFailure(context, "INVALID_REQUEST", "The selected campaign is not available.", 422);
  try {
    const query = `SELECT item.id, item.campaign_id AS campaignId, item.channel, item.content_type AS contentType,
      item.scheduled_at AS scheduledAt, item.status, item.assigned_user_id AS assignedUserId,
      assigned.display_name AS assignedUserName, item.media_asset_id AS mediaAssetId,
      CASE WHEN media.asset_id IS NOT NULL THEN '/media/assets/' || media.asset_id END AS mediaPreviewUrl,
      mediaTranslation.alt AS mediaAlt,
      item.title_th AS titleTh, item.title_en AS titleEn, item.caption_th AS captionTh, item.caption_en AS captionEn,
      item.hook_th AS hookTh, item.hook_en AS hookEn, item.cta_th AS ctaTh, item.cta_en AS ctaEn,
      item.hashtags_json AS hashtagsJson, item.series,
      item.review_notes AS reviewNotes, item.revision, item.is_synthetic AS isSynthetic,
      item.created_by AS createdBy, item.reviewed_by AS reviewedBy, item.approved_at AS approvedAt,
      item.published_at AS publishedAt, item.created_at AS createdAt, item.updated_at AS updatedAt,
      campaign.slug AS campaignSlug, campaignTitle.title AS campaignTitleTh
      FROM content_calendar item
      LEFT JOIN users assigned ON assigned.id = item.assigned_user_id
      LEFT JOIN campaigns campaign ON campaign.id = item.campaign_id
      LEFT JOIN campaign_translations campaignTitle ON campaignTitle.campaign_id = campaign.id AND campaignTitle.locale = 'th-TH'
      LEFT JOIN media_asset_records media ON media.asset_id = item.media_asset_id AND media.archived_at IS NULL
        AND media.rights_state = 'approved' AND ((media.local_development_approved = 1 AND ? = 1) OR media.owner_publication_status = 'approved')
      LEFT JOIN media_translations mediaTranslation ON mediaTranslation.media_id = media.asset_id AND mediaTranslation.locale = 'th-TH'
      WHERE item.scheduled_at >= ? AND item.scheduled_at < ?
        AND (? = '' OR item.channel = ?) AND (? = '' OR item.campaign_id = ?) AND (? = '' OR item.status = ?)
      ORDER BY item.scheduled_at, item.id LIMIT 500`;
    const result = await db.prepare(query).bind(Number(context.env.APP_ENV === "development"), new Date(fromDate).toISOString(), new Date(toDate).toISOString(), channel ?? "", channel ?? "", campaignId ?? "", campaignId ?? "", status ?? "", status ?? "").all<CalendarRow>();
    context.header("Cache-Control", "no-store");
    return context.json(CalendarListResponseSchema.parse({ items: result.results.map(toCalendarItem) }));
  } catch {
    return unavailable(context);
  }
});

marketingCalendarApi.post("/calendar", async (context) => {
  const access = await requireAccess(context, "campaigns:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = CalendarDraftInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.flatten().fieldErrors);
  const input = { ...parsed.data, scheduledAt: new Date(parsed.data.scheduledAt).toISOString() };
  const references = await validateReferences(context, input);
  if (references instanceof Response) return references;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const synthetic = context.env.APP_ENV === "development";
  const item: CalendarItem = {
    id, ...input, status: "draft", revision: 1, isSynthetic: synthetic, createdBy: access.user.id,
    assignedUserName: references.assignedUserName, mediaPreviewUrl: references.mediaPreviewUrl, mediaAlt: references.mediaAlt,
    campaignSlug: references.campaignSlug, campaignTitleTh: references.campaignTitleTh,
    reviewedBy: null, approvedAt: null, publishedAt: null, createdAt: now, updatedAt: now,
  };
  try {
    await db.batch([
      db.prepare(`INSERT INTO content_calendar (id, campaign_id, channel, content_type, scheduled_at, status, assigned_user_id, media_asset_id,
        title_th, title_en, caption_th, caption_en, hook_th, hook_en, cta_th, cta_en, hashtags_json, series, review_notes, revision,
        is_synthetic, created_by, created_at, updated_at)
        VALUES (
          ?, ?, ?, ?, ?, 'draft',
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          1, ?, ?, ?, ?
        )`)
        .bind(id, input.campaignId, input.channel, input.contentType, input.scheduledAt, input.assignedUserId, input.mediaAssetId,
          input.titleTh, input.titleEn, input.captionTh, input.captionEn, input.hookTh, input.hookEn, input.ctaTh, input.ctaEn,
          JSON.stringify(input.hashtags), input.series, input.reviewNotes, Number(synthetic), access.user.id, now, now),
      revisionInsert(db, item, access.user.id, context.get("requestId"), now),
      audit(context, access.user.id, id, "calendar.created", now, { revision: 1, state: "draft" }),
    ]);
    context.header("Cache-Control", "no-store");
    return context.json(CalendarItemResponseSchema.parse({ item }), 201);
  } catch (error) {
    return /constraint|unique/i.test(String(error)) ? conflict(context) : unavailable(context);
  }
});

marketingCalendarApi.put("/calendar/:id/content", async (context) => {
  const access = await requireAccess(context, "campaigns:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = CalendarEditInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.flatten().fieldErrors);
  const { expectedRevision, ...inputValue } = parsed.data;
  const input = { ...inputValue, scheduledAt: new Date(inputValue.scheduledAt).toISOString() };
  const id = context.req.param("id");
  const current = await readItem(db, id, context.env.APP_ENV === "development");
  if (!current) return notFound(context);
  if (current.status !== "draft" || current.revision !== expectedRevision) return conflict(context);
  const references = await validateReferences(context, input);
  if (references instanceof Response) return references;
  const now = new Date().toISOString();
  const item: CalendarItem = {
    ...current, ...input, ...references, id, status: "draft", revision: expectedRevision + 1, updatedAt: now,
  };
  try {
    const result = await db.batch([
      db.prepare(`UPDATE content_calendar SET campaign_id = ?, channel = ?, content_type = ?, scheduled_at = ?, assigned_user_id = ?, media_asset_id = ?,
        title_th = ?, title_en = ?, caption_th = ?, caption_en = ?, hook_th = ?, hook_en = ?, cta_th = ?, cta_en = ?, hashtags_json = ?, series = ?,
        review_notes = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND status = 'draft' AND revision = ?`)
        .bind(input.campaignId, input.channel, input.contentType, input.scheduledAt, input.assignedUserId, input.mediaAssetId,
          input.titleTh, input.titleEn, input.captionTh, input.captionEn, input.hookTh, input.hookEn, input.ctaTh, input.ctaEn,
          JSON.stringify(input.hashtags), input.series, input.reviewNotes, now, id, expectedRevision),
      revisionInsert(db, item, access.user.id, context.get("requestId"), now),
      audit(context, access.user.id, id, "calendar.content-updated", now, { revision: item.revision }),
    ]);
    if (result[0]?.meta.changes !== 1) return conflict(context);
    context.header("Cache-Control", "no-store");
    return context.json(CalendarItemResponseSchema.parse({ item }));
  } catch (error) {
    return /constraint|unique/i.test(String(error)) ? conflict(context) : unavailable(context);
  }
});

marketingCalendarApi.patch("/calendar/:id/schedule", async (context) => {
  const access = await requireAccess(context, "campaigns:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = CalendarRescheduleInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.flatten().fieldErrors);
  const current = await readItem(db, context.req.param("id"), context.env.APP_ENV === "development");
  if (!current) return notFound(context);
  if (current.status !== "draft" || current.revision !== parsed.data.expectedRevision) return conflict(context);
  const now = new Date().toISOString();
  const item: CalendarItem = { ...current, scheduledAt: new Date(parsed.data.scheduledAt).toISOString(), revision: current.revision + 1, updatedAt: now };
  try {
    const result = await db.batch([
      db.prepare(`UPDATE content_calendar SET scheduled_at = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND status = 'draft' AND revision = ?`)
        .bind(item.scheduledAt, now, item.id, parsed.data.expectedRevision),
      revisionInsert(db, item, access.user.id, context.get("requestId"), now),
      audit(context, access.user.id, item.id, "calendar.rescheduled", now, { revision: item.revision }),
    ]);
    if (result[0]?.meta.changes !== 1) return conflict(context);
    context.header("Cache-Control", "no-store");
    return context.json(CalendarItemResponseSchema.parse({ item }));
  } catch {
    return unavailable(context);
  }
});

marketingCalendarApi.post("/calendar/:id/:action", async (context) => {
  const action = context.req.param("action");
  if (action !== "submit" && action !== "approve" && action !== "record-publication") return notFound(context);
  const capability = action === "approve" || action === "record-publication" ? "campaigns:approve" : "campaigns:write";
  const access = await requireAccess(context, capability, true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = CalendarWorkflowInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.flatten().fieldErrors);
  const current = await readItem(db, context.req.param("id"), context.env.APP_ENV === "development");
  if (!current) return notFound(context);
  const transition = action === "submit" ? ["draft", "review"] as const
    : action === "approve" ? ["review", "approved"] as const : ["approved", "published"] as const;
  if (current.revision !== parsed.data.expectedRevision || current.status !== transition[0]) return conflict(context);
  const now = new Date().toISOString();
  const revision = current.revision + 1;
  const item: CalendarItem = {
    ...current, status: transition[1], revision, updatedAt: now,
    reviewedBy: action === "approve" ? access.user.id : current.reviewedBy,
    approvedAt: action === "approve" ? now : current.approvedAt,
    publishedAt: action === "record-publication" ? now : current.publishedAt,
  };
  const actionName = action === "record-publication" ? "calendar.publication-recorded" : `calendar.${action}ted`;
  try {
    const result = await db.batch([
      db.prepare(`UPDATE content_calendar SET status = ?, revision = revision + 1, updated_at = ?,
        reviewed_by = CASE WHEN ? = 'approve' THEN ? ELSE reviewed_by END,
        approved_at = CASE WHEN ? = 'approve' THEN ? ELSE approved_at END,
        published_at = CASE WHEN ? = 'record-publication' THEN ? ELSE published_at END
        WHERE id = ? AND status = ? AND revision = ?`)
        .bind(transition[1], now, action, access.user.id, action, now, action, now, item.id, transition[0], parsed.data.expectedRevision),
      revisionInsert(db, item, access.user.id, context.get("requestId"), now),
      audit(context, access.user.id, item.id, actionName, now, { from: transition[0], to: transition[1], revision }),
    ]);
    if (result[0]?.meta.changes !== 1) return conflict(context);
    context.header("Cache-Control", "no-store");
    return context.json(CalendarItemResponseSchema.parse({ item }));
  } catch {
    return conflict(context);
  }
});

marketingCalendarApi.get("/calendar/:id/revisions", async (context) => {
  const access = await requireAccess(context, "campaigns:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const itemId = context.req.param("id");
    const result = await db.prepare(`SELECT revision, state, snapshot_json AS snapshotJson, actor_id AS actorId, created_at AS createdAt
      FROM content_calendar_revisions WHERE item_id = ? ORDER BY revision DESC LIMIT 100`).bind(itemId)
      .all<{ revision: number; state: CalendarItem["status"]; snapshotJson: string; actorId: string; createdAt: string }>();
    if (!result.results.length) return notFound(context);
    return context.json(CalendarRevisionsSchema.parse({ itemId, revisions: result.results.map((row) => ({
      revision: row.revision, state: row.state, snapshot: JSON.parse(row.snapshotJson), actorId: row.actorId, createdAt: row.createdAt,
    })) }), 200, { "Cache-Control": "no-store" });
  } catch {
    return unavailable(context);
  }
});

async function validateReferences(context: RequestContext, input: CalendarDraftInput) {
  const db = context.env.DB!;
  const dev = Number(context.env.APP_ENV === "development");
  const [campaign, assigned, media] = await Promise.all([
    input.campaignId ? db.prepare(`SELECT campaign.slug, translation.title FROM campaigns campaign
      JOIN campaign_translations translation ON translation.campaign_id = campaign.id AND translation.locale = 'th-TH'
      WHERE campaign.id = ?`).bind(input.campaignId).first<{ slug: string; title: string }>() : null,
    input.assignedUserId ? db.prepare("SELECT display_name FROM users WHERE id = ? AND status = 'active'")
      .bind(input.assignedUserId).first<{ display_name: string }>() : null,
    input.mediaAssetId ? db.prepare(`SELECT asset.asset_id, '/media/assets/' || asset.asset_id AS url, translation.alt FROM media_asset_records asset
      JOIN media_translations translation ON translation.media_id = asset.asset_id AND translation.locale = 'th-TH' AND length(trim(translation.alt)) > 0
      WHERE asset.asset_id = ? AND asset.archived_at IS NULL AND asset.rights_state = 'approved'
        AND ((asset.local_development_approved = 1 AND ? = 1) OR asset.owner_publication_status = 'approved')`)
      .bind(input.mediaAssetId, dev).first<{ asset_id: string; url: string; alt: string }>() : null,
  ]);
  if (input.campaignId && !campaign) return notFound(context);
  if (input.assignedUserId && !assigned) return apiFailure(context, "INVALID_REQUEST", "Choose an active content owner.", 422);
  if (input.mediaAssetId && !media) return apiFailure(context, "INVALID_REQUEST", "Choose a reviewed media asset available for this environment.", 422);
  return {
    campaignSlug: campaign?.slug ?? null, campaignTitleTh: campaign?.title ?? null,
    assignedUserName: assigned?.display_name ?? null,
    mediaPreviewUrl: media?.url ?? null, mediaAlt: media?.alt ?? null,
  };
}

async function readItem(db: D1Database, id: string, dev: boolean): Promise<CalendarItem | undefined> {
  const result = await db.prepare(`${selectItem} WHERE item.id = ?`).bind(Number(dev), id).first<CalendarRow>();
  return result ? toCalendarItem(result) : undefined;
}

function toCalendarItem(row: CalendarRow): CalendarItem {
  return CalendarItemSchema.parse({ ...row, hashtags: JSON.parse(row.hashtagsJson), isSynthetic: Boolean(row.isSynthetic) });
}

function revisionInsert(db: D1Database, item: CalendarItem, actorId: string, requestId: string, now: string) {
  return db.prepare(`INSERT INTO content_calendar_revisions (item_id, revision, state, snapshot_json, actor_id, request_id, created_at)
    SELECT id, revision, status, ?, ?, ?, ? FROM content_calendar WHERE id = ? AND revision = ?`)
    .bind(JSON.stringify(item), actorId, requestId, now, item.id, item.revision);
}

function audit(context: RequestContext, actorId: string, id: string, action: string, now: string, details: Record<string, unknown>) {
  return context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES (?, ?, ?, 'content-calendar', ?, ?, ?, ?)`).bind(crypto.randomUUID(), actorId, action, id, context.get("requestId"), now, JSON.stringify(details));
}

async function requireAccess(context: RequestContext, capability: string, mutation = false) {
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local development workspace.", 401);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot perform that action.", 403);
  return actor;
}

async function readJson(context: RequestContext): Promise<unknown | Response> {
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "INVALID_REQUEST", "A JSON request body is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 24_576);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The calendar item is too large.", 413);
  return body.kind === "valid" ? body.value : null;
}

function invalid(context: RequestContext, fields: Record<string, string[] | undefined>) {
  return apiFailure(context, "INVALID_REQUEST", "Review the content calendar item and try again.", 422,
    Object.fromEntries(Object.entries(fields).filter((entry): entry is [string, string[]] => Boolean(entry[1]))));
}
function conflict(context: RequestContext) { return apiFailure(context, "CONFLICT", "This calendar item changed or its state does not allow the action. Reload and review it.", 409); }
function notFound(context: RequestContext) { return apiFailure(context, "NOT_FOUND", "The content calendar item was not found.", 404); }
function unavailable(context: RequestContext) { return apiFailure(context, "SERVICE_UNAVAILABLE", "Content calendar data is temporarily unavailable.", 503); }
