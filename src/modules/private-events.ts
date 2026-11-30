import { Hono } from "hono";
import {
  PrivateEventCreateInputSchema,
  PrivateEventListSchema,
  PrivateEventPreorderApprovalInputSchema,
  PrivateEventPreordersDraftInputSchema,
  PrivateEventPreordersSchema,
  PrivateEventSchema,
  type PrivateEvent,
} from "../../packages/contracts/src";
import { apiFailure, getActor, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const privateEventsApi = new Hono<RequestEnvironment>();

const privateEventRowSchema = PrivateEventSchema;
type EventRow = PrivateEvent;
type PreorderRow = {
  id: string;
  itemId: string;
  menuRevision: number;
  itemName: string;
  locale: "th-TH" | "en";
  quantity: number;
  specialInstructions: string;
  takeaway: number;
};

privateEventsApi.get("/admin/private-events", async (context) => {
  const access = await authorize(context, "read");
  if (access instanceof Response) return access;
  try {
    const rows = await context.env.DB!.prepare(`${eventProjection()}
      ORDER BY request.starts_at_utc DESC, event.id DESC LIMIT 100`).all<EventRow>();
    context.header("Cache-Control", "no-store, private");
    return context.json(PrivateEventListSchema.parse({
      events: rows.results.map((row) => ({ ...row, depositPolicyStatus: "unconfigured", synthetic: true })),
      synthetic: true,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Private event records are unavailable.", 503);
  }
});

privateEventsApi.post("/admin/private-events", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the event record as JSON.", 415);
  }
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The event record is too large.", 413);
  const parsed = PrivateEventCreateInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the event details.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "event", [issue.message]])));

  const { reservationId, expectedReservationRevision, eventLabel } = parsed.data;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const db = context.env.DB!;
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO private_events
        (id, reservation_id, event_label, status, revision, preorder_revision, preorder_status,
         is_synthetic, created_by, created_at, updated_at)
        SELECT ?, request.id, ?, 'scheduled', 1, 0, 'none', 1, ?, ?, ?
        FROM reservation_requests request
        WHERE request.id = ? AND request.revision = ? AND request.status = 'confirmed' AND request.is_synthetic = 1
          AND EXISTS (SELECT 1 FROM reservation_allocations allocation
            WHERE allocation.reservation_id = request.id AND allocation.released_at IS NULL)`)
        .bind(id, eventLabel, access.user.id, now, now, reservationId, expectedReservationRevision),
      db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'private_event.created', 'private_event', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM private_events WHERE id = ?)`)
        .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), now,
          JSON.stringify({ reservationId, depositPolicyStatus: "unconfigured" }), id),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The reservation changed or is not confirmed with an active allocation.", 409);
    const event = await findEvent(db, id);
    if (!event) return apiFailure(context, "SERVICE_UNAVAILABLE", "The event record could not be loaded.", 503);
    context.header("Cache-Control", "no-store");
    return context.json(PrivateEventSchema.parse(event), 201);
  } catch (error) {
    if (/private_event|unique constraint/i.test(String(error))) {
      return apiFailure(context, "CONFLICT", "This reservation already has an event record or is no longer eligible.", 409);
    }
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The event record could not be saved.", 503);
  }
});

privateEventsApi.get("/admin/private-events/:id/preorders", async (context) => {
  const access = await authorize(context, "read");
  if (access instanceof Response) return access;
  const id = context.req.param("id");
  if (!isUuid(id)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const db = context.env.DB!;
  const event = await findEvent(db, id);
  if (!event) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const rows = event.preorderRevision
    ? await db.prepare(`SELECT id, menu_item_id AS itemId, menu_revision AS menuRevision,
        item_name_snapshot AS itemName, locale, quantity, special_instructions AS specialInstructions, takeaway
      FROM private_event_preorders WHERE private_event_id = ? AND revision = ? ORDER BY created_at, id LIMIT 20`)
      .bind(id, event.preorderRevision).all<PreorderRow>()
    : { results: [] as PreorderRow[] };
  context.header("Cache-Control", "no-store, private");
  return context.json(PrivateEventPreordersSchema.parse({
    event,
    items: rows.results.map((row) => ({ ...row, takeaway: Boolean(row.takeaway), synthetic: true })),
    conversionStatus: event.preorderStatus === "pending_conversion" ? "pending_conversion"
      : event.preorderStatus === "requires_review" ? "manual_review_required" : "not_ready",
    synthetic: true,
  }));
});

privateEventsApi.put("/admin/private-events/:id/preorders", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the preorder as JSON.", 415);
  }
  const id = context.req.param("id");
  if (!isUuid(id)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const body = await readBoundedJsonBody(context.req.raw, 12_288);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The preorder is too large.", 413);
  const parsed = PrivateEventPreordersDraftInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the preorder items.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "preorders", [issue.message]])));

  const db = context.env.DB!;
  const current = await db.prepare(`SELECT revision, preorder_revision AS preorderRevision, preorder_status AS preorderStatus
    FROM private_events WHERE id = ? AND is_synthetic = 1`).bind(id)
    .first<{ revision: number; preorderRevision: number; preorderStatus: string }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  if (current.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The event changed. Reload it before editing.", 409);
  if (!(["none", "draft"].includes(current.preorderStatus))) {
    return apiFailure(context, "CONFLICT", "Approved or arrived event preorders are immutable; review them through the service workflow.", 409);
  }

  const itemIds = parsed.data.items.map((item) => item.itemId);
  const placeholders = itemIds.map(() => "?").join(",");
  const menuRows = await db.prepare(`SELECT item.id, item.published_revision AS menuRevision,
      translation.locale, translation.name AS itemName
    FROM menu_items item
    JOIN menu_item_revisions revision ON revision.item_id = item.id
      AND revision.revision = item.published_revision AND revision.state = 'published'
      AND revision.available = 1 AND revision.sold_out = 0
    JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = 1
      AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
    JOIN menu_translations translation ON translation.item_id = item.id AND translation.revision = revision.revision
      AND translation.state = 'published' AND translation.locale IN ('th-TH', 'en')
    WHERE item.id IN (${placeholders}) AND item.is_synthetic = 1 AND item.archived_at IS NULL`)
    .bind(...itemIds).all<{ id: string; menuRevision: number; locale: "th-TH" | "en"; itemName: string }>();
  const menu = new Map(menuRows.results.map((row) => [`${row.id}:${row.locale}`, row]));
  const resolved = parsed.data.items.map((line) => ({ line, menu: menu.get(`${line.itemId}:${line.locale}`) }));
  if (resolved.some((item) => !item.menu)) return apiFailure(context, "INVALID_REQUEST", "One or more requested menu items are no longer published and available.", 422);

  const now = new Date().toISOString();
  const nextRevision = current.preorderRevision + 1;
  const dbStatements = [
    db.prepare(`UPDATE private_events SET revision = revision + 1, preorder_revision = ?, preorder_status = 'draft',
        preorder_approved_by = NULL, preorder_approved_at = NULL, updated_at = ?
      WHERE id = ? AND revision = ? AND status = 'scheduled' AND preorder_status IN ('none', 'draft')
        AND EXISTS (SELECT 1 FROM reservation_requests request WHERE request.id = private_events.reservation_id AND request.status = 'confirmed')`)
      .bind(nextRevision, now, id, parsed.data.expectedRevision),
    ...resolved.map(({ line, menu: item }) => db.prepare(`INSERT INTO private_event_preorders
      (id, private_event_id, revision, menu_item_id, menu_revision, item_name_snapshot, locale, quantity,
       special_instructions, takeaway, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), id, nextRevision, line.itemId, item!.menuRevision, item!.itemName,
        line.locale, line.quantity, line.specialInstructions, Number(line.takeaway), now)),
    db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'private_event.preorders.drafted', 'private_event', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM private_events WHERE id = ? AND preorder_revision = ? AND preorder_status = 'draft')`)
      .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), now,
        JSON.stringify({ preorderRevision: nextRevision, lineCount: resolved.length }), id, nextRevision),
  ];
  try {
    const result = await db.batch(dbStatements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The event changed or is no longer accepting preorder edits.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The event or menu changed while saving the preorder. Reload and try again.", 409);
  }
  return loadPreorders(context, id);
});

privateEventsApi.post("/admin/private-events/:id/preorders/approve", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the approval as JSON.", 415);
  }
  const id = context.req.param("id");
  if (!isUuid(id)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The approval request is too large.", 413);
  const parsed = PrivateEventPreorderApprovalInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the preorder approval.", 422);
  const db = context.env.DB!;
  const now = new Date().toISOString();
  const revision = parsed.data.expectedRevision + 1;
  try {
    const result = await db.batch([
      db.prepare(`UPDATE private_events SET preorder_status = 'approved', preorder_approved_by = ?,
          preorder_approved_at = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND status = 'scheduled' AND preorder_status = 'draft'
          AND EXISTS (SELECT 1 FROM reservation_requests request WHERE request.id = private_events.reservation_id AND request.status = 'confirmed')
          AND EXISTS (SELECT 1 FROM private_event_preorders preorder WHERE preorder.private_event_id = private_events.id
            AND preorder.revision = private_events.preorder_revision)`)
        .bind(access.user.id, now, now, id, parsed.data.expectedRevision),
      db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'private_event.preorders.approved', 'private_event', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM private_events WHERE id = ? AND revision = ? AND preorder_status = 'approved')`)
        .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), now,
          JSON.stringify({ preorderRevision: parsed.data.expectedRevision }), id, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The event changed or the preorder is not ready for approval.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The preorder could not be approved. Reload it and try again.", 409);
  }
  return loadPreorders(context, id);
});

async function loadPreorders(context: RequestContext, id: string) {
  const event = await findEvent(context.env.DB!, id);
  if (!event) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const rows = event.preorderRevision
    ? await context.env.DB!.prepare(`SELECT id, menu_item_id AS itemId, menu_revision AS menuRevision,
        item_name_snapshot AS itemName, locale, quantity, special_instructions AS specialInstructions, takeaway
      FROM private_event_preorders WHERE private_event_id = ? AND revision = ? ORDER BY created_at, id LIMIT 20`)
      .bind(id, event.preorderRevision).all<PreorderRow>()
    : { results: [] as PreorderRow[] };
  context.header("Cache-Control", "no-store, private");
  return context.json(PrivateEventPreordersSchema.parse({
    event,
    items: rows.results.map((row) => ({ ...row, takeaway: Boolean(row.takeaway), synthetic: true })),
    conversionStatus: event.preorderStatus === "pending_conversion" ? "pending_conversion"
      : event.preorderStatus === "requires_review" ? "manual_review_required" : "not_ready",
    synthetic: true,
  }));
}

async function findEvent(db: D1Database, id: string) {
  const row = await db.prepare(eventProjection() + " AND event.id = ? LIMIT 1").bind(id).first<EventRow>();
  if (!row) return null;
  return privateEventRowSchema.parse({ ...row, depositPolicyStatus: "unconfigured", synthetic: true });
}

function eventProjection() {
  return `SELECT event.id, event.reservation_id AS reservationId, event.event_label AS eventLabel,
      event.status, event.revision, request.business_date AS businessDate,
      request.requested_time_local AS requestedTimeLocal, request.party_size AS partySize,
      (SELECT allocation.zone_id FROM reservation_allocations allocation
        WHERE allocation.reservation_id = request.id
          AND (allocation.released_at IS NULL OR allocation.release_reason = 'guest_arrived')
        ORDER BY CASE WHEN allocation.released_at IS NULL THEN 0 ELSE 1 END,
          allocation.allocated_at DESC, allocation.id DESC LIMIT 1) AS zoneId,
      event.dining_session_id AS diningSessionId,
      event.preorder_status AS preorderStatus, event.preorder_revision AS preorderRevision,
      event.created_at AS createdAt, event.updated_at AS updatedAt
    FROM private_events event
    JOIN reservation_requests request ON request.id = event.reservation_id
    WHERE event.is_synthetic = 1`;
}

async function authorize(context: RequestContext, action: "read" | "write") {
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Local private event management is unavailable.", 503);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to manage private events.", 401);
  const permittedRole = actor.user.role === "owner" || actor.user.role === "manager";
  const capability = action === "read" ? "reservations:read" : "reservations:write";
  if (!permittedRole || !actor.capabilities.includes("*") && !actor.capabilities.includes(capability)) {
    return apiFailure(context, "FORBIDDEN", "This account cannot manage private events.", 403);
  }
  if (action === "write" && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
