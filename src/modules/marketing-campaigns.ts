import { Hono } from "hono";
import {
  AdminCampaignMutationSchema,
  AdminCampaignRevisionsSchema,
  AdminCampaignSchema,
  AdminCampaignsResponseSchema,
  CampaignDraftInputSchema,
  CampaignEditInputSchema,
  CampaignWorkflowInputSchema,
  AnalyticsFunnelQuerySchema,
  MarketingOverviewSchema,
  type AdminCampaign,
  type CampaignDraftInput,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, type RequestContext, type RequestEnvironment, validCsrf } from "./auth";
import { analyticsPeriod } from "../marketing/analytics-period";
import { readBoundedJsonBody } from "./request-body";

export const marketingCampaignsApi = new Hono<RequestEnvironment>();

type CampaignRow = {
  id: string; slug: string; objective: string; targetAudience: string; startAt: string; endAt: string;
  budgetSatang: number | null; offerRedemptionLimit: number | null; promotionPublicDisplay: number;
  ownerPublicationApproved: number; isSynthetic: number; responsibleUserId: string | null; status: AdminCampaign["status"];
  revision: number; approvedBy: string | null; approvedAt: string | null; createdBy: string;
  createdAt: string; updatedAt: string; locale: "th-TH" | "en"; title: string;
  description: string; offerTerms: string | null; channelsJson: string;
};

const campaignSelect = `SELECT c.id, c.slug, c.objective, c.target_audience AS targetAudience,
  c.start_at AS startAt, c.end_at AS endAt, c.budget_satang AS budgetSatang,
  c.offer_redemption_limit AS offerRedemptionLimit, c.promotion_public_display AS promotionPublicDisplay,
  c.owner_publication_approved AS ownerPublicationApproved, c.is_synthetic AS isSynthetic,
  c.responsible_user_id AS responsibleUserId, c.status, c.revision,
  c.approved_by AS approvedBy, c.approved_at AS approvedAt, c.created_by AS createdBy,
  c.created_at AS createdAt, c.updated_at AS updatedAt,
  t.locale, t.title, t.description, t.offer_terms AS offerTerms,
  (SELECT json_group_array(channel) FROM campaign_channels cc WHERE cc.campaign_id = c.id) AS channelsJson
  FROM campaigns c JOIN campaign_translations t ON t.campaign_id = c.id`;

marketingCampaignsApi.get("/marketing/overview", async (context) => {
  const access = await requireAccess(context, "campaigns:read");
  if (access instanceof Response) return access;
  if (!hasCapability(access, "analytics:read")) return apiFailure(context, "FORBIDDEN", "This account cannot view marketing aggregates.", 403);
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const suppliedFrom = context.req.query("from");
  const suppliedTo = context.req.query("to");
  const range = suppliedFrom || suppliedTo ? { from: suppliedFrom, to: suppliedTo } : defaultOverviewRange();
  const parsedRange = AnalyticsFunnelQuerySchema.safeParse(range);
  if (!parsedRange.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid Bangkok date range of up to 93 days.", 400);
  const { from, to } = parsedRange.data;
  const window = analyticsPeriod(from, to);
  try {
    const [campaignRows, contentRows, engagementRows, redemptionRows] = await Promise.all([
      db.prepare(`SELECT is_synthetic AS synthetic, COUNT(*) AS total,
        SUM(status = 'draft') AS draft, SUM(status = 'approved') AS approved,
        SUM(status = 'active') AS active, SUM(status = 'ended') AS ended
        FROM campaigns WHERE start_at < ? AND end_at >= ? GROUP BY is_synthetic`)
        .bind(window.endUtc, window.startUtc).all<OverviewCampaignRow>(),
      db.prepare(`SELECT is_synthetic AS synthetic, COUNT(*) AS total,
        SUM(status = 'draft') AS draft, SUM(status = 'review') AS review,
        SUM(status = 'approved') AS approved, SUM(status = 'published') AS published
        FROM content_calendar WHERE scheduled_at >= ? AND scheduled_at < ? GROUP BY is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<OverviewContentRow>(),
      db.prepare(`SELECT is_synthetic AS synthetic,
        SUM(event_name = 'campaign_link_visit') AS campaignLinkOpens,
        SUM(event_name = 'qr_code_visit') AS qrCodeOpens
        FROM analytics_events WHERE provenance = 'server_redirect' AND received_at >= ? AND received_at < ?
        AND event_name IN ('campaign_link_visit', 'qr_code_visit') GROUP BY is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<OverviewEngagementRow>(),
      db.prepare(`SELECT campaign.is_synthetic AS synthetic, COUNT(*) AS total
        FROM redemptions redemption JOIN vouchers voucher ON voucher.id = redemption.voucher_id
        JOIN campaigns campaign ON campaign.id = voucher.campaign_id
        WHERE redemption.redeemed_at >= ? AND redemption.redeemed_at < ? GROUP BY campaign.is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<OverviewRedemptionRow>(),
    ]);
    const syntheticCampaigns = campaignRows.results.find((row) => row.synthetic === 1);
    const otherCampaigns = campaignRows.results.find((row) => row.synthetic === 0);
    const syntheticContent = contentRows.results.find((row) => row.synthetic === 1);
    const otherContent = contentRows.results.find((row) => row.synthetic === 0);
    const syntheticEngagement = engagementRows.results.find((row) => row.synthetic === 1);
    const otherEngagement = engagementRows.results.find((row) => row.synthetic === 0);
    const syntheticRedemptions = redemptionRows.results.find((row) => row.synthetic === 1)?.total ?? 0;
    const nonSyntheticRedemptions = redemptionRows.results.find((row) => row.synthetic === 0)?.total ?? 0;
    context.header("Cache-Control", "no-store");
    return context.json(MarketingOverviewSchema.parse({
      period: { from, to, timeZone: "Asia/Bangkok" },
      campaigns: {
        total: count(syntheticCampaigns?.total) + count(otherCampaigns?.total),
        draft: count(syntheticCampaigns?.draft) + count(otherCampaigns?.draft),
        approved: count(syntheticCampaigns?.approved) + count(otherCampaigns?.approved),
        active: count(syntheticCampaigns?.active) + count(otherCampaigns?.active),
        ended: count(syntheticCampaigns?.ended) + count(otherCampaigns?.ended),
        synthetic: count(syntheticCampaigns?.total), nonSynthetic: count(otherCampaigns?.total),
      },
      content: {
        total: count(syntheticContent?.total) + count(otherContent?.total),
        draft: count(syntheticContent?.draft) + count(otherContent?.draft),
        review: count(syntheticContent?.review) + count(otherContent?.review),
        approved: count(syntheticContent?.approved) + count(otherContent?.approved),
        published: count(syntheticContent?.published) + count(otherContent?.published),
        synthetic: count(syntheticContent?.total), nonSynthetic: count(otherContent?.total),
      },
      engagement: {
        campaignLinkOpens: count(syntheticEngagement?.campaignLinkOpens) + count(otherEngagement?.campaignLinkOpens),
        qrCodeOpens: count(syntheticEngagement?.qrCodeOpens) + count(otherEngagement?.qrCodeOpens),
        campaignLinkOpensSynthetic: count(syntheticEngagement?.campaignLinkOpens),
        campaignLinkOpensNonSynthetic: count(otherEngagement?.campaignLinkOpens),
        qrCodeOpensSynthetic: count(syntheticEngagement?.qrCodeOpens),
        qrCodeOpensNonSynthetic: count(otherEngagement?.qrCodeOpens),
      },
      redemptions: {
        total: count(syntheticRedemptions) + count(nonSyntheticRedemptions),
        synthetic: count(syntheticRedemptions), nonSynthetic: count(nonSyntheticRedemptions),
      },
      campaignRevenue: { status: "unavailable", revenueSatang: null },
    }));
  } catch {
    return unavailable(context);
  }
});

type OverviewCampaignRow = { synthetic: number; total: number; draft: number | null; approved: number | null; active: number | null; ended: number | null };
type OverviewContentRow = { synthetic: number; total: number; draft: number | null; review: number | null; approved: number | null; published: number | null };
type OverviewEngagementRow = { synthetic: number; campaignLinkOpens: number | null; qrCodeOpens: number | null };
type OverviewRedemptionRow = { synthetic: number; total: number };

function count(value: number | null | undefined) { return value == null ? 0 : Number(value); }

function defaultOverviewRange() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date());
  const part = (type: "year" | "month" | "day") => parts.find((item) => item.type === type)?.value ?? "";
  const to = `${part("year")}-${part("month")}-${part("day")}`;
  const from = new Date(Date.parse(`${to}T00:00:00.000Z`) - 29 * 86_400_000).toISOString().slice(0, 10);
  return { from, to };
}

marketingCampaignsApi.get("/campaigns", async (context) => {
  const access = await requireAccess(context, "campaigns:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const result = await db.prepare(`${campaignSelect} ORDER BY c.updated_at DESC, c.id, t.locale LIMIT 200`).all<CampaignRow>();
    context.header("Cache-Control", "no-store");
    return context.json(AdminCampaignsResponseSchema.parse({ campaigns: groupCampaignRows(result.results) }));
  } catch {
    return unavailable(context);
  }
});

marketingCampaignsApi.post("/campaigns", async (context) => {
  const access = await requireAccess(context, "campaigns:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = CampaignDraftInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.flatten().fieldErrors);
  const input = normalizeDates(parsed.data);
  try {
    if (await db.prepare("SELECT 1 AS found FROM campaigns WHERE slug = ?").bind(input.slug).first()) {
      return apiFailure(context, "CONFLICT", "A campaign already uses this slug.", 409);
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const campaign = campaignFromInput({ ...input, id, ownerPublicationApproved: false, status: "draft", revision: 1, approvedBy: null, approvedAt: null, createdBy: access.user.id, createdAt: now, updatedAt: now });
    const statements = [
      db.prepare(`INSERT INTO campaigns (id, slug, objective, target_audience, start_at, end_at, budget_satang, responsible_user_id,
        offer_redemption_limit, promotion_public_display, is_synthetic, status, revision, approved_by, approved_at, created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 1, NULL, NULL, ?, ?, ?)`)
        .bind(id, input.slug, input.objective, input.targetAudience, input.startAt, input.endAt, input.budgetSatang, input.responsibleUserId,
          input.offerRedemptionLimit, Number(input.promotionPublicDisplay), Number(input.isSynthetic), access.user.id, now, now),
      ...input.translations.map((translation) => db.prepare(`INSERT INTO campaign_translations (campaign_id, locale, title, description, offer_terms)
        VALUES (?, ?, ?, ?, ?)`).bind(id, translation.locale, translation.title, translation.description, translation.offerTerms)),
      ...input.channels.map((channel) => db.prepare("INSERT INTO campaign_channels (campaign_id, channel) VALUES (?, ?)").bind(id, channel)),
      db.prepare(`INSERT INTO campaign_revisions (campaign_id, revision, state, snapshot_json, actor_id, request_id, created_at)
        VALUES (?, 1, 'draft', ?, ?, ?, ?)`).bind(id, JSON.stringify(campaign), access.user.id, context.get("requestId"), now),
      audit(context, access.user.id, id, "campaign.created", now, { revision: 1, state: "draft" }),
    ];
    await db.batch(statements);
    const saved = await readCampaign(db, id);
    if (!saved) return unavailable(context);
    context.header("Cache-Control", "no-store");
    return context.json(AdminCampaignMutationSchema.parse({ campaign: saved }), 201);
  } catch (error) {
    return isConstraint(error) ? apiFailure(context, "CONFLICT", "The campaign conflicts with an existing record.", 409) : unavailable(context);
  }
});

marketingCampaignsApi.put("/campaigns/:id", async (context) => {
  const access = await requireAccess(context, "campaigns:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = CampaignEditInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.flatten().fieldErrors);
  const { expectedRevision, ...draft } = parsed.data;
  const input = normalizeDates(draft);
  const id = context.req.param("id");
  try {
    const existing = await readCampaign(db, id);
    if (!existing) return apiFailure(context, "NOT_FOUND", "The campaign was not found.", 404);
    if (existing.status !== "draft" || existing.revision !== expectedRevision) return conflict(context);
    const now = new Date().toISOString();
    const snapshot = campaignFromInput({ ...input, id, status: "draft", revision: expectedRevision + 1,
      approvedBy: existing.approvedBy, approvedAt: existing.approvedAt, createdBy: existing.createdBy,
      ownerPublicationApproved: existing.ownerPublicationApproved, createdAt: existing.createdAt, updatedAt: now });
    const result = await db.batch([
      db.prepare(`UPDATE campaigns SET slug = ?, objective = ?, target_audience = ?, start_at = ?, end_at = ?,
      budget_satang = ?, offer_redemption_limit = ?, promotion_public_display = ?, is_synthetic = ?, responsible_user_id = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND status = 'draft' AND revision = ?`)
        .bind(input.slug, input.objective, input.targetAudience, input.startAt, input.endAt, input.budgetSatang, input.offerRedemptionLimit,
          Number(input.promotionPublicDisplay), Number(input.isSynthetic), input.responsibleUserId, now, id, expectedRevision),
      ...input.translations.map((translation) => db.prepare(`UPDATE campaign_translations SET title = ?, description = ?, offer_terms = ?
        WHERE campaign_id = ? AND locale = ? AND EXISTS (SELECT 1 FROM campaigns WHERE id = ? AND revision = ? AND status = 'draft')`)
        .bind(translation.title, translation.description, translation.offerTerms, id, translation.locale, id, expectedRevision + 1)),
      db.prepare("DELETE FROM campaign_channels WHERE campaign_id = ? AND EXISTS (SELECT 1 FROM campaigns WHERE id = ? AND revision = ? AND status = 'draft')")
        .bind(id, id, expectedRevision + 1),
      ...input.channels.map((channel) => db.prepare(`INSERT INTO campaign_channels (campaign_id, channel)
        SELECT ?, ? WHERE EXISTS (SELECT 1 FROM campaigns WHERE id = ? AND revision = ? AND status = 'draft')`)
        .bind(id, channel, id, expectedRevision + 1)),
      db.prepare(`INSERT INTO campaign_revisions (campaign_id, revision, state, snapshot_json, actor_id, request_id, created_at)
        SELECT id, revision, status, ?, ?, ?, ? FROM campaigns WHERE id = ? AND revision = ? AND status = 'draft'`)
        .bind(JSON.stringify(snapshot), access.user.id, context.get("requestId"), now, id, expectedRevision + 1),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'campaign.updated', 'campaign', id, ?, ?, ? FROM campaigns WHERE id = ? AND revision = ?`)
        .bind(crypto.randomUUID(), access.user.id, context.get("requestId"), now, JSON.stringify({ revision: expectedRevision + 1 }), id, expectedRevision + 1),
    ]);
    if (result[0]?.meta.changes !== 1) return conflict(context);
    const saved = await readCampaign(db, id);
    if (!saved) return unavailable(context);
    context.header("Cache-Control", "no-store");
    return context.json(AdminCampaignMutationSchema.parse({ campaign: saved }));
  } catch (error) {
    return isConstraint(error) ? apiFailure(context, "CONFLICT", "The campaign revision or slug changed. Reload before saving.", 409) : unavailable(context);
  }
});

marketingCampaignsApi.post("/campaigns/:id/:action", async (context) => {
  const action = context.req.param("action");
  if (action !== "approve" && action !== "activate" && action !== "end") {
    return apiFailure(context, "NOT_FOUND", "The requested campaign action was not found.", 404);
  }
  const access = await requireAccess(context, "campaigns:approve", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = CampaignWorkflowInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.flatten().fieldErrors);
  const id = context.req.param("id");
  const current = await readCampaign(db, id);
  if (!current) return apiFailure(context, "NOT_FOUND", "The campaign was not found.", 404);
  const { expectedRevision } = parsed.data;
  if (action === "approve" && current.promotionPublicDisplay && current.translations.some((translation) => !translation.offerTerms?.trim())) {
    return apiFailure(context, "INVALID_REQUEST", "Both Thai and English offer terms are required before approving a displayed promotion.", 422);
  }
  const transition = action === "approve" ? ["draft", "approved"] as const : action === "activate" ? ["approved", "active"] as const : ["active", "ended"] as const;
  if (current.revision !== expectedRevision || current.status !== transition[0]) return conflict(context);
  const now = new Date().toISOString();
  const revision = expectedRevision + 1;
  const snapshot: AdminCampaign = { ...current, revision, status: transition[1], updatedAt: now,
    approvedBy: action === "approve" ? access.user.id : current.approvedBy,
    approvedAt: action === "approve" ? now : current.approvedAt };
  const auditAction = { approve: "campaign.approved", activate: "campaign.activated", end: "campaign.ended" }[action];
  try {
    const result = await db.batch([
      db.prepare(`UPDATE campaigns SET status = ?, revision = revision + 1, updated_at = ?,
        approved_by = CASE WHEN ? = 'approve' THEN ? ELSE approved_by END,
        approved_at = CASE WHEN ? = 'approve' THEN ? ELSE approved_at END
        WHERE id = ? AND status = ? AND revision = ?`)
        .bind(transition[1], now, action, access.user.id, action, now, id, transition[0], expectedRevision),
      db.prepare(`INSERT INTO campaign_revisions (campaign_id, revision, state, snapshot_json, actor_id, request_id, created_at)
        SELECT id, revision, status, ?, ?, ?, ? FROM campaigns WHERE id = ? AND revision = ? AND status = ?`)
        .bind(JSON.stringify(snapshot), access.user.id, context.get("requestId"), now, id, revision, transition[1]),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'campaign', id, ?, ?, ? FROM campaigns WHERE id = ? AND revision = ?`)
        .bind(crypto.randomUUID(), access.user.id, auditAction, context.get("requestId"), now, JSON.stringify({ from: transition[0], to: transition[1], revision }), id, revision),
    ]);
    if (!result[0]?.meta.changes) return conflict(context);
    const saved = await readCampaign(db, id);
    if (!saved) return unavailable(context);
    context.header("Cache-Control", "no-store");
    return context.json(AdminCampaignMutationSchema.parse({ campaign: saved }));
  } catch (error) {
    return isConstraint(error) ? conflict(context) : unavailable(context);
  }
});

marketingCampaignsApi.get("/campaigns/:id/revisions", async (context) => {
  const access = await requireAccess(context, "campaigns:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const id = context.req.param("id");
    const result = await db.prepare(`SELECT revision, state, snapshot_json AS snapshotJson,
      actor_id AS actorId, created_at AS createdAt FROM campaign_revisions WHERE campaign_id = ? ORDER BY revision DESC LIMIT 100`)
      .bind(id).all<{ revision: number; state: AdminCampaign["status"]; snapshotJson: string; actorId: string; createdAt: string }>();
    const revisions = result.results.map((row) => ({
      revision: row.revision, state: row.state, snapshot: JSON.parse(row.snapshotJson), actorId: row.actorId, createdAt: row.createdAt,
    }));
    context.header("Cache-Control", "no-store");
    return context.json(AdminCampaignRevisionsSchema.parse({ campaignId: id, revisions }));
  } catch {
    return unavailable(context);
  }
});

async function requireAccess(context: RequestContext, capability: string, mutation = false) {
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local development workspace.", 401);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot perform that action.", 403);
  return actor;
}

async function readJson(context: RequestContext): Promise<unknown | Response> {
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "INVALID_REQUEST", "A JSON request body is required.", 400);
  }
  const body = await readBoundedJsonBody(context.req.raw, 16_384);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The campaign request is too large.", 413);
  return body.kind === "valid" ? body.value : null;
}

function invalid(context: RequestContext, fieldErrors: Record<string, string[] | undefined>) {
  return apiFailure(context, "INVALID_REQUEST", "Review the campaign details and try again.", 422,
    Object.fromEntries(Object.entries(fieldErrors).filter((entry): entry is [string, string[]] => Boolean(entry[1]))));
}

function conflict(context: RequestContext) {
  return apiFailure(context, "CONFLICT", "The campaign changed or its current state does not allow this action. Reload and review it.", 409);
}

function unavailable(context: RequestContext) {
  return apiFailure(context, "SERVICE_UNAVAILABLE", "Campaign data is temporarily unavailable.", 503);
}

function isConstraint(error: unknown) {
  return /constraint|unique/i.test(String(error));
}

function normalizeDates(input: CampaignDraftInput): CampaignDraftInput {
  return { ...input, startAt: new Date(input.startAt).toISOString(), endAt: new Date(input.endAt).toISOString() };
}

function campaignFromInput(fields: AdminCampaign): AdminCampaign {
  return AdminCampaignSchema.parse(fields);
}

function groupCampaignRows(rows: CampaignRow[]): AdminCampaign[] {
  const campaigns = new Map<string, Record<string, unknown> & { translations: unknown[] }>();
  for (const row of rows) {
    let campaign = campaigns.get(row.id);
    if (!campaign) {
      let channels: unknown;
      try { channels = JSON.parse(row.channelsJson); } catch { throw new Error("Stored campaign channels are invalid."); }
      campaign = {
        id: row.id, slug: row.slug, objective: row.objective, targetAudience: row.targetAudience,
        startAt: row.startAt, endAt: row.endAt, budgetSatang: row.budgetSatang,
        offerRedemptionLimit: row.offerRedemptionLimit, promotionPublicDisplay: Boolean(row.promotionPublicDisplay),
        ownerPublicationApproved: Boolean(row.ownerPublicationApproved), isSynthetic: Boolean(row.isSynthetic),
        responsibleUserId: row.responsibleUserId, status: row.status, revision: row.revision,
        approvedBy: row.approvedBy, approvedAt: row.approvedAt, createdBy: row.createdBy,
        createdAt: row.createdAt, updatedAt: row.updatedAt, channels, translations: [],
      };
      campaigns.set(row.id, campaign);
    }
    campaign.translations.push({ locale: row.locale, title: row.title, description: row.description, offerTerms: row.offerTerms });
  }
  return [...campaigns.values()].map((campaign) => AdminCampaignSchema.parse(campaign));
}

async function readCampaign(db: D1Database, id: string): Promise<AdminCampaign | undefined> {
  const result = await db.prepare(`${campaignSelect} WHERE c.id = ? ORDER BY t.locale`).bind(id).all<CampaignRow>();
  return groupCampaignRows(result.results)[0];
}

function audit(context: RequestContext, actorId: string, id: string, action: string, now: string, details: Record<string, unknown>) {
  return context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES (?, ?, ?, 'campaign', ?, ?, ?, ?)`).bind(crypto.randomUUID(), actorId, action, id, context.get("requestId"), now, JSON.stringify(details));
}
