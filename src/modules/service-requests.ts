import { Hono } from "hono";
import {
  GuestServiceRequestInputSchema,
  GuestServiceRequestReceiptSchema,
  GuestServiceRequestsSchema,
  RestaurantSettingsSchema,
  ServiceRequestActionInputSchema,
  ServiceRequestActionResultSchema,
  ServiceRequestPricingStateSchema,
  StaffServiceRequestsSchema,
  type ServiceRequestRecord,
} from "../../packages/contracts/src";
import { activeGuestSession, guestOrderingSuspended } from "./guest-ordering";
import { apiFailure, digest, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const serviceRequestsApi = new Hono<RequestEnvironment>();
const idempotencyPattern = /^[A-Za-z0-9_-]{16,100}$/;

serviceRequestsApi.get("/public/service-requests", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  const guest = await activeGuestSession(context);
  if (!guest || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The occupied table session is no longer available.", 404);
  try {
    const rows = await context.env.DB.prepare(`SELECT id, request_type AS type, quantity,
        status, revision, pricing_state AS pricingState, unit_price_satang AS unitPriceSatang,
        total_satang AS totalSatang, created_at AS createdAt, updated_at AS updatedAt
      FROM service_requests WHERE session_id = ? AND is_synthetic = 1
      ORDER BY created_at DESC, id DESC LIMIT 100`).bind(guest.sessionId).all<ServiceRequestRecord>();
    return context.json(GuestServiceRequestsSchema.parse({ requests: rows.results.map((row) => ({ ...row, synthetic: true })), synthetic: true }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Table service requests are unavailable.", 503);
  }
});

serviceRequestsApi.post("/public/service-requests", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The local service request endpoint is unavailable.", 404);
  if (context.req.header("origin") !== new URL(context.req.url).origin) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the service request as JSON.", 415);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Local table service is unavailable.", 503);
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The service request is too large.", 413);
  const parsed = GuestServiceRequestInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the service request and try again.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "request", [issue.message]])));
  const guest = await activeGuestSession(context);
  if (!guest) return apiFailure(context, "NOT_FOUND", "The occupied table session is no longer available.", 404);
  if (await guestOrderingSuspended(context.env.DB, true)) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Table service requests are temporarily unavailable.", 503);
  }

  const input = parsed.data;
  const requestHash = await digest(JSON.stringify(input));
  const previous = await context.env.DB.prepare(`SELECT id, request_type AS type, quantity,
      status, revision, pricing_state AS pricingState, unit_price_satang AS unitPriceSatang,
      total_satang AS totalSatang, created_at AS createdAt, updated_at AS updatedAt, request_hash AS requestHash
    FROM service_requests WHERE session_id = ? AND idempotency_key = ? LIMIT 1`)
    .bind(guest.sessionId, key).first<ServiceRequestRecord & { requestHash: string }>();
  if (previous) return replayGuestRequest(context, previous, requestHash);

  const pricingState: "no_charge" | "not_applicable" = input.type === "bill" ? "not_applicable" : "no_charge";
  if (input.type === "ice" || input.type === "takeaway_packaging") {
    const publishedProfile = await context.env.DB.prepare(`SELECT value_json AS valueJson FROM settings_revisions
      WHERE setting_key = 'restaurant_profile' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
      .first<{ valueJson: string }>();
    if (!publishedProfile) return apiFailure(context, "CONFLICT", "This service has not been configured by the restaurant owner.", 409);
    let settings;
    try { settings = RestaurantSettingsSchema.parse(JSON.parse(publishedProfile.valueJson)); }
    catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Published service settings are unavailable.", 503); }
    const policy = input.type === "ice" ? settings.icePolicy : settings.takeawayPackagingPolicy;
    if (policy.mode === "unconfigured") return apiFailure(context, "CONFLICT", "This service has not been configured by the restaurant owner.", 409);
    if (policy.mode === "menu_item") return apiFailure(context, "CONFLICT", "Add the currently published service item from the menu so its price is included in the normal order.", 409);
  }
  const unitPriceSatang = pricingState === "no_charge" ? 0 : null;
  const totalSatang = unitPriceSatang === null ? null : unitPriceSatang * input.quantity;

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const requestId = context.get("requestId") ?? crypto.randomUUID();
  try {
    const results = await context.env.DB.batch([
      context.env.DB.prepare(`INSERT INTO service_requests
        (id, session_id, guest_device_session_id, request_type, quantity, status, revision, pricing_state,
         unit_price_satang, total_satang, idempotency_key, request_hash, request_id, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'requested', 1, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
        .bind(id, guest.sessionId, guest.guestDeviceSessionId, input.type, input.quantity, pricingState,
          unitPriceSatang, totalSatang, key, requestHash, requestId, now, now),
      context.env.DB.prepare(`INSERT INTO service_request_events
        (id, service_request_id, revision, action, status, actor_id, idempotency_key, request_hash, request_id, occurred_at)
        SELECT ?, id, 1, 'requested', 'requested', NULL, 'service-request-created', ?, ?, ?
        FROM service_requests WHERE id = ? AND status = 'requested' AND revision = 1`)
        .bind(crypto.randomUUID(), requestHash, requestId, now, id),
      context.env.DB.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, NULL, 'guest.service_request.created', 'service_request', id, ?, ?, ?
        FROM service_requests WHERE id = ? AND status = 'requested' AND revision = 1`)
        .bind(crypto.randomUUID(), requestId, now, JSON.stringify({ type: input.type, quantity: input.quantity, pricingState }), id),
    ]);
    if (results.some((result) => result.meta.changes !== 1)) return apiFailure(context, "CONFLICT", "The dining session changed. Ask staff and try again.", 409);
    const created = await context.env.DB.prepare(`SELECT id, request_type AS type, quantity,
        status, revision, pricing_state AS pricingState, unit_price_satang AS unitPriceSatang,
        total_satang AS totalSatang, created_at AS createdAt, updated_at AS updatedAt
      FROM service_requests WHERE id = ?`).bind(id).first<ServiceRequestRecord>();
    if (!created) return apiFailure(context, "SERVICE_UNAVAILABLE", "The service request could not be confirmed.", 503);
    return context.json(GuestServiceRequestReceiptSchema.parse({ ...created, pricingState: ServiceRequestPricingStateSchema.parse(created.pricingState), synthetic: true }), 201);
  } catch {
    const raced = await context.env.DB.prepare(`SELECT id, request_type AS type, quantity,
        status, revision, pricing_state AS pricingState, unit_price_satang AS unitPriceSatang,
        total_satang AS totalSatang, created_at AS createdAt, updated_at AS updatedAt, request_hash AS requestHash
      FROM service_requests WHERE session_id = ? AND idempotency_key = ? LIMIT 1`)
      .bind(guest.sessionId, key).first<ServiceRequestRecord & { requestHash: string }>();
    if (raced) return replayGuestRequest(context, raced, requestHash);
    return apiFailure(context, "CONFLICT", "The request could not be committed. Refresh and try again.", 409);
  }
});

serviceRequestsApi.get("/staff/service-requests", async (context) => {
  const access = await authorizeStaff(context, "service-requests:read");
  if (access instanceof Response) return access;
  context.header("Cache-Control", "no-store");
  try {
    const rows = await access.db.prepare(`SELECT request.id, request.session_id AS sessionId, request.request_type AS type,
        request.quantity, request.status, request.revision, request.pricing_state AS pricingState,
        request.unit_price_satang AS unitPriceSatang, request.total_satang AS totalSatang,
        request.created_at AS createdAt, request.updated_at AS updatedAt,
        request.acknowledged_by AS acknowledgedBy, request.acknowledged_at AS acknowledgedAt,
        request.completed_by AS completedBy, request.completed_at AS completedAt,
        request.rejected_by AS rejectedBy, request.rejected_at AS rejectedAt,
        request.resolution_reason AS resolutionReason,
        COALESCE((SELECT group_concat(table_row.display_id, ' + ') FROM table_allocations allocation
          JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = request.session_id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id), '—') AS tableDisplay,
        COALESCE((SELECT group_concat(DISTINCT zone.name_th) FROM table_allocations allocation
          JOIN dining_tables table_row ON table_row.id = allocation.table_id JOIN zones zone ON zone.id = table_row.zone_id
          WHERE allocation.session_id = request.session_id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id), '') AS zoneNames,
        (SELECT bill.id FROM bills bill WHERE bill.session_id = request.session_id AND bill.is_synthetic = 1 LIMIT 1) AS billId
      FROM service_requests request JOIN dining_sessions session ON session.id = request.session_id AND session.status = 'active'
      WHERE request.is_synthetic = 1
        AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL AND allocation.operation_id = session.last_operation_id
            AND table_row.operational_status IN ('occupied', 'paying', 'paid'))
        AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL AND allocation.operation_id = session.last_operation_id
            AND table_row.operational_status NOT IN ('occupied', 'paying', 'paid'))
      ORDER BY CASE request.status WHEN 'requested' THEN 0 WHEN 'acknowledged' THEN 1 ELSE 2 END,
        request.created_at DESC, request.id DESC LIMIT 200`).all();
    return context.json(StaffServiceRequestsSchema.parse({ requests: rows.results.map((row) => ({ ...row, synthetic: true })), synthetic: true }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The local service request queue is unavailable.", 503);
  }
});

serviceRequestsApi.post("/staff/service-requests/:id/action", async (context) => {
  const access = await authorizeStaff(context, "service-requests:write", true);
  if (access instanceof Response) return access;
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The service update is too large.", 413);
  const parsed = ServiceRequestActionInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the service update and try again.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "action", [issue.message]])));
  const id = context.req.param("id");
  const input = parsed.data;
  const requestHash = await digest(JSON.stringify({ id, ...input }));
  const existingAction = await access.db.prepare(`SELECT event.action, event.status, event.revision,
      event.request_hash AS requestHash, request.request_type AS type
    FROM service_request_events event JOIN service_requests request ON request.id = event.service_request_id
    WHERE event.service_request_id = ? AND event.idempotency_key = ? LIMIT 1`)
    .bind(id, key).first<{ action: string; status: "requested" | "acknowledged" | "completed" | "rejected"; revision: number; requestHash: string; type: string }>();
  if (existingAction) {
    if (existingAction.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was used for a different update.", 409);
    if (existingAction.action === "complete" && existingAction.type === "bill" && !hasCapability(access.actor, "billing:request")) {
      return apiFailure(context, "FORBIDDEN", "This account cannot create or resolve a table bill request.", 403);
    }
    const linkedBill = await access.db.prepare(`SELECT bill.bill_reference AS billReference FROM service_requests request
      JOIN bills bill ON bill.session_id = request.session_id AND bill.is_synthetic = 1
      WHERE request.id = ? AND request.request_type = 'bill' LIMIT 1`)
      .bind(id).first<{ billReference: string }>();
    return context.json(ServiceRequestActionResultSchema.parse({ id, action: input.action, status: existingAction.status,
      revision: existingAction.revision, billReference: linkedBill?.billReference ?? null, synthetic: true }));
  }
  const current = await access.db.prepare(`SELECT id, session_id AS sessionId, request_type AS type, status, revision,
        pricing_state AS pricingState
    FROM service_requests WHERE id = ? AND is_synthetic = 1 AND EXISTS (
      SELECT 1 FROM dining_sessions session WHERE session.id = service_requests.session_id AND session.status = 'active')
      AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        JOIN dining_sessions session ON session.id = allocation.session_id
        WHERE allocation.session_id = service_requests.session_id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND table_row.operational_status IN ('occupied', 'paying', 'paid'))
      AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        JOIN dining_sessions session ON session.id = allocation.session_id
        WHERE allocation.session_id = service_requests.session_id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND table_row.operational_status NOT IN ('occupied', 'paying', 'paid'))
    LIMIT 1`).bind(id).first<{ id: string; sessionId: string; type: "assistance" | "ice" | "plates" | "utensils" | "takeaway_packaging" | "bill"; status: "requested" | "acknowledged" | "completed" | "rejected"; revision: number; pricingState: "no_charge" | "awaiting_policy" | "not_applicable" }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The active table service request was not found.", 404);
  if (input.action === "complete" && current.type === "bill" && !hasCapability(access.actor, "billing:request")) {
    return apiFailure(context, "FORBIDDEN", "This account cannot create or resolve a table bill request.", 403);
  }
  if (current.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "This request changed. Refresh the queue.", 409);
  if (input.action === "acknowledge" && current.status !== "requested") return apiFailure(context, "CONFLICT", "Only a new request can be acknowledged.", 409);
  if (input.action === "complete" && current.status !== "acknowledged") return apiFailure(context, "CONFLICT", "A request must be acknowledged before completion.", 409);
  if (input.action === "reject" && !["requested", "acknowledged"].includes(current.status)) return apiFailure(context, "CONFLICT", "This request can no longer be rejected.", 409);
  if (input.action === "complete" && ["ice", "takeaway_packaging"].includes(current.type) && current.pricingState !== "no_charge") {
    return apiFailure(context, "CONFLICT", "This request cannot be marked complete until its service policy is configured and approved.", 409);
  }
  let billReference: string | null = null;
  if (input.action === "complete" && current.type === "bill") {
    const bill = await access.db.prepare("SELECT bill_reference AS billReference FROM bills WHERE session_id = ? AND is_synthetic = 1 LIMIT 1")
      .bind(current.sessionId).first<{ billReference: string }>();
    if (!bill) return apiFailure(context, "CONFLICT", "Create or retrieve the authoritative bill in the billing desk before completing this request.", 409);
    billReference = bill.billReference;
  }

  const now = new Date().toISOString();
  const nextStatus = input.action === "acknowledge" ? "acknowledged" : input.action === "complete" ? "completed" : "rejected";
  const requestId = context.get("requestId") ?? crypto.randomUUID();
  const nextRevision = current.revision + 1;
  try {
    const result = await access.db.batch([
      access.db.prepare(`UPDATE service_requests SET status = ?, revision = revision + 1, updated_at = ?,
        acknowledged_by = CASE WHEN ? = 'acknowledge' THEN ? ELSE acknowledged_by END,
        acknowledged_at = CASE WHEN ? = 'acknowledge' THEN ? ELSE acknowledged_at END,
        completed_by = CASE WHEN ? = 'complete' THEN ? ELSE completed_by END,
        completed_at = CASE WHEN ? = 'complete' THEN ? ELSE completed_at END,
        rejected_by = CASE WHEN ? = 'reject' THEN ? ELSE rejected_by END,
        rejected_at = CASE WHEN ? = 'reject' THEN ? ELSE rejected_at END,
        resolution_reason = CASE WHEN ? = 'reject' THEN ? ELSE resolution_reason END
        WHERE id = ? AND revision = ? AND status = ? AND is_synthetic = 1 AND EXISTS (
          SELECT 1 FROM dining_sessions session WHERE session.id = service_requests.session_id AND session.status = 'active')`)
        .bind(nextStatus, now, input.action, access.actor.user.id, input.action, now,
          input.action, access.actor.user.id, input.action, now, input.action, access.actor.user.id,
          input.action, now, input.action, input.reason ?? null, id, input.expectedRevision, current.status),
      access.db.prepare(`INSERT INTO service_request_events
        (id, service_request_id, revision, action, status, actor_id, idempotency_key, request_hash, request_id, reason, occurred_at)
        SELECT ?, id, revision, ?, status, ?, ?, ?, ?, ?, ? FROM service_requests
        WHERE id = ? AND revision = ? AND status = ?`)
        .bind(crypto.randomUUID(), input.action, access.actor.user.id, key, requestHash, requestId, input.reason ?? null,
          now, id, nextRevision, nextStatus),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'service_request', service_request_id, ?, ?, ? FROM service_request_events
        WHERE service_request_id = ? AND revision = ? AND idempotency_key = ?`)
        .bind(crypto.randomUUID(), access.actor.user.id, `service_request.${input.action}`, requestId, now,
          JSON.stringify({ type: current.type, reason: input.reason ?? null, revision: nextRevision }), id, nextRevision, key),
    ]);
    if (result.some((statement) => statement.meta.changes !== 1)) return apiFailure(context, "CONFLICT", "The request changed before this update. Refresh the queue.", 409);
    return context.json(ServiceRequestActionResultSchema.parse({ id, action: input.action, status: nextStatus,
      revision: nextRevision, billReference, synthetic: true }));
  } catch {
    const raced = await access.db.prepare(`SELECT action, status, revision, request_hash AS requestHash
      FROM service_request_events WHERE service_request_id = ? AND idempotency_key = ? LIMIT 1`)
      .bind(id, key).first<{ action: string; status: "requested" | "acknowledged" | "completed" | "rejected"; revision: number; requestHash: string }>();
    if (raced?.requestHash === requestHash) {
      const linkedBill = await access.db.prepare(`SELECT bill.bill_reference AS billReference FROM service_requests request
        JOIN bills bill ON bill.session_id = request.session_id AND bill.is_synthetic = 1
        WHERE request.id = ? AND request.request_type = 'bill' LIMIT 1`)
        .bind(id).first<{ billReference: string }>();
      return context.json(ServiceRequestActionResultSchema.parse({ id, action: input.action, status: raced.status,
        revision: raced.revision, billReference: linkedBill?.billReference ?? null, synthetic: true }));
    }
    return apiFailure(context, "CONFLICT", "The request update could not be committed. Refresh the queue.", 409);
  }
});

type StaffAccess = { db: D1Database; actor: NonNullable<Awaited<ReturnType<typeof getActor>>> };

async function authorizeStaff(context: RequestContext, capability: string, mutation = false): Promise<StaffAccess | Response> {
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The local service request workspace is unavailable.", 404);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "The local service request database is unavailable.", 503);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot manage table service requests.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The service update could not be verified.", 403);
  return { db: context.env.DB, actor };
}

function replayGuestRequest(context: RequestContext, previous: ServiceRequestRecord & { requestHash: string }, requestHash: string) {
  if (previous.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was already used for a different request.", 409);
  return context.json(GuestServiceRequestReceiptSchema.parse({
    id: previous.id, type: previous.type, quantity: previous.quantity, status: previous.status,
    revision: previous.revision, pricingState: previous.pricingState, unitPriceSatang: previous.unitPriceSatang,
    totalSatang: previous.totalSatang, createdAt: previous.createdAt, updatedAt: previous.updatedAt, synthetic: true,
  }));
}
