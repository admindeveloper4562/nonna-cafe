import { Hono } from "hono";
import {
  AdminContactListSchema,
  ContactDispositionInputSchema,
  ContactDispositionResultSchema,
  ContactLegalHoldInputSchema,
  ContactMutationResultSchema,
  ContactReceiptSchema,
  ContactStatusInputSchema,
  ContactSubmissionSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const contactApi = new Hono<RequestEnvironment>();
const maxContactBody = 16 * 1024;
const contactPageSize = 100;
const contactRateWindowMs = 15 * 60_000;
const contactRateLimit = 3;
const retentionMs = 90 * 24 * 60 * 60_000;

contactApi.post("/contact", async (context) => {
  const db = context.env.DB;
  if (!db) return apiFailure(context, "SERVICE_UNAVAILABLE", "The contact service is unavailable.", 503);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the contact request as JSON.", 415);
  }
  const origin = context.req.header("origin");
  if (origin && origin !== new URL(context.req.url).origin) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!isUuidV4(idempotencyKey)) return apiFailure(context, "INVALID_REQUEST", "A request key is required for a safe retry.", 400);

  const body = await readBoundedJsonBody(context.req.raw, maxContactBody);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The contact message is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The contact request is not valid JSON.", 400);
  const parsed = ContactSubmissionSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the contact details and privacy notice.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "contact", [issue.message]])));
  const input = parsed.data;
  const keyHash = await digest(idempotencyKey);
  const hashSecret = context.env.RESERVATION_TOKEN_SECRET?.trim();
  if (!hashSecret && context.env.APP_ENV !== "development") return apiFailure(context, "SERVICE_UNAVAILABLE", "The contact service is unavailable.", 503);
  const payloadHash = await digest(`${hashSecret ?? "local-contact-key"}:${JSON.stringify(input)}`);
  const prior = await db.prepare(`SELECT public_reference AS reference, created_at AS createdAt, payload_hash AS payloadHash
    FROM contact_inquiries WHERE idempotency_key_hash = ?`).bind(keyHash)
    .first<{ reference: string; createdAt: string; payloadHash: string }>();
  if (prior) {
    if (prior.payloadHash !== payloadHash) return apiFailure(context, "CONFLICT", "This request key was already used for different contact details.", 409);
    context.header("Cache-Control", "no-store");
    return context.json(ContactReceiptSchema.parse({ reference: prior.reference, createdAt: prior.createdAt }));
  }
  const privacyRevision = await publishedPrivacyRevision(db, input.locale, context.env.APP_ENV);
  if (!privacyRevision) return apiFailure(context, "SERVICE_UNAVAILABLE", "The published privacy notice is unavailable. Contact submission is paused.", 503);
  if (input.privacyRevision !== privacyRevision) return apiFailure(context, "CONFLICT", "Review the current privacy notice before submitting.", 409);

  const now = new Date();
  const createdAt = now.toISOString();
  const ip = context.req.header("cf-connecting-ip")?.trim() || "local-development";
  const fingerprint = await digest(`${hashSecret ?? "local-contact-rate"}:${ip}`);
  const cutoff = new Date(now.getTime() - contactRateWindowMs).toISOString();
  await db.prepare("DELETE FROM contact_rate_limits WHERE window_started_at < ?").bind(cutoff).run();
  const limit = await db.prepare(`INSERT INTO contact_rate_limits (identifier_hash, window_started_at, attempts)
    VALUES (?, ?, 1) ON CONFLICT (identifier_hash) DO UPDATE SET
      window_started_at = CASE WHEN contact_rate_limits.window_started_at < ? THEN excluded.window_started_at ELSE contact_rate_limits.window_started_at END,
      attempts = CASE WHEN contact_rate_limits.window_started_at < ? THEN 1 ELSE contact_rate_limits.attempts + 1 END
    WHERE contact_rate_limits.window_started_at < ? OR contact_rate_limits.attempts < ?`)
    .bind(fingerprint, createdAt, cutoff, cutoff, cutoff, contactRateLimit).run();
  if (limit.meta.changes !== 1) return apiFailure(context, "RATE_LIMITED", "Too many contact requests. Try again later.", 429);

  const id = crypto.randomUUID();
  const reference = `CNT-${crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
  const isSynthetic = context.env.APP_ENV !== "production";
  try {
    await db.batch([
      db.prepare(`INSERT INTO contact_inquiries
        (id, public_reference, idempotency_key_hash, payload_hash, locale, name, email, topic, message,
         privacy_revision, status, revision, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', 1, ?, ?, ?)`)
        .bind(id, reference, keyHash, payloadHash, input.locale, input.name, input.email, input.topic,
          input.message, privacyRevision, Number(isSynthetic), createdAt, createdAt),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, NULL, 'contact.submitted', 'contact', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM contact_inquiries WHERE id = ? AND revision = 1)`)
        .bind(crypto.randomUUID(), id, context.get("requestId"), createdAt,
          JSON.stringify({ reference, locale: input.locale, topic: input.topic, synthetic: isSynthetic }), id),
    ]);
  } catch {
    const raced = await db.prepare(`SELECT public_reference AS reference, created_at AS createdAt, payload_hash AS payloadHash
      FROM contact_inquiries WHERE idempotency_key_hash = ?`).bind(keyHash)
      .first<{ reference: string; createdAt: string; payloadHash: string }>();
    if (!raced || raced.payloadHash !== payloadHash) return apiFailure(context, "CONFLICT", "The contact request could not be safely retried.", 409);
    context.header("Cache-Control", "no-store");
    return context.json(ContactReceiptSchema.parse({ reference: raced.reference, createdAt: raced.createdAt }));
  }

  context.header("Cache-Control", "no-store");
  return context.json(ContactReceiptSchema.parse({ reference, createdAt }), 201);
});

contactApi.get("/admin/contacts", async (context) => {
  const actor = await authorize(context, "contacts:read");
  if (actor instanceof Response) return actor;
  const filter = context.req.query("status") ?? "active";
  const allowed = ["active", "new", "in_progress", "resolved", "spam", "disposed", "all"];
  if (!allowed.includes(filter)) return apiFailure(context, "INVALID_REQUEST", "Choose a valid contact status.", 400);
  const offsetInput = context.req.query("offset") ?? "0";
  if (!/^(0|[1-9][0-9]{0,6})$/.test(offsetInput)) return apiFailure(context, "INVALID_REQUEST", "Choose a valid contact page.", 400);
  const offset = Number(offsetInput);
  const predicate = filter === "active" ? "status IN ('new', 'in_progress')"
    : filter === "all" ? "1 = 1" : "status = ?";
  const bindings = filter === "active" || filter === "all" ? [] : [filter];
  const [rows, count] = await Promise.all([
    context.env.DB!.prepare(`SELECT id, public_reference AS reference, locale, name, email, topic, message,
        privacy_revision AS privacyRevision, status, revision, is_synthetic AS synthetic, legal_hold AS legalHold,
        created_at AS createdAt, updated_at AS updatedAt, resolved_at AS resolvedAt,
        retention_eligible_at AS retentionEligibleAt FROM contact_inquiries WHERE ${predicate}
      ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'resolved' THEN 2 WHEN 'spam' THEN 3 ELSE 4 END,
        created_at DESC, id DESC LIMIT ? OFFSET ?`).bind(...bindings, contactPageSize, offset).all<Record<string, unknown>>(),
    context.env.DB!.prepare(`SELECT COUNT(*) AS total FROM contact_inquiries WHERE ${predicate}`).bind(...bindings).first<{ total: number }>(),
  ]);
  context.header("Cache-Control", "no-store");
  return context.json(AdminContactListSchema.parse({
    items: rows.results.map((row) => ({ ...row, synthetic: Boolean(row.synthetic), legalHold: Boolean(row.legalHold),
      resolvedAt: row.resolvedAt ?? null, retentionEligibleAt: row.retentionEligibleAt ?? null })),
    total: count?.total ?? 0, offset, limit: contactPageSize,
  }));
});

contactApi.post("/admin/contacts/:id/status", async (context) => {
  const access = await authorize(context, "contacts:manage", true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 1024);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "The contact status is invalid.", body.kind === "too-large" ? 413 : 400);
  const parsed = ContactStatusInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid contact status and revision.", 422);
  const id = context.req.param("id");
  const now = new Date();
  const updatedAt = now.toISOString();
  const resolvedAt = parsed.data.status === "resolved" ? updatedAt : null;
  const retentionEligibleAt = resolvedAt ? new Date(now.getTime() + retentionMs).toISOString() : null;
  const result = await context.env.DB!.batch([
    context.env.DB!.prepare(`UPDATE contact_inquiries SET status = ?, revision = revision + 1,
      updated_at = ?, resolved_at = ?, retention_eligible_at = ?
      WHERE id = ? AND revision = ? AND status <> 'disposed' AND status <> ?`)
      .bind(parsed.data.status, updatedAt, resolvedAt, retentionEligibleAt, id, parsed.data.expectedRevision, parsed.data.status),
    context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'contact.status_changed', 'contact', ?, ?, ?, ? WHERE changes() = 1 AND EXISTS
        (SELECT 1 FROM contact_inquiries WHERE id = ? AND revision = ? AND status = ?)`)
      .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), updatedAt,
        JSON.stringify({ status: parsed.data.status, revision: parsed.data.expectedRevision + 1 }),
        id, parsed.data.expectedRevision + 1, parsed.data.status),
  ]);
  if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The contact changed or is no longer available.", 409);
  context.header("Cache-Control", "no-store");
  return context.json(ContactMutationResultSchema.parse({ id, revision: parsed.data.expectedRevision + 1, status: parsed.data.status }));
});

contactApi.post("/admin/contacts/:id/legal-hold", async (context) => {
  const access = await authorize(context, "contacts:manage", true);
  if (access instanceof Response) return access;
  if (access.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can change a contact legal hold.", 403);
  const body = await readBoundedJsonBody(context.req.raw, 1024);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "The legal hold revision is invalid.", body.kind === "too-large" ? 413 : 400);
  const parsed = ContactLegalHoldInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a legal hold state and revision.", 422);
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const result = await context.env.DB!.batch([
    context.env.DB!.prepare(`UPDATE contact_inquiries SET legal_hold = ?, revision = revision + 1, updated_at = ?
      WHERE id = ? AND revision = ? AND status <> 'disposed' AND legal_hold <> ?`)
      .bind(Number(parsed.data.enabled), now, id, parsed.data.expectedRevision, Number(parsed.data.enabled)),
    context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'contact.legal_hold_changed', 'contact', ?, ?, ?, ? WHERE changes() = 1 AND EXISTS
        (SELECT 1 FROM contact_inquiries WHERE id = ? AND revision = ? AND legal_hold = ?)`)
      .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), now,
        JSON.stringify({ enabled: parsed.data.enabled, revision: parsed.data.expectedRevision + 1 }),
        id, parsed.data.expectedRevision + 1, Number(parsed.data.enabled)),
  ]);
  if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The contact changed or is no longer available.", 409);
  context.header("Cache-Control", "no-store");
  return context.json(ContactMutationResultSchema.parse({ id, revision: parsed.data.expectedRevision + 1, legalHold: parsed.data.enabled }));
});

contactApi.post("/admin/contacts/:id/disposition", async (context) => {
  const access = await authorize(context, "contacts:manage", true);
  if (access instanceof Response) return access;
  if (access.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can dispose of contact data.", 403);
  const body = await readBoundedJsonBody(context.req.raw, 1024);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "The disposition request is invalid.", body.kind === "too-large" ? 413 : 400);
  const parsed = ContactDispositionInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid disposition and revision.", 422);
  const id = context.req.param("id");
  const now = new Date();
  const disposedAt = now.toISOString();
  const idempotencyPayloadScrub = "0".repeat(64);
  const result = await context.env.DB!.batch([
    context.env.DB!.prepare(`UPDATE contact_inquiries SET status = 'disposed', revision = revision + 1,
      name = 'Disposed', email = 'disposed@example.invalid', topic = 'other', message = '[Content removed under retention policy.]',
      payload_hash = ?, updated_at = ?, disposed_at = ?, disposed_by = ?, disposition_action = 'anonymized'
      WHERE id = ? AND revision = ? AND status = 'resolved' AND is_synthetic = 1 AND legal_hold = 0
        AND retention_eligible_at IS NOT NULL AND retention_eligible_at <= ?`)
      .bind(idempotencyPayloadScrub, disposedAt, disposedAt, access.user.id, id, parsed.data.expectedRevision, disposedAt),
    context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'contact.synthetic_disposed', 'contact', ?, ?, ?, ? WHERE EXISTS
        (SELECT 1 FROM contact_inquiries WHERE id = ? AND revision = ? AND status = 'disposed' AND disposed_at = ?)`)
      .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), disposedAt,
        JSON.stringify({ action: "anonymized", synthetic: true, revision: parsed.data.expectedRevision + 1 }),
        id, parsed.data.expectedRevision + 1, disposedAt),
  ]);
  if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Only eligible, unheld synthetic contact records can be disposed.", 409);
  const row = await context.env.DB!.prepare("SELECT public_reference AS reference FROM contact_inquiries WHERE id = ?")
    .bind(id).first<{ reference: string }>();
  if (!row) return apiFailure(context, "SERVICE_UNAVAILABLE", "The disposition record could not be loaded.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(ContactDispositionResultSchema.parse({ reference: row.reference, disposedAt, action: "anonymized", synthetic: true }));
});

async function authorize(context: RequestContext, capability: string, mutation = false) {
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the operations workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot access contact records.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

export async function publishedPrivacyRevision(db: D1Database, locale: "th-TH" | "en", appEnv: string | undefined) {
  const storageLocale = locale === "th-TH" ? "th" : "en";
  const row = await db.prepare(`SELECT revision.is_synthetic AS synthetic, revision.revision AS revision
    FROM pages page JOIN page_publications publication ON publication.page_id = page.id AND publication.locale = ?
    JOIN content_page_revisions revision ON revision.id = publication.revision_id AND revision.page_id = page.id
    WHERE page.slug = 'privacy' AND page.kind = 'page' AND page.archived_at IS NULL
      AND revision.locale = publication.locale AND revision.state = 'published'
      AND (revision.is_synthetic = 0 OR ? = 1) LIMIT 1`)
    .bind(storageLocale, Number(appEnv === "development")).first<{ revision: number; synthetic: number }>();
  return row ? Number(row.revision) : null;
}

function isUuidV4(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
