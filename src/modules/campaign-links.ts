import { Hono } from "hono";
import {
  AdminCampaignLinkSchema,
  AdminCampaignLinksSchema,
  CampaignLinkContentIdSchema,
  CampaignLinkCreateInputSchema,
  CampaignLinkMutationSchema,
  CampaignLinkStateInputSchema,
  CampaignLinkStateResultSchema,
} from "../../packages/contracts/src";
import { buildCampaignTrackingDestination } from "../marketing/tracking-links";
import { recordCampaignLinkEvent } from "./analytics";
import { apiFailure, getActor, hasCapability, isLocalDevelopment, type RequestContext, type RequestEnvironment, validCsrf } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const campaignLinksApi = new Hono<RequestEnvironment>();
export const campaignLinkRedirectApi = new Hono<RequestEnvironment>();

campaignLinksApi.get("/campaign-links", async (context) => {
  const actor = await requireAccess(context, "campaigns:read");
  if (actor instanceof Response) return actor;
  if (!context.env.DB) return unavailable(context);
  try {
    const result = await context.env.DB.prepare(`SELECT l.id, l.code, l.campaign_id AS campaignId, c.slug AS campaignSlug,
      (SELECT title FROM campaign_translations WHERE campaign_id = c.id AND locale = 'th-TH') AS titleThai,
      (SELECT title FROM campaign_translations WHERE campaign_id = c.id AND locale = 'en') AS titleEnglish,
      l.source, l.medium, l.content_id AS contentId, l.destination_path AS destinationPath, l.state,
      l.revision, l.created_at AS createdAt
      FROM campaign_links l JOIN campaigns c ON c.id = l.campaign_id
      ORDER BY l.created_at DESC, l.id LIMIT 200`).all();
    context.header("Cache-Control", "no-store");
    return context.json(AdminCampaignLinksSchema.parse({ links: result.results }));
  } catch {
    return unavailable(context);
  }
});

campaignLinksApi.post("/campaign-links", async (context) => {
  const actor = await requireAccess(context, "campaigns:write", true);
  if (actor instanceof Response) return actor;
  if (!context.env.DB) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = CampaignLinkCreateInputSchema.safeParse(body);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a supported campaign, source and destination.", 422);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const code = crypto.randomUUID().replaceAll("-", "");
  const contentId = `link-${code}`;
  const local = Number(isLocalDevelopment(context));
  try {
    const result = await context.env.DB.batch([
      context.env.DB.prepare(`INSERT INTO campaign_links
        (id, code, campaign_id, source, medium, content_id, destination_path, state, revision, created_by, created_at, updated_at)
        SELECT ?, ?, c.id, ?, ?, ?, ?, 'active', 1, ?, ?, ? FROM campaigns c
        WHERE c.id = ? AND c.revision = ? AND c.status = 'active' AND c.start_at <= ? AND c.end_at > ?
          AND ((c.is_synthetic = 1 AND ? = 1) OR (c.is_synthetic = 0 AND c.owner_publication_approved = 1))`)
        .bind(id, code, parsed.data.source, parsed.data.medium, contentId, parsed.data.destinationPath,
          actor.user.id, now, now, parsed.data.campaignId, parsed.data.expectedCampaignRevision, now, now, local),
      context.env.DB.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'campaign_link.created', 'campaign_link', id, ?, ?, ? FROM campaign_links WHERE id = ?`)
        .bind(crypto.randomUUID(), actor.user.id, context.get("requestId"), now,
          JSON.stringify({ campaignId: parsed.data.campaignId, source: parsed.data.source, medium: parsed.data.medium, contentId, destinationPath: parsed.data.destinationPath }), id),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The campaign is not active, current, and eligible for links in this environment.", 409);
    const link = await readLink(context, id);
    if (!link) return unavailable(context);
    context.header("Cache-Control", "no-store");
    return context.json(CampaignLinkMutationSchema.parse({ link, path: `/r/${code}` }), 201);
  } catch (error) {
    return /constraint|unique/i.test(String(error)) ? apiFailure(context, "CONFLICT", "The link conflicts with an existing record.", 409) : unavailable(context);
  }
});

campaignLinksApi.post("/campaign-links/:id/:action", async (context) => {
  const action = context.req.param("action");
  if (action !== "pause" && action !== "resume" && action !== "archive") return apiFailure(context, "NOT_FOUND", "The link action was not found.", 404);
  const actor = await requireAccess(context, "campaigns:write", true);
  if (actor instanceof Response) return actor;
  if (!context.env.DB) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = CampaignLinkStateInputSchema.safeParse(body);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Reload this link before changing it.", 422);
  const from = action === "pause" ? "active" : action === "resume" ? "paused" : null;
  const to = action === "pause" ? "paused" : action === "resume" ? "active" : "archived";
  const now = new Date().toISOString();
  const id = context.req.param("id");
  try {
    const result = await context.env.DB.batch([
      context.env.DB.prepare(`UPDATE campaign_links SET state = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND ((? = 'archive' AND state IN ('active', 'paused')) OR state = ?)
          AND (? != 'active' OR EXISTS (SELECT 1 FROM campaigns c WHERE c.id = campaign_links.campaign_id
            AND c.status = 'active' AND c.start_at <= ? AND c.end_at > ?
            AND ((c.is_synthetic = 1 AND ? = 1) OR (c.is_synthetic = 0 AND c.owner_publication_approved = 1))))`)
        .bind(to, now, id, parsed.data.expectedRevision, action, from, to, now, now, Number(isLocalDevelopment(context))),
      context.env.DB.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'campaign_link', id, ?, ?, ? FROM campaign_links WHERE id = ? AND revision = ?`)
        .bind(crypto.randomUUID(), actor.user.id, `campaign_link.${action}`, context.get("requestId"), now,
          JSON.stringify({ state: to, revision: parsed.data.expectedRevision + 1 }), id, parsed.data.expectedRevision + 1),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The link changed or cannot enter that state. Reload and review it.", 409);
    context.header("Cache-Control", "no-store");
    return context.json(CampaignLinkStateResultSchema.parse({ id, state: to, revision: parsed.data.expectedRevision + 1 }));
  } catch {
    return unavailable(context);
  }
});

campaignLinkRedirectApi.get("/:code", async (context) => {
  const code = context.req.param("code");
  if (!/^[0-9a-f]{32}$/.test(code) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The tracking link was not found.", 404);
  try {
    const link = await context.env.DB.prepare(`SELECT l.id AS linkId, l.source, l.medium, l.content_id AS contentId, c.id AS campaignId,
      l.destination_path AS destinationPath, l.state AS linkState, c.slug AS campaignSlug,
      c.status AS campaignState, c.start_at AS startAt, c.end_at AS endAt, c.promotion_public_display AS promotionPublicDisplay,
      c.is_synthetic AS isSynthetic, c.owner_publication_approved AS ownerPublicationApproved
      FROM campaign_links l JOIN campaigns c ON c.id = l.campaign_id WHERE l.code = ? LIMIT 1`)
      .bind(code).first<{ source: string; medium: string; contentId: string; destinationPath: string; linkState: "active" | "paused" | "archived";
        linkId: string; campaignId: string; campaignSlug: string; campaignState: string; startAt: string; endAt: string; promotionPublicDisplay: number; isSynthetic: number; ownerPublicationApproved: number }>();
    if (!link || link.linkState === "archived" || (link.isSynthetic && !isLocalDevelopment(context))
      || (!link.isSynthetic && !link.ownerPublicationApproved)) return apiFailure(context, "NOT_FOUND", "The tracking link was not found.", 404);
    const now = new Date().toISOString();
    const expiredOffer = Boolean(link.promotionPublicDisplay) && (link.linkState !== "active" || link.campaignState !== "active" || link.startAt > now || link.endAt <= now);
    const destinationPath = expiredOffer ? (link.destinationPath.startsWith("/en/") ? "/en/promotions" : "/promotions") : link.destinationPath;
    const contentId = CampaignLinkContentIdSchema.safeParse(link.contentId);
    if (!contentId.success) return apiFailure(context, "NOT_FOUND", "The tracking link was not found.", 404);
    const destination = buildCampaignTrackingDestination({
      destinationPath, source: link.source, medium: link.medium, contentId: contentId.data,
      campaignId: link.campaignId, expiredOffer,
    });
    if (!destination) return apiFailure(context, "NOT_FOUND", "The tracking link was not found.", 404);
    if (context.req.header("dnt") !== "1" && context.req.header("sec-gpc") !== "1") {
      await recordCampaignLinkEvent(context.env, {
        eventName: link.medium === "qr-print" ? "qr_code_visit" : "campaign_link_visit",
        routeId: destinationPath.replace(/\/+$/, "") || "/",
        locale: destinationPath.startsWith("/en/") ? "en" : "th-TH",
        campaignId: link.campaignId,
        campaignLinkId: link.linkId,
      });
    }
    context.header("Cache-Control", "no-store");
    context.header("Referrer-Policy", "no-referrer");
    return context.redirect(destination, 302);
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
  const body = await readBoundedJsonBody(context.req.raw, 8192);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The link request is too large.", 413);
  return body.kind === "valid" ? body.value : null;
}

async function readLink(context: RequestContext, id: string) {
  const row = await context.env.DB!.prepare(`SELECT l.id, l.code, l.campaign_id AS campaignId, c.slug AS campaignSlug,
    (SELECT title FROM campaign_translations WHERE campaign_id = c.id AND locale = 'th-TH') AS titleThai,
    (SELECT title FROM campaign_translations WHERE campaign_id = c.id AND locale = 'en') AS titleEnglish,
    l.source, l.medium, l.content_id AS contentId, l.destination_path AS destinationPath, l.state,
    l.revision, l.created_at AS createdAt FROM campaign_links l JOIN campaigns c ON c.id = l.campaign_id
    WHERE l.id = ?`).bind(id).first();
  return row ? AdminCampaignLinkSchema.parse(row) : undefined;
}

function unavailable(context: RequestContext) {
  return apiFailure(context, "SERVICE_UNAVAILABLE", "Campaign link data is temporarily unavailable.", 503);
}
