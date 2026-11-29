import { Hono } from "hono";
import {
  AdminVouchersSchema, PublicPromotionsSchema, VoucherCodeInputSchema, VoucherIssueInputSchema,
  VoucherIssueResultSchema, VoucherRedeemInputSchema, VoucherRedemptionReceiptSchema,
  VoucherStateInputSchema, VoucherVerificationSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, isLocalDevelopment, type RequestContext, type RequestEnvironment, validCsrf } from "./auth";

export const marketingVouchersApi = new Hono<RequestEnvironment>();

marketingVouchersApi.get("/public/promotions", async (context) => {
  const locale = context.req.query("locale") ?? "th-TH";
  if (locale !== "th-TH" && locale !== "en") return failure(context, "INVALID_REQUEST", "The requested language is not available.", 400);
  if (!context.env.DB) return unavailable(context);
  try {
    const now = new Date().toISOString();
    const local = Number(isLocalDevelopment(context));
    const result = await context.env.DB.prepare(`SELECT c.slug, c.start_at AS startAt, c.end_at AS endAt,
      c.is_synthetic AS synthetic, t.title, t.description, t.offer_terms AS offerTerms
      FROM campaigns c JOIN campaign_translations t ON t.campaign_id = c.id
      WHERE c.status = 'active' AND c.promotion_public_display = 1 AND c.start_at <= ? AND c.end_at > ?
        AND t.locale = ? AND length(trim(COALESCE(t.offer_terms, ''))) > 0
        AND (EXISTS (SELECT 1 FROM campaign_translations other WHERE other.campaign_id = c.id AND other.locale != t.locale AND length(trim(COALESCE(other.offer_terms, ''))) > 0))
        AND ((c.is_synthetic = 1 AND ? = 1) OR (c.is_synthetic = 0 AND c.owner_publication_approved = 1))
      ORDER BY c.start_at, c.slug LIMIT 50`).bind(now, now, locale, local).all<{
        slug: string; startAt: string; endAt: string; synthetic: number; title: string; description: string; offerTerms: string;
      }>();
    context.header("Cache-Control", "no-store");
    return context.json(PublicPromotionsSchema.parse({ locale, items: result.results.map((item) => ({ ...item, synthetic: Boolean(item.synthetic) })) }));
  } catch {
    return unavailable(context);
  }
});

marketingVouchersApi.get("/admin/promotions/:campaignId/vouchers", async (context) => {
  const access = await requireAccess(context, "vouchers:read");
  if (access instanceof Response) return access;
  if (!context.env.DB) return unavailable(context);
  try {
    const campaignId = context.req.param("campaignId");
    const exists = await context.env.DB.prepare("SELECT 1 FROM campaigns WHERE id = ?").bind(campaignId).first();
    if (!exists) return failure(context, "NOT_FOUND", "The promotion was not found.", 404);
    const result = await context.env.DB.prepare(`SELECT v.id, v.code_hint AS codeHint, v.state, v.usage_limit AS usageLimit,
      (SELECT COUNT(*) FROM redemptions r WHERE r.voucher_id = v.id) AS redemptionCount,
      v.valid_from AS validFrom, v.valid_until AS validUntil, v.revision, v.created_at AS createdAt
      FROM vouchers v WHERE v.campaign_id = ? ORDER BY v.created_at DESC, v.id LIMIT 100`).bind(campaignId).all();
    context.header("Cache-Control", "no-store");
    return context.json(AdminVouchersSchema.parse({ campaignId, vouchers: result.results }));
  } catch {
    return unavailable(context);
  }
});

marketingVouchersApi.post("/admin/promotions/:campaignId/vouchers", async (context) => {
  const access = await requireAccess(context, "vouchers:write", true);
  if (access instanceof Response) return access;
  if (!context.env.DB) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = VoucherIssueInputSchema.safeParse(body);
  if (!parsed.success) return failure(context, "INVALID_REQUEST", "Review the voucher limits and dates.", 422);
  const campaignId = context.req.param("campaignId");
  const now = new Date().toISOString();
  const validFrom = new Date(parsed.data.validFrom).toISOString();
  const validUntil = new Date(parsed.data.validUntil).toISOString();
  const code = makeCode();
  const codeHash = await digest(code);
  const hex = code.slice(-4);
  const id = crypto.randomUUID();
  try {
    const result = await context.env.DB.batch([
      context.env.DB.prepare(`INSERT INTO vouchers
        (id, campaign_id, code_hash, code_hint, usage_limit, valid_from, valid_until, state, revision, created_by, created_at, updated_at)
        SELECT ?, c.id, ?, ?, ?, ?, ?, 'active', 1, ?, ?, ? FROM campaigns c
        WHERE c.id = ? AND c.revision = ? AND c.status IN ('approved', 'active') AND c.end_at > ?
          AND ? >= c.start_at AND ? <= c.end_at
          AND ((c.is_synthetic = 1 AND ? = 1) OR (c.promotion_public_display = 1 AND c.owner_publication_approved = 1))
          AND (SELECT COUNT(*) FROM campaign_translations t WHERE t.campaign_id = c.id AND length(trim(COALESCE(t.offer_terms, ''))) > 0) = 2
          AND (c.offer_redemption_limit IS NULL OR (SELECT COUNT(*) FROM redemptions r JOIN vouchers old ON old.id = r.voucher_id WHERE old.campaign_id = c.id) < c.offer_redemption_limit)`)
        .bind(id, codeHash, hex, parsed.data.usageLimit, validFrom, validUntil, access.user.id, now, now, campaignId,
          parsed.data.expectedCampaignRevision, now, validFrom, validUntil, Number(isLocalDevelopment(context))),
      context.env.DB.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'voucher.issued', 'voucher', id, ?, ?, ? FROM vouchers WHERE id = ?`)
        .bind(crypto.randomUUID(), access.user.id, context.get("requestId"), now,
          JSON.stringify({ campaignId, usageLimit: parsed.data.usageLimit, codeHint: hex }), id),
    ]);
    if (result[0]?.meta.changes !== 1) return failure(context, "CONFLICT", "The campaign is not active, approved for this environment, or within its remaining limit.", 409);
    context.header("Cache-Control", "no-store");
    return context.json(VoucherIssueResultSchema.parse({
      voucher: { id, codeHint: hex, state: "active", usageLimit: parsed.data.usageLimit, redemptionCount: 0, validFrom, validUntil, revision: 1, createdAt: now },
      code,
    }), 201);
  } catch (error) {
    return /constraint|unique/i.test(String(error)) ? failure(context, "CONFLICT", "The voucher could not be issued for the current campaign revision.", 409) : unavailable(context);
  }
});

marketingVouchersApi.post("/admin/vouchers/:id/:action", async (context) => {
  const action = context.req.param("action");
  if (action !== "pause" && action !== "resume" && action !== "archive") return failure(context, "NOT_FOUND", "The voucher action was not found.", 404);
  const access = await requireAccess(context, "vouchers:write", true);
  if (access instanceof Response) return access;
  if (!context.env.DB) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = VoucherStateInputSchema.safeParse(body);
  if (!parsed.success) return failure(context, "INVALID_REQUEST", "Reload the voucher before changing its state.", 422);
  const from = action === "resume" ? "paused" : action === "pause" ? "active" : null;
  const to = action === "pause" ? "paused" : action === "resume" ? "active" : "archived";
  const auditFrom = action === "archive" ? "active_or_paused" : from;
  const now = new Date().toISOString();
  const id = context.req.param("id");
  try {
    const result = await context.env.DB.batch([
      context.env.DB.prepare(`UPDATE vouchers SET state = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND ((? = 'archive' AND state IN ('active', 'paused')) OR state = ?)
          AND (? != 'active' OR EXISTS (
          SELECT 1 FROM campaigns c WHERE c.id = vouchers.campaign_id AND c.status IN ('approved', 'active') AND c.end_at > ?
            AND ((c.is_synthetic = 1 AND ? = 1) OR (c.promotion_public_display = 1 AND c.owner_publication_approved = 1))))`)
        .bind(to, now, id, parsed.data.expectedRevision, action, from, to, now, Number(isLocalDevelopment(context))),
      context.env.DB.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'voucher', id, ?, ?, ? FROM vouchers WHERE id = ? AND revision = ?`)
        .bind(crypto.randomUUID(), access.user.id, `voucher.${action}`, context.get("requestId"), now,
          JSON.stringify({ from: auditFrom, to }), id, parsed.data.expectedRevision + 1),
    ]);
    if (result[0]?.meta.changes !== 1) return failure(context, "CONFLICT", "The voucher changed or cannot enter that state.", 409);
    return context.json({ id, state: to, revision: parsed.data.expectedRevision + 1 }, 200, { "Cache-Control": "no-store" });
  } catch {
    return unavailable(context);
  }
});

marketingVouchersApi.post("/staff/vouchers/verify", async (context) => {
  const access = await requireAccess(context, "vouchers:redeem", true);
  if (access instanceof Response) return access;
  if (!context.env.DB) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = VoucherCodeInputSchema.safeParse(body);
  if (!parsed.success) return failure(context, "INVALID_REQUEST", "Enter a voucher code in the shown format.", 422);
  try {
    const row = await findEligibleVoucher(context, await digest(parsed.data.code));
    if (!row) return failure(context, "NOT_FOUND", "This voucher is invalid or unavailable.", 404);
    const remaining = Math.max(0, Math.min(row.usageLimit - row.voucherCount,
      row.campaignLimit === null ? Number.MAX_SAFE_INTEGER : row.campaignLimit - row.campaignCount));
    if (remaining < 1) return failure(context, "CONFLICT", "This voucher has reached its redemption limit.", 409);
    context.header("Cache-Control", "no-store");
    return context.json(VoucherVerificationSchema.parse({ valid: true, codeHint: row.codeHint, title: row.title,
      offerTerms: row.offerTerms, remainingUses: remaining, validUntil: row.validUntil, synthetic: Boolean(row.synthetic) }));
  } catch {
    return unavailable(context);
  }
});

marketingVouchersApi.post("/staff/vouchers/redeem", async (context) => {
  const access = await requireAccess(context, "vouchers:redeem", true);
  if (access instanceof Response) return access;
  if (!context.env.DB) return unavailable(context);
  const body = await readJson(context);
  if (body instanceof Response) return body;
  const parsed = VoucherRedeemInputSchema.safeParse(body);
  if (!parsed.success) return failure(context, "INVALID_REQUEST", "Review the voucher code and redemption reference.", 422);
  const codeHash = await digest(parsed.data.code);
  const existing = await readIdempotentReceipt(context, parsed.data.idempotencyKey);
  if (existing) return existing.actorId === access.user.id && existing.codeHash === codeHash
    ? context.json(existing.receipt, 200, { "Cache-Control": "no-store" })
    : failure(context, "CONFLICT", "This redemption key was already used for another attempt.", 409);
  const now = new Date().toISOString();
  const redemptionId = crypto.randomUUID();
  try {
    const result = await context.env.DB.batch([
      context.env.DB.prepare(`INSERT INTO redemptions (id, voucher_id, idempotency_key, transaction_ref, actor_id, request_id, redeemed_at)
        SELECT ?, v.id, ?, ?, ?, ?, ? FROM vouchers v JOIN campaigns c ON c.id = v.campaign_id
        WHERE v.code_hash = ? AND v.state = 'active' AND v.valid_from <= ? AND v.valid_until > ?
          AND c.status = 'active' AND c.start_at <= ? AND c.end_at > ?
          AND ((c.is_synthetic = 1 AND ? = 1) OR (c.promotion_public_display = 1 AND c.owner_publication_approved = 1))
          AND (SELECT COUNT(*) FROM campaign_translations t WHERE t.campaign_id = c.id AND length(trim(COALESCE(t.offer_terms, ''))) > 0) = 2
          AND (SELECT COUNT(*) FROM redemptions r WHERE r.voucher_id = v.id) < v.usage_limit
          AND (c.offer_redemption_limit IS NULL OR (SELECT COUNT(*) FROM redemptions r JOIN vouchers old ON old.id = r.voucher_id WHERE old.campaign_id = c.id) < c.offer_redemption_limit)`)
        .bind(redemptionId, parsed.data.idempotencyKey, parsed.data.transactionRef ?? null, access.user.id,
          context.get("requestId"), now, codeHash, now, now, now, now, Number(isLocalDevelopment(context))),
      context.env.DB.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'voucher.redeemed', 'voucher', voucher_id, ?, ?, ? FROM redemptions WHERE id = ?`)
        .bind(crypto.randomUUID(), access.user.id, context.get("requestId"), now, JSON.stringify({ redemptionId }), redemptionId),
    ]);
    if (result[0]?.meta.changes !== 1) return failure(context, "CONFLICT", "This voucher is invalid, expired, inactive, or already at its limit.", 409);
    const receipt = VoucherRedemptionReceiptSchema.parse({ redemptionId, codeHint: parsed.data.code.slice(-4), redeemedAt: now });
    context.header("Cache-Control", "no-store");
    return context.json(receipt, 201);
  } catch (error) {
    if (/unique|constraint/i.test(String(error))) {
      const replay = await readIdempotentReceipt(context, parsed.data.idempotencyKey);
      if (replay?.actorId === access.user.id && replay.codeHash === codeHash) return context.json(replay.receipt, 200, { "Cache-Control": "no-store" });
      return failure(context, "CONFLICT", "This voucher or redemption key was already used.", 409);
    }
    return unavailable(context);
  }
});

type EligibleVoucher = {
  codeHash: string; codeHint: string; title: string; offerTerms: string; validUntil: string;
  usageLimit: number; voucherCount: number; campaignLimit: number | null; campaignCount: number; synthetic: number;
};

async function findEligibleVoucher(context: RequestContext, codeHash: string) {
  const now = new Date().toISOString();
  return context.env.DB!.prepare(`SELECT v.code_hash AS codeHash, v.code_hint AS codeHint, v.usage_limit AS usageLimit,
    v.valid_until AS validUntil, c.offer_redemption_limit AS campaignLimit, c.is_synthetic AS synthetic,
    t.title, t.offer_terms AS offerTerms,
    (SELECT COUNT(*) FROM redemptions r WHERE r.voucher_id = v.id) AS voucherCount,
    (SELECT COUNT(*) FROM redemptions r JOIN vouchers old ON old.id = r.voucher_id WHERE old.campaign_id = c.id) AS campaignCount
    FROM vouchers v JOIN campaigns c ON c.id = v.campaign_id
    JOIN campaign_translations t ON t.campaign_id = c.id AND t.locale = 'th-TH'
    WHERE v.code_hash = ? AND v.state = 'active' AND v.valid_from <= ? AND v.valid_until > ?
      AND c.status = 'active' AND c.start_at <= ? AND c.end_at > ?
      AND ((c.is_synthetic = 1 AND ? = 1) OR (c.promotion_public_display = 1 AND c.owner_publication_approved = 1))
      AND length(trim(COALESCE(t.offer_terms, ''))) > 0
      AND (SELECT COUNT(*) FROM campaign_translations other WHERE other.campaign_id = c.id AND other.locale = 'en' AND length(trim(COALESCE(other.offer_terms, ''))) > 0) = 1
    LIMIT 1`).bind(codeHash, now, now, now, now, Number(isLocalDevelopment(context))).first<EligibleVoucher>();
}

async function readIdempotentReceipt(context: RequestContext, idempotencyKey: string) {
  const row = await context.env.DB!.prepare(`SELECT r.actor_id AS actorId, v.code_hash AS codeHash, v.code_hint AS codeHint,
    r.id AS redemptionId, r.redeemed_at AS redeemedAt FROM redemptions r JOIN vouchers v ON v.id = r.voucher_id
    WHERE r.idempotency_key = ?`).bind(idempotencyKey).first<{
      actorId: string; codeHash: string; codeHint: string; redemptionId: string; redeemedAt: string;
    }>();
  return row ? { actorId: row.actorId, codeHash: row.codeHash, receipt: VoucherRedemptionReceiptSchema.parse({
    redemptionId: row.redemptionId, codeHint: row.codeHint, redeemedAt: row.redeemedAt,
  }) } : null;
}

async function requireAccess(context: RequestContext, capability: string, mutation = false) {
  const actor = await getActor(context);
  if (!actor) return failure(context, "UNAUTHORIZED", "Sign in to the local development workspace.", 401);
  if (mutation && !validCsrf(context, actor)) return failure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  if (!hasCapability(actor, capability)) return failure(context, "FORBIDDEN", "This account cannot perform that action.", 403);
  return actor;
}

async function readJson(context: RequestContext): Promise<unknown | Response> {
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return failure(context, "INVALID_REQUEST", "A JSON request body is required.", 400);
  const body = await context.req.text();
  if (body.length > 4096) return failure(context, "PAYLOAD_TOO_LARGE", "The request is too large.", 413);
  try { return JSON.parse(body) as unknown; } catch { return null; }
}

function makeCode() {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `NONNA-${hex.match(/.{4}/g)!.join("-")}`;
}

async function digest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function failure(context: RequestContext, code: string, message: string, status: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 503) {
  return apiFailure(context, code, message, status);
}

function unavailable(context: RequestContext) { return failure(context, "SERVICE_UNAVAILABLE", "Voucher data is temporarily unavailable.", 503); }
