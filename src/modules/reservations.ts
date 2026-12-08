import { Hono } from "hono";
import { z } from "zod";
import {
  ReservationReceiptSchema,
  ReservationRequestInputSchema,
  ReservationStatusSchema,
  ReservationStaffRecordSchema,
  ReservationArrivalOptionsSchema,
  ReservationTableAssignmentInputSchema,
  ReservationTableAssignmentResultSchema,
  ReservationMutationSchema,
  ReservationStaffListSchema,
  ReservationTransitionInputSchema,
  ReservationConfigurationSchema,
  ReservationPolicySchema,
  ReservationPublicConfigurationSchema,
  ReservationPolicyEditInputSchema,
  ProtectedReservationStaffListSchema,
  ProtectedReservationStaffRecordSchema,
  ProtectedReservationArrivalOptionsSchema,
  ProtectedReservationArrivalInputSchema,
  ProtectedReservationArrivalResultSchema,
  ReservationSettingsWorkflowInputSchema,
  ReservationZoneEditInputSchema,
  ReservationServiceWindowCreateInputSchema,
  ReservationServiceWindowEditInputSchema,
  ReservationBlackoutCreateInputSchema,
  ReservationBlackoutEditInputSchema,
  ReservationZoneSchema,
  ReservationServiceWindowSchema,
  type ReservationStatus,
} from "../../packages/contracts/src";
import { apiFailure, getActor, getProtectedActor, hasCapability, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { isolatedTestOperationAuthorized, productionOperationAuthorized } from "../runtime/environment-policy";

export const reservationApi = new Hono<RequestEnvironment>();

const localPolicySchema = ReservationPolicySchema;

const maximumBodyBytes = 8192;
const idempotencyKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

reservationApi.get("/staff/protected/reservations", async (context) => {
  const actor = await protectedReservationActor(context, "reservations:read");
  if (actor instanceof Response) return actor;
  const businessDate = context.req.query("date") ?? bangkokToday();
  if (!isDate(businessDate)) return apiFailure(context, "INVALID_REQUEST", "The requested date is invalid.", 400);
  const status = context.req.query("status") ?? null;
  if (status && !["pending", "confirmed", "arrived"].includes(status)) return apiFailure(context, "INVALID_REQUEST", "The requested status is invalid.", 400);
  const zoneId = context.req.query("zoneId") ?? null;
  const [result, zones] = await Promise.all([
    context.env.DB!.prepare(`SELECT request.id, request.public_reference AS reference, request.locale,
        request.business_date AS businessDate, request.requested_time_local AS requestedTimeLocal,
        request.party_size AS partySize, request.status, request.updated_at AS updatedAt,
        request.revision, COALESCE(allocation.zone_id, request.seating_preference) AS zoneId, zone.name_th AS zoneNameTh,
        zone.name_en AS zoneNameEn, request.created_at AS createdAt
      FROM reservation_requests request
      LEFT JOIN reservation_allocations allocation ON allocation.id = (
        SELECT latest.id FROM reservation_allocations latest
        JOIN zones latest_zone ON latest_zone.id = latest.zone_id AND latest_zone.is_synthetic = 0
        WHERE latest.reservation_id = request.id ORDER BY latest.allocated_at DESC, latest.id DESC LIMIT 1)
      LEFT JOIN zones zone ON zone.id = COALESCE(allocation.zone_id, request.seating_preference) AND zone.is_synthetic = 0
      WHERE request.is_synthetic = 0 AND request.status IN ('pending', 'confirmed', 'arrived') AND request.business_date = ?
        AND (request.status = 'pending' OR EXISTS (SELECT 1 FROM reservation_allocations source_allocation JOIN zones source_zone
          ON source_zone.id = source_allocation.zone_id AND source_zone.is_synthetic = 0
          WHERE source_allocation.reservation_id = request.id))
        AND (? IS NULL OR request.status = ?) AND (? IS NULL OR COALESCE(allocation.zone_id, request.seating_preference) = ?)
      ORDER BY CASE request.status WHEN 'confirmed' THEN 0 ELSE 1 END,
        request.requested_time_local, request.created_at LIMIT 200`)
      .bind(businessDate, status, status, zoneId, zoneId).all<Record<string, unknown>>(),
    context.env.DB!.prepare(`SELECT id, name_th AS nameTh, name_en AS nameEn FROM zones
      WHERE is_synthetic = 0 AND active = 1 ORDER BY prefix LIMIT 100`).all<{ id: string; nameTh: string; nameEn: string }>(),
  ]);
  const parsed = ProtectedReservationStaffListSchema.safeParse({ synthetic: false, businessDate,
    zones: zones.results.map((zone) => ({ ...zone, synthetic: false })),
    items: result.results.map((row) => ({ ...row, synthetic: false, zoneId: row.zoneId ?? null,
      zoneNameTh: row.zoneNameTh ?? null, zoneNameEn: row.zoneNameEn ?? null })) });
  if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "The protected reservation list is unavailable.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(parsed.data);
});

reservationApi.get("/staff/protected/reservations/:id", async (context) => {
  const actor = await protectedReservationActor(context, "reservations:read");
  if (actor instanceof Response) return actor;
  const id = context.req.param("id");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  const row = await context.env.DB!.prepare(`SELECT request.id, request.public_reference AS reference, request.locale,
      request.business_date AS businessDate, request.requested_time_local AS requestedTimeLocal,
      request.party_size AS partySize, request.status, request.updated_at AS updatedAt,
      request.revision, request.guest_name AS guestName, request.contact_type AS contactType,
      request.contact_value AS contactValue, request.special_request AS specialRequest,
      request.created_at AS createdAt, COALESCE(allocation.zone_id, request.seating_preference) AS zoneId,
      zone.name_th AS zoneNameTh, zone.name_en AS zoneNameEn
    FROM reservation_requests request
    LEFT JOIN reservation_allocations allocation ON allocation.id = (
      SELECT latest.id FROM reservation_allocations latest
      JOIN zones latest_zone ON latest_zone.id = latest.zone_id AND latest_zone.is_synthetic = 0
      WHERE latest.reservation_id = request.id ORDER BY latest.allocated_at DESC, latest.id DESC LIMIT 1)
    LEFT JOIN zones zone ON zone.id = COALESCE(allocation.zone_id, request.seating_preference) AND zone.is_synthetic = 0
    WHERE request.id = ? AND request.is_synthetic = 0 AND request.status IN ('pending', 'confirmed', 'arrived')
      AND (request.status = 'pending' OR EXISTS (SELECT 1 FROM reservation_allocations source_allocation JOIN zones source_zone
        ON source_zone.id = source_allocation.zone_id AND source_zone.is_synthetic = 0
        WHERE source_allocation.reservation_id = request.id)) LIMIT 1`).bind(id).first<Record<string, unknown>>();
  if (!row) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  const parsed = ProtectedReservationStaffRecordSchema.safeParse({ ...row, synthetic: false, zoneId: row.zoneId ?? null,
    zoneNameTh: row.zoneNameTh ?? null, zoneNameEn: row.zoneNameEn ?? null, specialRequest: row.specialRequest ?? null });
  if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "The protected reservation details are unavailable.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(parsed.data);
});

reservationApi.patch("/staff/protected/reservations/:id/status", async (context) => {
  const actor = await protectedReservationActor(context, "reservations:write", true);
  if (actor instanceof Response) return actor;
  const receptionist = actor.user.role === "staff" ? await context.env.DB!.prepare(`SELECT 1 FROM employee_records
      WHERE user_id = ? AND classification = 'R' AND is_synthetic = 0
        AND employment_status NOT IN ('resigned', 'suspended') LIMIT 1`).bind(actor.user.id).first() : null;
  if (!["owner", "manager"].includes(actor.user.role) && !receptionist) {
    return apiFailure(context, "FORBIDDEN", "This account cannot review reservations.", 403);
  }
  const id = context.req.param("id");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the reservation decision as JSON.", 415);
  }
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The reservation decision is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The reservation decision is not valid JSON.", 400);
  const parsed = ReservationTransitionInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the reservation decision.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "request", [issue.message]])));
  const input = parsed.data;
  if (input.action !== "confirm" && input.action !== "decline") {
    return apiFailure(context, "INVALID_TRANSITION", "Only pending reservation requests can be confirmed or declined here.", 422);
  }
  const db = context.env.DB!;
  const current = await db.prepare(`SELECT status, revision, business_date AS businessDate,
      requested_time_local AS requestedTimeLocal, starts_at_utc AS startsAtUtc,
      party_size AS partySize, seating_preference AS seatingPreference
    FROM reservation_requests WHERE id = ? AND is_synthetic = 0 LIMIT 1`)
    .bind(id).first<{ status: string; revision: number; businessDate: string; requestedTimeLocal: string;
      startsAtUtc: string; partySize: number; seatingPreference: string | null }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The pending reservation was not found in actual scope.", 404);
  if (current.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "The reservation changed. Reload it before continuing.", 409);
  if (current.status !== "pending") return apiFailure(context, "INVALID_TRANSITION", "Only pending reservation requests can be reviewed.", 422);

  const now = new Date().toISOString();
  const nextRevision = current.revision + 1;
  const nextState = input.action === "confirm" ? "confirmed" : "declined";
  let allocationId: string | null = null;
  let endsAtUtc: string | null = null;
  let weekday = 0;
  let endsAtLocal = "";
  if (input.action === "confirm") {
    const zoneId = input.zoneId;
    if (!zoneId) return apiFailure(context, "INVALID_REQUEST", "Choose an active seating zone.", 422);
    const zone = await db.prepare(`SELECT id FROM zones WHERE id = ? AND active = 1 AND is_synthetic = 0 LIMIT 1`)
      .bind(zoneId).first<{ id: string }>();
    if (!zone) return apiFailure(context, "INVALID_REQUEST", "Choose an active actual seating zone.", 422,
      { zoneId: ["Choose an active zone."] });
    const start = Date.parse(current.startsAtUtc);
    if (!Number.isFinite(start) || start <= Date.parse(now)) {
      return apiFailure(context, "CONFLICT", "A past reservation cannot be confirmed.", 409);
    }
    weekday = new Date(`${current.businessDate}T12:00:00+07:00`).getUTCDay();
    const window = await db.prepare(`SELECT duration_minutes AS durationMinutes, ends_at_local AS endsAtLocal
      FROM reservation_service_windows WHERE weekday = ? AND active = 1 AND is_synthetic = 0
        AND starts_at_local <= ? AND ends_at_local > ? AND (zone_id IS NULL OR zone_id = ?)
      ORDER BY CASE WHEN zone_id = ? THEN 0 ELSE 1 END LIMIT 1`)
      .bind(weekday, current.requestedTimeLocal, current.requestedTimeLocal, zoneId, zoneId)
      .first<{ durationMinutes: number; endsAtLocal: string }>();
    if (!window) return apiFailure(context, "CONFLICT", "No configured actual service window supports this request.", 409);
    endsAtLocal = addLocalMinutes(current.requestedTimeLocal, window.durationMinutes);
    if (endsAtLocal > window.endsAtLocal) {
      return apiFailure(context, "CONFLICT", "The requested duration exceeds the configured actual service window.", 409);
    }
    const blackout = await db.prepare(`SELECT 1 FROM reservation_blackouts
      WHERE business_date = ? AND active = 1 AND is_synthetic = 0 AND (zone_id IS NULL OR zone_id = ?) LIMIT 1`)
      .bind(current.businessDate, zoneId).first();
    if (blackout) return apiFailure(context, "CONFLICT", "The selected actual seating zone is unavailable for that date.", 409);
    endsAtUtc = new Date(start + window.durationMinutes * 60_000).toISOString();
    allocationId = crypto.randomUUID();
  }

  const statements = [db.prepare(`UPDATE reservation_requests SET status = ?, revision = revision + 1, updated_at = ?
    WHERE id = ? AND is_synthetic = 0 AND status = 'pending' AND revision = ?
      AND (? = 'declined' OR (starts_at_utc > ? AND EXISTS (
        SELECT 1 FROM zones zone WHERE zone.id = ? AND zone.active = 1 AND zone.is_synthetic = 0)
        AND EXISTS (SELECT 1 FROM reservation_service_windows window
          WHERE window.weekday = ? AND window.active = 1 AND window.is_synthetic = 0
            AND window.starts_at_local <= requested_time_local AND window.ends_at_local >= ?
            AND (window.zone_id IS NULL OR window.zone_id = ?))
        AND NOT EXISTS (SELECT 1 FROM reservation_blackouts blackout
          WHERE blackout.business_date = reservation_requests.business_date AND blackout.active = 1
            AND blackout.is_synthetic = 0 AND (blackout.zone_id IS NULL OR blackout.zone_id = ?))))
    RETURNING id`).bind(nextState, now, id, input.expectedRevision, nextState, now, input.zoneId, weekday,
      endsAtLocal, input.zoneId, input.zoneId),
  db.prepare(`INSERT INTO reservation_events
    (id, reservation_id, event_key, prior_state, next_state, actor_id, reason_code, request_id, occurred_at, revision)
    SELECT ?, id, ?, 'pending', ?, ?, ?, ?, ?, ? FROM reservation_requests
    WHERE id = ? AND is_synthetic = 0 AND status = ? AND revision = ?`)
    .bind(crypto.randomUUID(), `protected-review:${id}:${nextRevision}`, nextState, actor.user.id, input.reasonCode,
      context.get("requestId"), now, nextRevision, id, nextState, nextRevision)];
  if (allocationId && endsAtUtc && input.zoneId) {
    statements.push(db.prepare(`INSERT INTO reservation_allocations
      (id, reservation_id, zone_id, guest_count, starts_at_utc, ends_at_utc, allocated_by, allocated_at)
      SELECT ?, request.id, zone.id, request.party_size, request.starts_at_utc, ?, ?, ?
      FROM reservation_requests request JOIN zones zone ON zone.id = ? AND zone.active = 1 AND zone.is_synthetic = 0
      WHERE request.id = ? AND request.is_synthetic = 0 AND request.status = 'confirmed' AND request.revision = ?
        AND EXISTS (SELECT 1 FROM reservation_service_windows window
          WHERE window.weekday = ? AND window.active = 1 AND window.is_synthetic = 0
            AND window.starts_at_local <= request.requested_time_local AND window.ends_at_local >= ?
            AND (window.zone_id IS NULL OR window.zone_id = ?))
        AND NOT EXISTS (SELECT 1 FROM reservation_blackouts blackout
          WHERE blackout.business_date = request.business_date AND blackout.active = 1 AND blackout.is_synthetic = 0
            AND (blackout.zone_id IS NULL OR blackout.zone_id = ?))`)
      .bind(allocationId, endsAtUtc, actor.user.id, now, input.zoneId, id, nextRevision, weekday,
        endsAtLocal, input.zoneId, input.zoneId));
  }
  statements.push(protectedReservationTransitionAudit(db, actor.user.id, context.get("requestId"), nextState,
    id, nextRevision, now, { reasonCode: input.reasonCode,
      ...(input.action === "confirm" ? { zoneId: input.zoneId } : {}) }));
  try {
    const result = await db.batch(statements);
    if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1
      || (allocationId && result[2]?.meta.changes !== 1)
      || result[allocationId ? 3 : 2]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The reservation or its configuration changed. Reload before continuing.", 409);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/capacity|zone|service_window|blackout|reservation|unique/i.test(message)) {
      return apiFailure(context, "CONFLICT", "The reservation or seating capacity changed. Reload before continuing.", 409);
    }
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The reservation decision could not be saved.", 503);
  }
  context.header("Cache-Control", "no-store");
  return context.json(ReservationMutationSchema.parse({ id, status: nextState, revision: nextRevision,
    zoneId: input.action === "confirm" ? input.zoneId : null, updatedAt: now }));
});

reservationApi.get("/staff/protected/reservations/:id/arrival-options", async (context) => {
  const actor = await protectedReservationActor(context, "reservations:write");
  if (actor instanceof Response) return actor;
  const id = context.req.param("id");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  const booking = await context.env.DB!.prepare(`SELECT request.party_size AS partySize, allocation.zone_id AS zoneId
    FROM reservation_requests request
    JOIN reservation_allocations allocation ON allocation.reservation_id = request.id AND allocation.released_at IS NULL
    JOIN zones zone ON zone.id = allocation.zone_id AND zone.is_synthetic = 0 AND zone.active = 1
    WHERE request.id = ? AND request.status = 'confirmed' AND request.is_synthetic = 0 LIMIT 1`)
    .bind(id).first<{ partySize: number; zoneId: string }>();
  if (!booking) return apiFailure(context, "CONFLICT", "Only a confirmed reservation with active actual seating can be assigned tables.", 409);
  const [tables, pairs, assigned] = await Promise.all([
    context.env.DB!.prepare(`SELECT table_row.id, table_row.display_id AS displayId, table_row.capacity
      FROM dining_tables table_row JOIN zones ON zones.id = table_row.zone_id
      WHERE table_row.zone_id = ? AND table_row.is_synthetic = 0 AND zones.is_synthetic = 0 AND zones.active = 1
        AND (table_row.operational_status = 'available' OR EXISTS (
          SELECT 1 FROM reservation_table_allocations assignment
          JOIN reservation_requests assigned_request ON assigned_request.id = assignment.reservation_id
            AND assigned_request.is_synthetic = 0
          WHERE assignment.reservation_id = ? AND assignment.table_id = table_row.id AND assignment.released_at IS NULL))
      ORDER BY table_row.table_number LIMIT 500`).bind(booking.zoneId, id).all<{ id: string; displayId: string; capacity: number }>(),
    context.env.DB!.prepare(`SELECT pair.first_table_id AS firstTableId, pair.second_table_id AS secondTableId
      FROM table_compatibility pair
      JOIN dining_tables first_table ON first_table.id = pair.first_table_id AND first_table.is_synthetic = 0
      JOIN dining_tables second_table ON second_table.id = pair.second_table_id AND second_table.is_synthetic = 0
      JOIN zones first_zone ON first_zone.id = first_table.zone_id AND first_zone.is_synthetic = 0
      JOIN zones second_zone ON second_zone.id = second_table.zone_id AND second_zone.is_synthetic = 0
      WHERE pair.active = 1 AND pair.is_synthetic = 0 AND first_table.zone_id = ? AND second_table.zone_id = ?
      LIMIT 2000`).bind(booking.zoneId, booking.zoneId).all<{ firstTableId: string; secondTableId: string }>(),
    context.env.DB!.prepare(`SELECT assignment.table_id AS tableId FROM reservation_table_allocations assignment
      JOIN reservation_requests request ON request.id = assignment.reservation_id AND request.is_synthetic = 0
      JOIN dining_tables table_row ON table_row.id = assignment.table_id AND table_row.is_synthetic = 0
      JOIN zones zone ON zone.id = table_row.zone_id AND zone.is_synthetic = 0
      WHERE assignment.reservation_id = ? AND assignment.released_at IS NULL ORDER BY assignment.table_id`)
      .bind(id).all<{ tableId: string }>(),
  ]);
  const parsed = ProtectedReservationArrivalOptionsSchema.safeParse({ synthetic: false, zoneId: booking.zoneId,
    partySize: booking.partySize, tables: tables.results, compatiblePairs: pairs.results,
    assignedTableIds: assigned.results.map(({ tableId }) => tableId) });
  if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "Protected reservation seating options are unavailable.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(parsed.data);
});

reservationApi.post("/staff/protected/reservations/:id/arrive", async (context) => {
  const actor = await protectedReservationActor(context, "reservations:write", true);
  if (actor instanceof Response) return actor;
  const id = context.req.param("id");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the table selection as JSON.", 415);
  }
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The table selection is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The table selection is not valid JSON.", 400);
  const parsedInput = ProtectedReservationArrivalInputSchema.safeParse(body.value);
  if (!parsedInput.success) return apiFailure(context, "INVALID_REQUEST", "Choose compatible tables with enough seats.", 422,
    Object.fromEntries(parsedInput.error.issues.map((issue) => [issue.path.join(".") || "request", [issue.message]])));
  const input = parsedInput.data;
  const db = context.env.DB!;
  const current = await db.prepare(`SELECT request.status, request.revision, request.business_date AS businessDate,
      request.party_size AS partySize, allocation.zone_id AS zoneId
    FROM reservation_requests request
    JOIN reservation_allocations allocation ON allocation.reservation_id = request.id AND allocation.released_at IS NULL
    JOIN zones zone ON zone.id = allocation.zone_id AND zone.is_synthetic = 0 AND zone.active = 1
    WHERE request.id = ? AND request.is_synthetic = 0 LIMIT 1`)
    .bind(id).first<{ status: ReservationStatus["status"]; revision: number; businessDate: string; partySize: number; zoneId: string }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The reservation was not found in actual scope.", 404);
  if (current.status !== "confirmed" || current.revision !== input.expectedRevision) {
    return apiFailure(context, "CONFLICT", "The reservation changed or is no longer confirmed.", 409);
  }
  const serviceDay = await db.prepare(`SELECT id FROM actual_service_days
    WHERE business_date = ? AND status = 'open' LIMIT 1`).bind(current.businessDate).first<{ id: string }>();
  if (!serviceDay) return apiFailure(context, "CONFLICT", "Open the actual service day for this reservation before arrival.", 409);
  const activeSession = await db.prepare(`SELECT id FROM dining_sessions
    WHERE reservation_id = ? AND is_synthetic = 0 AND status = 'active' LIMIT 1`).bind(id).first<{ id: string }>();
  if (activeSession) return apiFailure(context, "CONFLICT", "This reservation already has an active dining session.", 409);
  const assigned = await db.prepare(`SELECT assignment.id, assignment.table_id AS tableId,
      assignment.table_revision AS tableRevision, table_row.revision AS currentRevision
    FROM reservation_table_allocations assignment
    JOIN reservation_requests request ON request.id = assignment.reservation_id AND request.is_synthetic = 0
    JOIN dining_tables table_row ON table_row.id = assignment.table_id AND table_row.is_synthetic = 0
    JOIN zones zone ON zone.id = table_row.zone_id AND zone.is_synthetic = 0
    WHERE assignment.reservation_id = ? AND assignment.released_at IS NULL ORDER BY assignment.table_id`)
    .bind(id).all<{ id: string; tableId: string; tableRevision: number; currentRevision: number }>();
  const assignedIds = assigned.results.map(({ tableId }) => tableId);
  if (assignedIds.length && (assignedIds.length !== input.tableIds.length || assignedIds.some((tableId) => !input.tableIds.includes(tableId)))) {
    return apiFailure(context, "CONFLICT", "Use the tables already assigned to this reservation.", 409);
  }
  const selection = await selectReservationTables(db, current.zoneId, current.partySize, input.tableIds, assignedIds, false);
  if (selection.error) return selectionFailure(context, selection.error);

  const now = new Date().toISOString();
  const nextRevision = current.revision + 1;
  const diningSessionId = crypto.randomUUID();
  const operationId = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [];
  const requiredChanges: Array<{ index: number; count: number }> = [];
  const sessionInsertIndex = statements.length;
  const add = (statement: D1PreparedStatement, count = 1) => {
    requiredChanges.push({ index: statements.length, count });
    statements.push(statement);
  };
  statements.push(db.prepare(`INSERT INTO dining_sessions
    (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id, reservation_id)
    SELECT ?, 'active', request.party_size, 1, 0, ?, ?, ?, request.id FROM reservation_requests request
    JOIN reservation_allocations allocation ON allocation.reservation_id = request.id AND allocation.released_at IS NULL
    JOIN zones ON zones.id = allocation.zone_id AND zones.is_synthetic = 0 AND zones.active = 1
    WHERE request.id = ? AND request.status = 'confirmed' AND request.revision = ? AND request.is_synthetic = 0
      AND EXISTS (SELECT 1 FROM actual_service_days day
        WHERE day.id = ? AND day.business_date = request.business_date AND day.status = 'open')
    RETURNING id`)
    .bind(diningSessionId, actor.user.id, now, operationId, id, input.expectedRevision, serviceDay.id));
  add(protectedArrivalAudit(db, actor.user.id, context.get("requestId"), "reservation.dining_session_opened",
    "dining_session", diningSessionId, now, { reservationId: id, partySize: current.partySize, tableCount: selection.tables.length }));
  for (const table of selection.tables) {
    add(db.prepare(`INSERT INTO table_allocations
      (id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?)`)
      .bind(crypto.randomUUID(), diningSessionId, table.id, table.revision, actor.user.id, now, operationId));
    add(db.prepare(`UPDATE dining_tables SET operational_status = 'occupied', revision = revision + 1, updated_at = ?
      WHERE id = ? AND is_synthetic = 0 AND operational_status = ? AND revision = ?
        AND EXISTS (SELECT 1 FROM zones WHERE id = dining_tables.zone_id AND is_synthetic = 0 AND active = 1)`)
      .bind(now, table.id, table.status, table.revision));
    add(protectedArrivalAudit(db, actor.user.id, context.get("requestId"), "dining_session.table_allocated",
      "dining_table", table.id, now, { sessionId: diningSessionId, reservationId: id, revision: table.revision + 1 }));
  }
  add(db.prepare(`UPDATE reservation_requests SET status = 'arrived', revision = revision + 1, updated_at = ?
    WHERE id = ? AND is_synthetic = 0 AND status = 'confirmed' AND revision = ?
      AND EXISTS (SELECT 1 FROM reservation_allocations allocation JOIN zones ON zones.id = allocation.zone_id
        WHERE allocation.reservation_id = reservation_requests.id AND allocation.released_at IS NULL
          AND zones.is_synthetic = 0 AND zones.active = 1)`)
    .bind(now, id, input.expectedRevision));
  add(db.prepare(`INSERT INTO reservation_events
    (id, reservation_id, event_key, prior_state, next_state, actor_id, reason_code, request_id, occurred_at, revision)
    SELECT ?, request.id, ?, 'confirmed', 'arrived', ?, 'guest_arrived', ?, ?, ?
    FROM reservation_requests request WHERE request.id = ? AND request.status = 'arrived'
      AND request.revision = ? AND request.is_synthetic = 0`)
    .bind(crypto.randomUUID(), `protected-arrival:${id}:${nextRevision}`, actor.user.id, context.get("requestId"), now,
      nextRevision, id, nextRevision));
  add(protectedArrivalAudit(db, actor.user.id, context.get("requestId"), "reservation.arrived",
    "reservation", id, now, { reasonCode: "guest_arrived", revision: nextRevision }));
  if (assigned.results.length) {
    add(db.prepare(`UPDATE reservation_table_allocations SET released_by = ?, released_at = ?,
        release_reason = 'guest_arrived', release_actor_type = 'staff'
      WHERE reservation_id = ? AND released_at IS NULL AND EXISTS (
        SELECT 1 FROM reservation_requests request JOIN dining_tables table_row ON table_row.is_synthetic = 0
          JOIN zones zone ON zone.id = table_row.zone_id AND zone.is_synthetic = 0
        WHERE request.id = reservation_table_allocations.reservation_id AND request.status = 'arrived'
          AND request.revision = ? AND request.is_synthetic = 0 AND table_row.id = reservation_table_allocations.table_id)`)
      .bind(actor.user.id, now, id, nextRevision), assigned.results.length);
  }
  add(db.prepare(`UPDATE reservation_allocations SET released_at = ?, release_reason = 'guest_arrived'
    WHERE reservation_id = ? AND released_at IS NULL AND EXISTS (
      SELECT 1 FROM reservation_requests request JOIN zones ON zones.id = reservation_allocations.zone_id
      WHERE request.id = reservation_allocations.reservation_id AND request.status = 'arrived'
        AND request.revision = ? AND request.is_synthetic = 0 AND zones.is_synthetic = 0)`)
    .bind(now, id, nextRevision));
  add(protectedArrivalAudit(db, actor.user.id, context.get("requestId"), "reservation.capacity_released",
    "reservation", id, now, { reasonCode: "guest_arrived", revision: nextRevision }));
  try {
    const results = await db.batch<{ id: string }>(statements);
    if (results[sessionInsertIndex]?.results?.[0]?.id !== diningSessionId
      || requiredChanges.some(({ index, count }) => results[index]?.meta.changes !== count)) {
      return apiFailure(context, "CONFLICT", "The reservation or selected table changed. Reload before continuing.", 409);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/actual_service_day_required/.test(message)) {
      return apiFailure(context, "CONFLICT", "The actual service day is no longer open for this reservation. Reload before continuing.", 409);
    }
    if (/reservation|table|capacity|zone|session|compatib|occupied/i.test(message)) {
      return apiFailure(context, "CONFLICT", "The reservation or seating changed. Reload before continuing.", 409);
    }
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The protected arrival could not be saved.", 503);
  }
  context.header("Cache-Control", "no-store");
  return context.json(ProtectedReservationArrivalResultSchema.parse({ id, status: "arrived", revision: nextRevision,
    zoneId: current.zoneId, updatedAt: now, diningSessionId, tableCount: selection.tables.length, synthetic: false }));
});

reservationApi.post("/reservations", (context) => createPublicReservation(context, "synthetic"));
reservationApi.post("/reservations/actual", (context) => createPublicReservation(context, "actual"));

async function createPublicReservation(context: RequestContext, scope: "synthetic" | "actual") {
  const environment = publicReservationEnvironment(context, scope);
  if (environment instanceof Response) return environment;
  const { db, secret } = environment;
  const synthetic = scope === "synthetic";
  const provenance = Number(synthetic);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the reservation request as JSON.", 415);
  }
  if (context.req.header("origin") && context.req.header("origin") !== new URL(context.req.url).origin) {
    return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  }
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(idempotencyKey)) {
    return apiFailure(context, "INVALID_REQUEST", "A valid request key is required to safely retry this request.", 400);
  }
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The reservation request is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The reservation request is not valid JSON.", 400);
  const parsed = ReservationRequestInputSchema.safeParse(body.value);
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "request", [issue.message]]));
    return apiFailure(context, "INVALID_REQUEST", "Check the reservation details and try again.", 422, fieldErrors);
  }
  const input = parsed.data;
  const policy = await publicReservationPolicy(db, scope);
  if (!policy || !policy.enabled) return apiFailure(context, "SERVICE_UNAVAILABLE", "Reservation requests are currently unavailable.", 503);
  const now = new Date();
  const createdAt = now.toISOString();
  const keyHash = await sha256(scopedIdempotencyKey(idempotencyKey, scope));
  const payloadHash = await sha256(JSON.stringify(input));
  const prior = await db.prepare(`
    SELECT idem.payload_hash AS payloadHash, idem.expires_at AS expiresAt,
           request.public_reference AS reference, request.status AS status, request.created_at AS createdAt,
           request.status_token_expires_at AS statusTokenExpiresAt,
           request.status_token_revoked_at AS revokedAt, request.status_token_hash AS tokenHash
    FROM reservation_idempotency idem
    JOIN reservation_requests request ON request.id = idem.reservation_id
    WHERE idem.idempotency_key_hash = ? AND request.is_synthetic = ? LIMIT 1
  `).bind(keyHash, provenance).first<{ payloadHash: string; expiresAt: string; reference: string; status: string; createdAt: string; statusTokenExpiresAt: string; revokedAt: string | null; tokenHash: string }>();
  if (prior) {
    if (prior.payloadHash !== payloadHash) return apiFailure(context, "CONFLICT", "This request key was already used for different reservation details.", 409);
    if (prior.expiresAt <= createdAt) return apiFailure(context, "CONFLICT", "This retry key has expired. Start a new request.", 409);
    const replayToken = await tokenFor(secret, scopedIdempotencyKey(idempotencyKey, scope));
    if (prior.revokedAt || prior.statusTokenExpiresAt <= createdAt || prior.tokenHash !== await sha256(replayToken)) {
      return apiFailure(context, "CONFLICT", "The status credential is no longer available. Use the approved contact channel.", 409);
    }
    context.header("Cache-Control", "no-store");
    context.header("Referrer-Policy", "no-referrer");
    return context.json(ReservationReceiptSchema.parse({
      reference: prior.reference,
      status: "pending",
      statusToken: replayToken,
      statusTokenExpiresAt: prior.statusTokenExpiresAt,
      createdAt: prior.createdAt,
      synthetic,
    }));
  }

  if (!synthetic && !await actualReservationPrivacyPublished(db, input.locale)) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The published privacy notice is unavailable. Reservation requests are paused.", 503);
  }
  if (input.consentNoticeVersion !== policy.noticeVersion) {
    return apiFailure(context, "INVALID_REQUEST", "The privacy notice has changed. Review it before continuing.", 422, { consentNoticeVersion: ["Review the current notice."] });
  }
  const timingError = validateTiming(input.businessDate, input.requestedTimeLocal, policy, new Date());
  if (timingError) return apiFailure(context, "INVALID_REQUEST", timingError, 422, { businessDate: [timingError] });
  if (input.partySize < policy.minPartySize || input.partySize > policy.maxPartySize) {
    return apiFailure(context, "INVALID_REQUEST", "The party size is outside the configured development range.", 422, { partySize: ["Choose a supported party size."] });
  }
  if (input.contactType === "email" && !z.string().email().safeParse(input.contactValue).success) {
    return apiFailure(context, "INVALID_REQUEST", "Enter a valid email address.", 422, { contactValue: ["Enter a valid email address."] });
  }
  if (input.contactType === "phone" && !/^\+?[0-9 ()-]{7,24}$/.test(input.contactValue)) {
    return apiFailure(context, "INVALID_REQUEST", "Enter a valid phone number.", 422, { contactValue: ["Enter a valid phone number."] });
  }
  if (input.seatingPreference) {
    const zone = await db.prepare("SELECT id FROM zones WHERE id = ? AND active = 1 AND is_synthetic = ? LIMIT 1")
      .bind(input.seatingPreference, provenance).first();
    if (!zone) return apiFailure(context, "INVALID_REQUEST", "Choose an available seating preference.", 422, { seatingPreference: ["Choose an available option."] });
  }
  const weekday = new Date(`${input.businessDate}T12:00:00+07:00`).getUTCDay();
  const window = await db.prepare(`
    SELECT service_window.duration_minutes AS durationMinutes, service_window.ends_at_local AS endsAtLocal
    FROM reservation_service_windows service_window
    WHERE service_window.weekday = ? AND service_window.active = 1 AND service_window.is_synthetic = ?
      AND service_window.starts_at_local <= ? AND service_window.ends_at_local > ?
      AND (service_window.zone_id IS NULL OR service_window.zone_id = ? OR ? IS NULL)
      AND (service_window.zone_id IS NULL OR EXISTS (SELECT 1 FROM zones active_zone
        WHERE active_zone.id = service_window.zone_id AND active_zone.active = 1 AND active_zone.is_synthetic = ?))
      AND NOT EXISTS (SELECT 1 FROM reservation_blackouts blackout
        WHERE blackout.business_date = ? AND blackout.active = 1 AND blackout.is_synthetic = ?
          AND (blackout.zone_id IS NULL
            OR (? IS NOT NULL AND blackout.zone_id = ?)
            OR (? IS NULL AND service_window.zone_id IS NOT NULL AND blackout.zone_id = service_window.zone_id)))
    ORDER BY CASE WHEN service_window.zone_id = ? THEN 0 ELSE 1 END LIMIT 1
  `).bind(weekday, provenance, input.requestedTimeLocal, input.requestedTimeLocal, input.seatingPreference, input.seatingPreference,
    provenance, input.businessDate, provenance, input.seatingPreference, input.seatingPreference, input.seatingPreference, input.seatingPreference)
    .first<{ durationMinutes: number; endsAtLocal: string }>();
  if (!window || addLocalMinutes(input.requestedTimeLocal, window.durationMinutes) > window.endsAtLocal) {
    return apiFailure(context, "INVALID_REQUEST", "The requested time is outside the configured synthetic service window.", 422, { requestedTimeLocal: ["Choose a time within the displayed development window."] });
  }

  const startAt = new Date(`${input.businessDate}T${input.requestedTimeLocal}:00+07:00`);
  const expiresAt = new Date(now.getTime() + policy.statusTokenTtlHours * 60 * 60 * 1000).toISOString();
  const idemExpiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
  const limited = await consumeRateLimit(db, "create", context.req.header("cf-connecting-ip") ?? "local-development", createdAt, 8, 10, scope);
  if (!limited) return apiFailure(context, "RATE_LIMITED", "Too many reservation attempts. Wait a little before trying again.", 429);
  const id = crypto.randomUUID();
  const reference = `NNA-${crypto.randomUUID().toUpperCase()}`;
  const token = await tokenFor(secret, scopedIdempotencyKey(idempotencyKey, scope));
  const statusTokenHash = await sha256(token);
  const contactValue = input.contactType === "email" ? input.contactValue.toLowerCase() : input.contactValue.replace(/[ ()-]/g, "");
  const campaignLink = input.campaignContentId ? await db.prepare(`SELECT link.id FROM campaign_links link
    JOIN campaigns campaign ON campaign.id = link.campaign_id
    WHERE link.content_id = ? AND link.state = 'active' AND campaign.status = 'active'
      AND link.destination_path = ?
      AND campaign.start_at <= ? AND campaign.end_at > ?
      AND ${synthetic ? "(campaign.is_synthetic = 1 OR campaign.owner_publication_approved = 1)"
        : "campaign.is_synthetic = 0 AND campaign.owner_publication_approved = 1"}
    LIMIT 1`).bind(input.campaignContentId, input.locale === "en" ? "/en/reservations" : "/reservations", createdAt, createdAt).first<{ id: string }>() : null;
  try {
    const statements = [
      db.prepare(`INSERT INTO reservation_requests
        (id, public_reference, locale, business_date, requested_time_local, starts_at_utc, party_size, seating_preference,
         guest_name, contact_type, contact_value, special_request, consent_notice_version, status, revision,
         status_token_hash, status_token_expires_at, is_synthetic, created_at, updated_at, campaign_link_id, self_reported_source)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id, reference, input.locale, input.businessDate, input.requestedTimeLocal, startAt.toISOString(), input.partySize,
          input.seatingPreference, input.guestName, input.contactType, contactValue, input.specialRequest, policy.noticeVersion,
          statusTokenHash, expiresAt, provenance, createdAt, createdAt, campaignLink?.id ?? null, input.selfReportedSource ?? null),
      db.prepare(`INSERT INTO reservation_events
        (id, reservation_id, event_key, prior_state, next_state, actor_id, reason_code, request_id, occurred_at, revision)
        VALUES (?, ?, ?, NULL, 'pending', NULL, 'public_request', ?, ?, 1)`)
        .bind(crypto.randomUUID(), id, `reservation-created:${keyHash}`, context.get("requestId"), createdAt),
      db.prepare(`INSERT INTO reservation_idempotency
        (idempotency_key_hash, payload_hash, reservation_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)`)
        .bind(keyHash, payloadHash, id, createdAt, idemExpiresAt),
    ];
    if (synthetic) statements.push(db.prepare(`INSERT INTO notification_outbox
        (id, reservation_id, event_type, channel, state, idempotency_key, attempts, created_at, updated_at)
        VALUES (?, ?, 'reservation.request.received', 'synthetic', 'pending', ?, 0, ?, ?)`)
        .bind(crypto.randomUUID(), id, `reservation-requested:${id}`, createdAt, createdAt));
    await db.batch(statements);
  } catch {
    const replay = await db.prepare(`
      SELECT idem.payload_hash AS payloadHash, idem.expires_at AS expiresAt,
             request.public_reference AS reference, request.status AS status, request.created_at AS createdAt,
             request.status_token_expires_at AS statusTokenExpiresAt,
             request.status_token_revoked_at AS revokedAt, request.status_token_hash AS tokenHash
      FROM reservation_idempotency idem JOIN reservation_requests request ON request.id = idem.reservation_id
      WHERE idem.idempotency_key_hash = ? AND request.is_synthetic = ? LIMIT 1
    `).bind(keyHash, provenance).first<{ payloadHash: string; expiresAt: string; reference: string; status: string; createdAt: string; statusTokenExpiresAt: string; revokedAt: string | null; tokenHash: string }>();
    if (!replay || replay.payloadHash !== payloadHash || replay.expiresAt <= createdAt) {
      return apiFailure(context, "SERVICE_UNAVAILABLE", "The reservation could not be saved. Your details were not confirmed.", 503);
    }
    if (replay.revokedAt || replay.statusTokenExpiresAt <= createdAt || replay.tokenHash !== statusTokenHash) {
      return apiFailure(context, "CONFLICT", "The status credential is no longer available. Use the approved contact channel.", 409);
    }
    context.header("Cache-Control", "no-store");
    context.header("Referrer-Policy", "no-referrer");
    return context.json(ReservationReceiptSchema.parse({ reference: replay.reference, status: "pending",
      statusToken: token, statusTokenExpiresAt: replay.statusTokenExpiresAt, createdAt: replay.createdAt, synthetic }));
  }

  context.header("Cache-Control", "no-store");
  context.header("Referrer-Policy", "no-referrer");
  return context.json(ReservationReceiptSchema.parse({ reference, status: "pending", statusToken: token,
    statusTokenExpiresAt: expiresAt, createdAt, synthetic }), 201);
}

reservationApi.get("/reservations/:token", (context) => publicReservationStatus(context, "synthetic"));
reservationApi.get("/reservations/actual/:token", (context) => publicReservationStatus(context, "actual"));

async function publicReservationStatus(context: RequestContext, scope: "synthetic" | "actual") {
  const environment = publicReservationEnvironment(context, scope);
  if (environment instanceof Response) return environment;
  const provenance = Number(scope === "synthetic");
  const token = context.req.param("token") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(token)) return reservationNotFound(context);
  const now = new Date().toISOString();
  const limited = await consumeRateLimit(environment.db, "status", context.req.header("cf-connecting-ip") ?? "local-development", now, 30, 10, scope);
  if (!limited) return apiFailure(context, "RATE_LIMITED", "Too many status checks. Wait a little before trying again.", 429);
  const row = await environment.db.prepare(`
    SELECT public_reference AS reference, locale, business_date AS businessDate,
           requested_time_local AS requestedTimeLocal, party_size AS partySize,
           status, updated_at AS updatedAt, is_synthetic AS synthetic
    FROM reservation_requests
    WHERE status_token_hash = ? AND status_token_expires_at > ? AND status_token_revoked_at IS NULL AND is_synthetic = ? LIMIT 1
  `).bind(await sha256(token), now, provenance).first<Record<string, unknown>>();
  if (!row) return reservationNotFound(context);
  context.header("Cache-Control", "no-store");
  context.header("Referrer-Policy", "no-referrer");
  context.header("X-Robots-Tag", "noindex, nofollow");
  return context.json(ReservationStatusSchema.parse({ ...row, synthetic: Boolean(row.synthetic) }));
}

reservationApi.get("/reservation-config/public", (context) => publicReservationConfiguration(context, "synthetic"));
reservationApi.get("/reservation-config/public/actual", (context) => publicReservationConfiguration(context, "actual"));

async function publicReservationConfiguration(context: RequestContext, scope: "synthetic" | "actual") {
  const environment = publicReservationEnvironment(context, scope);
  if (environment instanceof Response) return environment;
  const provenance = Number(scope === "synthetic");
  const policy = await publicReservationPolicy(environment.db, scope);
  if (!policy) return apiFailure(context, "SERVICE_UNAVAILABLE", "Published reservation settings are unavailable.", 503);
  const today = bangkokToday();
  const latestDate = bangkokDateAfter(today, policy.maxAdvanceDays);
  const [zones, windows, blackouts] = await Promise.all([
    environment.db.prepare(`SELECT id, name_th AS nameTh, name_en AS nameEn FROM zones
      WHERE active = 1 AND is_synthetic = ? ORDER BY id`).bind(provenance).all<{ id: string; nameTh: string; nameEn: string }>(),
    environment.db.prepare(`SELECT window.zone_id AS zoneId, window.weekday,
        window.starts_at_local AS startsAtLocal, window.ends_at_local AS endsAtLocal,
        window.duration_minutes AS durationMinutes
      FROM reservation_service_windows window
      WHERE window.active = 1 AND window.is_synthetic = ?
        AND (window.zone_id IS NULL OR EXISTS (SELECT 1 FROM zones zone
          WHERE zone.id = window.zone_id AND zone.active = 1 AND zone.is_synthetic = ?))
      ORDER BY window.weekday, window.starts_at_local, window.zone_id`).bind(provenance, provenance).all(),
    environment.db.prepare(`SELECT business_date AS businessDate, zone_id AS zoneId
      FROM reservation_blackouts WHERE active = 1 AND is_synthetic = ?
        AND (zone_id IS NULL OR EXISTS (SELECT 1 FROM zones zone WHERE zone.id = reservation_blackouts.zone_id
          AND zone.is_synthetic = ?))
        AND business_date BETWEEN ? AND ? ORDER BY business_date, zone_id LIMIT 500`)
      .bind(provenance, provenance, today, latestDate).all<{ businessDate: string; zoneId: string | null }>(),
  ]);
  context.header("Cache-Control", "no-store");
  context.header("Referrer-Policy", "no-referrer");
  return context.json(ReservationPublicConfigurationSchema.parse({
    policy,
    zones: zones.results,
    serviceWindows: windows.results.map((window) => ({ ...window, zoneId: window.zoneId ?? null })),
    blackouts: blackouts.results.map((blackout) => ({ ...blackout, zoneId: blackout.zoneId ?? null })),
  }));
}

reservationApi.post("/reservations/:token/cancel", (context) => publicReservationCancellation(context, "synthetic"));
reservationApi.post("/reservations/actual/:token/cancel", (context) => publicReservationCancellation(context, "actual"));

async function publicReservationCancellation(context: RequestContext, scope: "synthetic" | "actual") {
  const environment = publicReservationEnvironment(context, scope);
  if (environment instanceof Response) return environment;
  const synthetic = scope === "synthetic";
  const provenance = Number(synthetic);
  const token = context.req.param("token") ?? "";
  if (!/^[a-f0-9]{64}$/i.test(token)) return reservationNotFound(context);
  if (context.req.header("origin") && context.req.header("origin") !== new URL(context.req.url).origin) {
    return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  }
  const now = new Date().toISOString();
  const limited = await consumeRateLimit(environment.db, "status", context.req.header("cf-connecting-ip") ?? "local-development", now, 30, 10, scope);
  if (!limited) return apiFailure(context, "RATE_LIMITED", "Too many reservation actions. Wait a little before trying again.", 429);
  const tokenHash = await sha256(token);
  const request = await environment.db.prepare(`SELECT id, public_reference AS reference, locale,
      business_date AS businessDate, requested_time_local AS requestedTimeLocal, party_size AS partySize,
      status, revision, starts_at_utc AS startsAtUtc, updated_at AS updatedAt,
      status_token_expires_at AS tokenExpiresAt,
      contact_type AS contactType, is_synthetic AS synthetic
    FROM reservation_requests
    WHERE status_token_hash = ? AND status_token_expires_at > ?
      AND status_token_revoked_at IS NULL AND is_synthetic = ? LIMIT 1`)
    .bind(tokenHash, now, provenance).first<{ id: string; reference: string; locale: "th-TH" | "en";
      businessDate: string; requestedTimeLocal: string; partySize: number; status: ReservationStatus["status"];
      revision: number; startsAtUtc: string; updatedAt: string; tokenExpiresAt: string; contactType: string; synthetic: number }>();
  if (!request) return reservationNotFound(context);
  if (request.status === "cancelled") {
    context.header("Cache-Control", "no-store");
    context.header("Referrer-Policy", "no-referrer");
    context.header("X-Robots-Tag", "noindex, nofollow");
    return context.json(ReservationStatusSchema.parse({ ...request, synthetic: Boolean(request.synthetic) }));
  }
  if (!(["pending", "confirmed"] as const).includes(request.status as "pending" | "confirmed")) {
    return apiFailure(context, "CONFLICT", "This reservation cannot be cancelled online.", 409);
  }
  const policy = await publicReservationPolicy(environment.db, scope);
  if (!policy) return apiFailure(context, "SERVICE_UNAVAILABLE", "Published reservation settings are unavailable.", 503);
  const startAt = Date.parse(request.startsAtUtc);
  if (!Number.isFinite(startAt)) return apiFailure(context, "SERVICE_UNAVAILABLE", "The reservation schedule is unavailable.", 503);
  if (Date.parse(now) > startAt - policy.cancellationDeadlineMinutes * 60000) {
    return apiFailure(context, "CONFLICT", "The online cancellation deadline has passed.", 409);
  }
  const assignments = await environment.db.prepare(`SELECT assignment.id, assignment.table_id AS tableId
    FROM reservation_table_allocations assignment JOIN reservation_requests request
      ON request.id = assignment.reservation_id AND request.is_synthetic = ?
    WHERE assignment.reservation_id = ? AND assignment.released_at IS NULL ORDER BY assignment.table_id`)
    .bind(provenance, request.id).all<{ id: string; tableId: string }>();
  const nextRevision = request.revision + 1;
  const statements = [
    environment.db.prepare(`UPDATE reservation_requests SET status = 'cancelled', revision = ?, updated_at = ?
      WHERE id = ? AND status = ? AND revision = ? AND is_synthetic = ?${synthetic ? "" : " RETURNING id"}`)
      .bind(nextRevision, now, request.id, request.status, request.revision, provenance),
    environment.db.prepare(`INSERT INTO reservation_events
      (id, reservation_id, event_key, prior_state, next_state, actor_id, reason_code, request_id, occurred_at, revision)
      SELECT ?, ?, ?, ?, 'cancelled', NULL, 'customer_requested', ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM reservation_requests WHERE id = ? AND status = 'cancelled' AND revision = ? AND is_synthetic = ?)
        AND NOT EXISTS (SELECT 1 FROM reservation_events WHERE reservation_id = ? AND revision = ?)`)
      .bind(crypto.randomUUID(), request.id, `customer:${request.id}:${nextRevision}`, request.status,
        context.get("requestId"), now, nextRevision, request.id, nextRevision, provenance, request.id, nextRevision),
    environment.db.prepare(`UPDATE reservation_allocations SET released_at = ?, release_reason = 'customer_cancelled'
      WHERE reservation_id = ? AND released_at IS NULL AND EXISTS
        (SELECT 1 FROM reservation_requests WHERE id = ? AND status = 'cancelled' AND revision = ? AND is_synthetic = ?)`)
      .bind(now, request.id, request.id, nextRevision, provenance),
    environment.db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, NULL, 'reservation.customer_cancelled', 'reservation', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM reservation_events
        WHERE reservation_id = ? AND event_key = ? AND request_id = ?
          AND actor_id IS NULL AND reason_code = 'customer_requested' AND next_state = 'cancelled')
        AND NOT EXISTS (SELECT 1 FROM audit_events WHERE entity_type = 'reservation' AND entity_id = ?
          AND action = 'reservation.customer_cancelled')`)
      .bind(crypto.randomUUID(), request.id, context.get("requestId"), now,
        JSON.stringify({ actorType: "status_token_holder", reasonCode: "customer_requested", revision: nextRevision,
          executionScope: synthetic ? "local_synthetic" : "protected_actual",
          releasedTableIds: assignments.results.map(({ tableId }) => tableId) }), request.id,
        `customer:${request.id}:${nextRevision}`, context.get("requestId"), request.id),
  ];
  if (synthetic) {
    statements.push(
      environment.db.prepare(`UPDATE notification_outbox SET state = 'cancelled',
          last_error_code = 'superseded_reservation_update', lease_until = NULL, updated_at = ?
        WHERE reservation_id = ? AND channel = 'email' AND provider_state = 'not_submitted'
          AND state IN ('pending', 'retry') AND EXISTS (
            SELECT 1 FROM reservation_events event WHERE event.reservation_id = notification_outbox.reservation_id
              AND event.revision < ? AND notification_outbox.idempotency_key =
                'reservation-change:' || event.reservation_id || ':' || event.revision)
          AND EXISTS (SELECT 1 FROM reservation_requests
            WHERE id = ? AND status = 'cancelled' AND revision = ? AND is_synthetic = 1)`)
        .bind(now, request.id, nextRevision, request.id, nextRevision),
      environment.db.prepare(`INSERT INTO notification_outbox
        (id, reservation_id, event_type, channel, state, idempotency_key, attempts, created_at, updated_at)
        SELECT ?, id, 'reservation.cancelled', ?, 'pending', ?, 0, ?, ? FROM reservation_requests
        WHERE id = ? AND status = 'cancelled' AND revision = ? AND is_synthetic = 1
          AND NOT EXISTS (SELECT 1 FROM notification_outbox WHERE idempotency_key = ?)`)
        .bind(crypto.randomUUID(), reservationNotificationChannel(true, request.contactType, "cancelled"),
          `reservation-change:${request.id}:${nextRevision}`, now, now, request.id, nextRevision,
          `reservation-change:${request.id}:${nextRevision}`),
    );
  }
  for (const assignment of assignments.results) {
    statements.push(
      environment.db.prepare(`UPDATE reservation_table_allocations SET released_at = ?, release_reason = 'cancelled', release_actor_type = 'guest'
        WHERE id = ? AND released_at IS NULL AND EXISTS
          (SELECT 1 FROM reservation_requests WHERE id = ? AND status = 'cancelled' AND revision = ? AND is_synthetic = ?)`)
        .bind(now, assignment.id, request.id, nextRevision, provenance),
      environment.db.prepare(`UPDATE dining_tables SET operational_status = 'available', revision = revision + 1, updated_at = ?
        WHERE id = ? AND operational_status = 'reserved' AND is_synthetic = ?
          AND EXISTS (SELECT 1 FROM reservation_table_allocations WHERE id = ? AND reservation_id = ?
            AND released_at = ? AND release_reason = 'cancelled' AND release_actor_type = 'guest')
          AND EXISTS (SELECT 1 FROM reservation_requests WHERE id = ? AND status = 'cancelled'
            AND revision = ? AND is_synthetic = ?)
          AND NOT EXISTS (SELECT 1 FROM reservation_table_allocations active
            WHERE active.table_id = dining_tables.id AND active.released_at IS NULL)`)
        .bind(now, assignment.tableId, provenance, assignment.id, request.id, now, request.id, nextRevision, provenance),
    );
  }
  let result: D1Result[];
  try {
    result = await environment.db.batch(statements);
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The reservation could not be cancelled. Check its current status.", 503);
  }
  if ((synthetic && result[0]?.meta.changes !== 1) || (!synthetic && result[0]?.results?.length !== 1)) {
    const latest = await environment.db.prepare(`SELECT public_reference AS reference, locale,
        business_date AS businessDate, requested_time_local AS requestedTimeLocal, party_size AS partySize,
        status, updated_at AS updatedAt, is_synthetic AS synthetic
      FROM reservation_requests WHERE status_token_hash = ? AND status_token_expires_at > ?
        AND status_token_revoked_at IS NULL AND is_synthetic = ? LIMIT 1`)
      .bind(tokenHash, new Date().toISOString(), provenance).first<Record<string, unknown>>();
    if (latest?.status === "cancelled") {
      context.header("Cache-Control", "no-store");
      context.header("Referrer-Policy", "no-referrer");
      context.header("X-Robots-Tag", "noindex, nofollow");
      return context.json(ReservationStatusSchema.parse({ ...latest, synthetic: Boolean(latest.synthetic) }));
    }
    return apiFailure(context, "CONFLICT", "The reservation changed before cancellation. Check its current status.", 409);
  }
  context.header("Cache-Control", "no-store");
  context.header("Referrer-Policy", "no-referrer");
  context.header("X-Robots-Tag", "noindex, nofollow");
  return context.json(ReservationStatusSchema.parse({ ...request, status: "cancelled", updatedAt: now,
    synthetic: Boolean(request.synthetic) }));
}

reservationApi.get("/staff/reservations", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to view reservations.", 401);
  if (!hasCapability(actor, "reservations:read")) return apiFailure(context, "FORBIDDEN", "This account cannot view reservations.", 403);
  const dateValue = context.req.query("date") ?? bangkokToday();
  if (!isDate(dateValue)) return apiFailure(context, "INVALID_REQUEST", "The requested date is invalid.", 400, { date: ["Use a real YYYY-MM-DD date."] });
  const statusValue = context.req.query("status");
  const status = statusValue && ["pending", "confirmed", "declined", "cancelled", "expired", "arrived", "no_show"].includes(statusValue) ? statusValue : null;
  if (statusValue && !status) return apiFailure(context, "INVALID_REQUEST", "The requested status is invalid.", 400);
  const zoneId = context.req.query("zoneId") ?? null;
  const result = await environment.db.prepare(`
    SELECT request.id, request.public_reference AS reference, request.locale,
      request.business_date AS businessDate, request.requested_time_local AS requestedTimeLocal,
      request.party_size AS partySize, request.status, request.updated_at AS updatedAt,
      request.is_synthetic AS synthetic, request.revision,
      allocation.zone_id AS zoneId, zone.name_th AS zoneNameTh, zone.name_en AS zoneNameEn,
      request.created_at AS createdAt
    FROM reservation_requests request
    LEFT JOIN reservation_allocations allocation ON allocation.id = (
      SELECT latest.id FROM reservation_allocations latest WHERE latest.reservation_id = request.id
      ORDER BY latest.allocated_at DESC, latest.id DESC LIMIT 1)
    LEFT JOIN zones zone ON zone.id = allocation.zone_id
    WHERE request.is_synthetic = 1 AND request.business_date = ?
      AND (? IS NULL OR request.status = ?) AND (? IS NULL OR allocation.zone_id = ?)
    ORDER BY CASE request.status WHEN 'pending' THEN 0 WHEN 'confirmed' THEN 1 ELSE 2 END,
      request.requested_time_local, request.created_at LIMIT 200
  `).bind(dateValue, status, status, zoneId, zoneId).all();
  context.header("Cache-Control", "no-store");
  return context.json(ReservationStaffListSchema.parse({ businessDate: dateValue, items: result.results.map((row) => ({
    ...row,
    synthetic: Boolean(row.synthetic),
    zoneId: row.zoneId ?? null,
    zoneNameTh: row.zoneNameTh ?? null,
    zoneNameEn: row.zoneNameEn ?? null,
  })) }));
});

reservationApi.get("/staff/reservations/:id", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to view reservation details.", 401);
  if (!hasCapability(actor, "reservations:read")) return apiFailure(context, "FORBIDDEN", "This account cannot view reservation details.", 403);
  const id = context.req.param("id");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  const row = await environment.db.prepare(`
    SELECT request.id, request.public_reference AS reference, request.locale,
      request.business_date AS businessDate, request.requested_time_local AS requestedTimeLocal,
      request.party_size AS partySize, request.status, request.updated_at AS updatedAt,
      request.is_synthetic AS synthetic, request.revision, request.guest_name AS guestName,
      request.contact_type AS contactType, request.contact_value AS contactValue,
      request.special_request AS specialRequest, request.created_at AS createdAt,
      allocation.zone_id AS zoneId, zone.name_th AS zoneNameTh, zone.name_en AS zoneNameEn
    FROM reservation_requests request
    LEFT JOIN reservation_allocations allocation ON allocation.id = (
      SELECT latest.id FROM reservation_allocations latest WHERE latest.reservation_id = request.id
      ORDER BY latest.allocated_at DESC, latest.id DESC LIMIT 1)
    LEFT JOIN zones zone ON zone.id = allocation.zone_id
    WHERE request.id = ? AND request.is_synthetic = 1 LIMIT 1
  `).bind(id).first<Record<string, unknown>>();
  if (!row) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  context.header("Cache-Control", "no-store");
  return context.json(ReservationStaffRecordSchema.parse({
    ...row,
    synthetic: Boolean(row.synthetic),
    zoneId: row.zoneId ?? null,
    zoneNameTh: row.zoneNameTh ?? null,
    zoneNameEn: row.zoneNameEn ?? null,
    specialRequest: row.specialRequest ?? null,
  }));
});

reservationApi.get("/staff/reservations/:id/arrival-options", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to seat an arriving reservation.", 401);
  if (!hasCapability(actor, "reservations:write")) return apiFailure(context, "FORBIDDEN", "This account cannot seat reservations.", 403);
  const id = context.req.param("id");
  const booking = await environment.db.prepare(`SELECT request.party_size AS partySize, allocation.zone_id AS zoneId
    FROM reservation_requests request JOIN reservation_allocations allocation
      ON allocation.reservation_id = request.id AND allocation.released_at IS NULL
    WHERE request.id = ? AND request.status = 'confirmed' AND request.is_synthetic = 1 LIMIT 1`)
    .bind(id).first<{ partySize: number; zoneId: string }>();
  if (!booking) return apiFailure(context, "CONFLICT", "Only a confirmed reservation with active seating can be assigned tables.", 409);
  const [tables, pairs, assigned] = await Promise.all([
    environment.db.prepare(`SELECT table_row.id, table_row.display_id AS displayId, table_row.capacity
      FROM dining_tables table_row JOIN zones ON zones.id = table_row.zone_id
      WHERE table_row.zone_id = ? AND (table_row.operational_status = 'available' OR EXISTS (
          SELECT 1 FROM reservation_table_allocations assignment
          WHERE assignment.reservation_id = ? AND assignment.table_id = table_row.id AND assignment.released_at IS NULL))
        AND table_row.is_synthetic = 1 AND zones.active = 1 AND zones.is_synthetic = 1
      ORDER BY table_row.table_number LIMIT 500`).bind(booking.zoneId, id).all<{ id: string; displayId: string; capacity: number }>(),
    environment.db.prepare(`SELECT pair.first_table_id AS firstTableId, pair.second_table_id AS secondTableId
      FROM table_compatibility pair
      JOIN dining_tables first_table ON first_table.id = pair.first_table_id
      JOIN dining_tables second_table ON second_table.id = pair.second_table_id
      WHERE pair.active = 1 AND pair.is_synthetic = 1 AND first_table.zone_id = ? AND second_table.zone_id = ?
      LIMIT 2000`).bind(booking.zoneId, booking.zoneId).all<{ firstTableId: string; secondTableId: string }>(),
    environment.db.prepare(`SELECT table_id AS tableId FROM reservation_table_allocations
      WHERE reservation_id = ? AND released_at IS NULL ORDER BY table_id`).bind(id).all<{ tableId: string }>(),
  ]);
  const parsed = ReservationArrivalOptionsSchema.safeParse({ zoneId: booking.zoneId, partySize: booking.partySize,
    tables: tables.results, compatiblePairs: pairs.results, assignedTableIds: assigned.results.map(({ tableId }) => tableId) });
  if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "Reservation seating options are unavailable.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(parsed.data);
});

reservationApi.post("/staff/reservations/:id/tables", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to assign reservation tables.", 401);
  if (!hasCapability(actor, "reservations:write")) return apiFailure(context, "FORBIDDEN", "This account cannot assign reservation tables.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const id = context.req.param("id");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the table assignment as JSON.", 415);
  }
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The table assignment is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The table assignment is not valid JSON.", 400);
  const parsedInput = ReservationTableAssignmentInputSchema.safeParse(body.value);
  if (!parsedInput.success) return apiFailure(context, "INVALID_REQUEST", "Choose compatible tables with enough seats.", 422,
    Object.fromEntries(parsedInput.error.issues.map((issue) => [issue.path.join(".") || "request", [issue.message]])));
  const input = parsedInput.data;
  const booking = await environment.db.prepare(`SELECT request.status, request.revision, request.party_size AS partySize,
      allocation.zone_id AS zoneId
    FROM reservation_requests request JOIN reservation_allocations allocation
      ON allocation.reservation_id = request.id AND allocation.released_at IS NULL
    WHERE request.id = ? AND request.is_synthetic = 1 LIMIT 1`).bind(id)
    .first<{ status: string; revision: number; partySize: number; zoneId: string }>();
  if (!booking) return apiFailure(context, "NOT_FOUND", "The reservation seating assignment was not found.", 404);
  if (booking.status !== "confirmed" || booking.revision !== input.expectedRevision) {
    return apiFailure(context, "CONFLICT", "The reservation changed or is no longer confirmed.", 409);
  }
  const previous = await environment.db.prepare(`SELECT assignment.id, assignment.table_id AS tableId,
      assignment.table_revision AS tableRevision, table_row.revision AS currentRevision
    FROM reservation_table_allocations assignment JOIN dining_tables table_row ON table_row.id = assignment.table_id
    WHERE assignment.reservation_id = ? AND assignment.released_at IS NULL ORDER BY assignment.table_id`).bind(id)
    .all<{ id: string; tableId: string; tableRevision: number; currentRevision: number }>();
  const selection = await selectReservationTables(environment.db, booking.zoneId, booking.partySize, input.tableIds,
    previous.results.map(({ tableId }) => tableId));
  if (selection.error) return selectionFailure(context, selection.error);
  const previousIds = previous.results.map(({ tableId }) => tableId).sort();
  const nextIds = input.tableIds.slice().sort();
  if (previousIds.length === nextIds.length && previousIds.every((tableId, index) => tableId === nextIds[index])) {
    context.header("Cache-Control", "no-store");
    return context.json(ReservationTableAssignmentResultSchema.parse({ id, revision: booking.revision, tableIds: nextIds }));
  }

  const now = new Date().toISOString();
  const nextRevision = booking.revision + 1;
  const operationId = crypto.randomUUID();
  const nextSet = new Set(input.tableIds);
  const previousSet = new Set(previousIds);
  const statements = [environment.db.prepare(`UPDATE reservation_requests SET revision = ?, updated_at = ?, table_assignment_operation_id = ?
    WHERE id = ? AND status = 'confirmed' AND revision = ? AND is_synthetic = 1`)
    .bind(nextRevision, now, operationId, id, input.expectedRevision)];
  for (const assignment of previous.results.filter(({ tableId }) => !nextSet.has(tableId))) {
    statements.push(
      environment.db.prepare(`UPDATE reservation_table_allocations SET released_by = ?, released_at = ?, release_reason = 'reassigned', release_actor_type = 'staff'
        WHERE id = ? AND released_at IS NULL AND EXISTS (SELECT 1 FROM reservation_requests
          WHERE id = ? AND status = 'confirmed' AND revision = ? AND table_assignment_operation_id = ?)`)
        .bind(actor.user.id, now, assignment.id, id, nextRevision, operationId),
      environment.db.prepare(`UPDATE dining_tables SET operational_status = 'available', revision = revision + 1, updated_at = ?
        WHERE id = ? AND operational_status = 'reserved' AND revision = ? AND EXISTS (
          SELECT 1 FROM reservation_table_allocations WHERE id = ? AND released_at = ? AND release_reason = 'reassigned')
        AND EXISTS (SELECT 1 FROM reservation_requests WHERE id = ? AND status = 'confirmed'
          AND revision = ? AND table_assignment_operation_id = ?)`)
        .bind(now, assignment.tableId, assignment.currentRevision, assignment.id, now, id, nextRevision, operationId),
    );
  }
  for (const table of selection.tables.filter(({ id: tableId }) => !previousSet.has(tableId))) {
    const allocationId = crypto.randomUUID();
    statements.push(
      environment.db.prepare(`INSERT INTO reservation_table_allocations
        (id, reservation_id, table_id, operation_id, table_revision, allocated_by, allocated_at)
        SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM reservation_requests
          WHERE id = ? AND status = 'confirmed' AND revision = ? AND table_assignment_operation_id = ?)`)
        .bind(allocationId, id, table.id, operationId, table.revision, actor.user.id, now, id, nextRevision, operationId),
      environment.db.prepare(`UPDATE dining_tables SET operational_status = 'reserved', revision = revision + 1, updated_at = ?
        WHERE id = ? AND operational_status = 'available' AND revision = ? AND EXISTS (
          SELECT 1 FROM reservation_table_allocations WHERE id = ? AND operation_id = ? AND released_at IS NULL)`)
        .bind(now, table.id, table.revision, allocationId, operationId),
    );
  }
  statements.push(environment.db.prepare(`INSERT INTO audit_events
    (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, 'reservation.tables_assigned', 'reservation', ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM reservation_requests WHERE id = ? AND status = 'confirmed'
      AND revision = ? AND table_assignment_operation_id = ?)`)
    .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
      JSON.stringify({ tableIds: nextIds, revision: nextRevision }), id, nextRevision, operationId));
  try {
    const result = await environment.db.batch(statements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The reservation changed. Reload it and try again.", 409);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/reservation_table|reserved_table|table_allocation|table compatibility|table_compatibility|capacity|zone/i.test(message)) {
      return apiFailure(context, "CONFLICT", "The table assignment changed. Reload the available tables and try again.", 409);
    }
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The table assignment could not be saved.", 503);
  }
  context.header("Cache-Control", "no-store");
  return context.json(ReservationTableAssignmentResultSchema.parse({ id, revision: nextRevision, tableIds: nextIds }));
});

reservationApi.get("/staff/reservation-config", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to view reservation settings.", 401);
  if (!hasCapability(actor, "reservations:read")) return apiFailure(context, "FORBIDDEN", "This account cannot view reservation settings.", 403);
  const [policyRow, latestRow, zones, windows, blackouts] = await Promise.all([
    environment.db.prepare("SELECT revision, value_json AS valueJson FROM settings_revisions WHERE setting_key = 'reservation_policy' AND state = 'published' ORDER BY revision DESC LIMIT 1").first<{ revision: number; valueJson: string }>(),
    environment.db.prepare("SELECT revision, state, value_json AS valueJson FROM settings_revisions WHERE setting_key = 'reservation_policy' ORDER BY revision DESC LIMIT 1").first<{ revision: number; state: "draft" | "approved" | "published"; valueJson: string }>(),
    environment.db.prepare("SELECT id, name_th AS nameTh, name_en AS nameEn, capacity, active, revision, is_synthetic AS synthetic FROM zones WHERE is_synthetic = 1 ORDER BY id").all<Record<string, unknown>>(),
    environment.db.prepare("SELECT id, zone_id AS zoneId, weekday, starts_at_local AS startsAtLocal, ends_at_local AS endsAtLocal, duration_minutes AS durationMinutes, active, revision, is_synthetic AS synthetic FROM reservation_service_windows WHERE is_synthetic = 1 ORDER BY weekday, starts_at_local").all<Record<string, unknown>>(),
    environment.db.prepare("SELECT id, business_date AS businessDate, zone_id AS zoneId, reason_code AS reasonCode, active, revision, is_synthetic AS synthetic FROM reservation_blackouts WHERE is_synthetic = 1 ORDER BY business_date LIMIT 200").all<Record<string, unknown>>(),
  ]);
  if (!policyRow || !latestRow) return apiFailure(context, "SERVICE_UNAVAILABLE", "Synthetic reservation settings are unavailable.", 503);
  let policy: unknown;
  let latestPolicy: unknown;
  try { policy = JSON.parse(policyRow.valueJson); latestPolicy = JSON.parse(latestRow.valueJson); }
  catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Synthetic reservation settings are unavailable.", 503); }
  context.header("Cache-Control", "no-store");
  return context.json(ReservationConfigurationSchema.parse({
    policy,
    currentPolicyRevision: policyRow.revision,
    latestPolicyRevision: latestRow.revision,
    latestPolicy,
    latestPolicyState: latestRow.state,
    zones: zones.results.map((row) => ({ ...row, active: Boolean(row.active), synthetic: Boolean(row.synthetic) })),
    serviceWindows: windows.results.map((row) => ({ ...row, active: Boolean(row.active), synthetic: Boolean(row.synthetic), zoneId: row.zoneId ?? null })),
    blackouts: blackouts.results.map((row) => ({ ...row, active: Boolean(row.active), synthetic: Boolean(row.synthetic), zoneId: row.zoneId ?? null })),
  }));
});

reservationApi.patch("/admin/reservation-config/zones/:id", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to update seating settings.", 401);
  if (actor.user.role !== "owner" && actor.user.role !== "manager") return apiFailure(context, "FORBIDDEN", "Only an owner or manager can update synthetic seating settings.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const id = context.req.param("id");
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the seating settings as JSON.", 415);
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The seating settings are too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The seating settings are not valid JSON.", 400);
  const parsed = ReservationZoneEditInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the seating settings.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "settings", [issue.message]])));
  const input = parsed.data;
  const now = new Date().toISOString();
  try {
    const result = await environment.db.batch([
      environment.db.prepare(`UPDATE zones SET name_th = ?, name_en = ?, capacity = ?, active = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND is_synthetic = 1`).bind(input.nameTh, input.nameEn, input.capacity, Number(input.active), now, id, input.expectedRevision),
      environment.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'reservation.zone.updated', 'zone', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM zones WHERE id = ? AND revision = ? AND updated_at = ?)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now, JSON.stringify({ capacity: input.capacity, active: input.active }), id, input.expectedRevision + 1, now),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The seating zone changed or its capacity is in use.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The seating zone changed or its capacity is in use.", 409);
  }
  const row = await environment.db.prepare("SELECT id, name_th AS nameTh, name_en AS nameEn, capacity, active, revision, is_synthetic AS synthetic FROM zones WHERE id = ? AND is_synthetic = 1").bind(id).first<Record<string, unknown>>();
  if (!row) return apiFailure(context, "NOT_FOUND", "The seating zone was not found.", 404);
  context.header("Cache-Control", "no-store");
  return context.json(ReservationZoneSchema.parse({ ...row, active: Boolean(row.active), synthetic: Boolean(row.synthetic) }));
});

reservationApi.post("/admin/reservation-config/windows", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to add a service window.", 401);
  if (actor.user.role !== "owner" && actor.user.role !== "manager") return apiFailure(context, "FORBIDDEN", "Only an owner or manager can add synthetic service windows.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The service window is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The service window is not valid JSON.", 400);
  const parsed = ReservationServiceWindowCreateInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the service window times and duration.", 422);
  const input = parsed.data;
  if (input.zoneId && !await environment.db.prepare("SELECT id FROM zones WHERE id = ? AND is_synthetic = 1 AND active = 1").bind(input.zoneId).first()) {
    return apiFailure(context, "INVALID_REQUEST", "Choose an active synthetic zone.", 422);
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await environment.db.batch([
      environment.db.prepare(`INSERT INTO reservation_service_windows
        (id, zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active, is_synthetic, revision, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`)
        .bind(id, input.zoneId, input.weekday, input.startsAtLocal, input.endsAtLocal, input.durationMinutes, Number(input.active), now),
      environment.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'reservation.window.created', 'reservation_service_window', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM reservation_service_windows WHERE id = ? AND revision = 1)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ weekday: input.weekday, startsAtLocal: input.startsAtLocal, endsAtLocal: input.endsAtLocal }), id),
    ]);
  } catch { return apiFailure(context, "CONFLICT", "A matching service window already exists.", 409); }
  const row = await environment.db.prepare(`SELECT id, zone_id AS zoneId, weekday, starts_at_local AS startsAtLocal,
    ends_at_local AS endsAtLocal, duration_minutes AS durationMinutes, active, revision, is_synthetic AS synthetic
    FROM reservation_service_windows WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!row) return apiFailure(context, "SERVICE_UNAVAILABLE", "The service window could not be loaded after saving.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(ReservationServiceWindowSchema.parse({ ...row, active: Boolean(row.active), synthetic: Boolean(row.synthetic), zoneId: row.zoneId ?? null }), 201);
});

reservationApi.patch("/admin/reservation-config/windows/:id", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to update service windows.", 401);
  if (actor.user.role !== "owner" && actor.user.role !== "manager") return apiFailure(context, "FORBIDDEN", "Only an owner or manager can update synthetic service windows.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The service window is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The service window is not valid JSON.", 400);
  const parsed = ReservationServiceWindowEditInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the service window times and duration.", 422);
  const input = parsed.data;
  if (input.zoneId && !await environment.db.prepare("SELECT id FROM zones WHERE id = ? AND is_synthetic = 1 AND active = 1").bind(input.zoneId).first()) {
    return apiFailure(context, "INVALID_REQUEST", "Choose an active synthetic zone.", 422);
  }
  const id = context.req.param("id");
  const now = new Date().toISOString();
  try {
    const result = await environment.db.batch([
      environment.db.prepare(`UPDATE reservation_service_windows SET zone_id = ?, weekday = ?, starts_at_local = ?, ends_at_local = ?,
        duration_minutes = ?, active = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND is_synthetic = 1`)
        .bind(input.zoneId, input.weekday, input.startsAtLocal, input.endsAtLocal, input.durationMinutes, Number(input.active), now, id, input.expectedRevision),
      environment.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'reservation.window.updated', 'reservation_service_window', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM reservation_service_windows WHERE id = ? AND revision = ? AND updated_at = ?)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ weekday: input.weekday, active: input.active, revision: input.expectedRevision + 1 }), id, input.expectedRevision + 1, now),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The service window changed or overlaps confirmed seating.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The service window changed, conflicts with confirmed seating, or duplicates another window.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: input.expectedRevision + 1 });
});

reservationApi.post("/admin/reservation-config/blackouts", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to add a service closure.", 401);
  if (actor.user.role !== "owner" && actor.user.role !== "manager") return apiFailure(context, "FORBIDDEN", "Only an owner or manager can add synthetic service closures.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The service closure is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The service closure is not valid JSON.", 400);
  const parsed = ReservationBlackoutCreateInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the closure date, zone, and reason.", 422);
  if (parsed.data.zoneId && !await environment.db.prepare("SELECT id FROM zones WHERE id = ? AND is_synthetic = 1").bind(parsed.data.zoneId).first()) return apiFailure(context, "INVALID_REQUEST", "Choose a synthetic zone.", 422);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await environment.db.batch([
      environment.db.prepare(`INSERT INTO reservation_blackouts (id, business_date, zone_id, reason_code, active, is_synthetic, revision, updated_at)
        VALUES (?, ?, ?, ?, 1, 1, 1, ?)`)
        .bind(id, parsed.data.businessDate, parsed.data.zoneId, parsed.data.reasonCode, now),
      environment.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'reservation.blackout.created', 'reservation_blackout', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM reservation_blackouts WHERE id = ? AND revision = 1)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now, JSON.stringify({ businessDate: parsed.data.businessDate, zoneId: parsed.data.zoneId }), id),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "A closure already exists for this date and zone.", 409);
  } catch { return apiFailure(context, "CONFLICT", "A closure already exists or confirmed seating conflicts with it.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: 1, active: true }, 201);
});

reservationApi.patch("/admin/reservation-config/blackouts/:id", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to change a service closure.", 401);
  if (actor.user.role !== "owner" && actor.user.role !== "manager") return apiFailure(context, "FORBIDDEN", "Only an owner or manager can change synthetic service closures.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The service closure is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The service closure is not valid JSON.", 400);
  const parsed = ReservationBlackoutEditInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the service closure revision.", 422);
  const id = context.req.param("id");
  const now = new Date().toISOString();
  try {
    const result = await environment.db.batch([
      environment.db.prepare(`UPDATE reservation_blackouts SET active = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND is_synthetic = 1`).bind(Number(parsed.data.active), now, id, parsed.data.expectedRevision),
      environment.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'reservation.blackout.updated', 'reservation_blackout', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM reservation_blackouts WHERE id = ? AND revision = ? AND updated_at = ?)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ active: parsed.data.active, revision: parsed.data.expectedRevision + 1 }), id, parsed.data.expectedRevision + 1, now),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The service closure changed or confirmed seating conflicts with it.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The service closure changed or confirmed seating conflicts with it.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: parsed.data.expectedRevision + 1, active: parsed.data.active });
});

reservationApi.post("/admin/reservation-policy", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to draft reservation settings.", 401);
  if (actor.user.role !== "owner" && actor.user.role !== "manager") return apiFailure(context, "FORBIDDEN", "Only an owner or manager can draft reservation settings.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the policy as JSON.", 415);
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The reservation policy is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The reservation policy is not valid JSON.", 400);
  const parsed = ReservationPolicyEditInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the reservation policy.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "policy", [issue.message]])));
  const { expectedRevision, ...policy } = parsed.data;
  const latest = await environment.db.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'reservation_policy'").first<{ revision: number | null }>();
  if (!latest?.revision || latest.revision !== expectedRevision) return apiFailure(context, "CONFLICT", "Reservation settings changed. Reload them before saving.", 409);
  const revision = latest.revision + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const valueJson = JSON.stringify(policy);
  try {
    const result = await environment.db.batch([
      environment.db.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
        VALUES (?, 'reservation_policy', ?, ?, 'draft', ?, ?)`)
        .bind(id, revision, valueJson, actor.user.id, now),
      environment.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'reservation.policy.drafted', 'setting', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM settings_revisions WHERE id = ? AND state = 'draft')`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now, JSON.stringify({ revision }), id),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Reservation settings changed. Reload them before saving.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "Reservation settings changed. Reload them before saving.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision, state: "draft" }, 201);
});

reservationApi.post("/admin/reservation-policy/:revision/:action", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to review reservation settings.", 401);
  if (actor.user.role !== "owner" && actor.user.role !== "manager") return apiFailure(context, "FORBIDDEN", "Only an owner or manager can review reservation settings.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const revision = Number(context.req.param("revision"));
  const action = context.req.param("action");
  if (!Number.isSafeInteger(revision) || revision < 1 || !["approve", "publish"].includes(action)) return apiFailure(context, "INVALID_REQUEST", "The policy action is invalid.", 400);
  if (action === "publish" && actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can publish reservation settings.", 403);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the policy action as JSON.", 415);
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The policy action is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The policy action is not valid JSON.", 400);
  const parsed = ReservationSettingsWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the policy revision.", 422);
  const input = parsed.data;
  const priorState = action === "approve" ? "draft" : "approved";
  const nextState = action === "approve" ? "approved" : "published";
  const now = new Date().toISOString();
  const statements = [environment.db.prepare(`UPDATE settings_revisions SET state = ?, published_at = ?
      WHERE setting_key = 'reservation_policy' AND revision = ? AND state = ? AND revision = ?`)
      .bind(nextState, action === "publish" ? now : null, revision, priorState, input.expectedRevision)];
  if (action === "publish") statements.push(environment.db.prepare(`UPDATE settings_revisions SET state = 'archived'
      WHERE setting_key = 'reservation_policy' AND state = 'published' AND revision <> ? AND EXISTS
        (SELECT 1 FROM settings_revisions WHERE setting_key = 'reservation_policy' AND revision = ? AND state = 'published')`)
    .bind(revision, revision));
  statements.push(environment.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, ?, 'setting', ?, ?, ?, ? WHERE EXISTS
        (SELECT 1 FROM settings_revisions WHERE setting_key = 'reservation_policy' AND revision = ? AND state = ?)`)
    .bind(crypto.randomUUID(), actor.user.id, `reservation.policy.${nextState}`, String(revision), context.get("requestId"), now,
      JSON.stringify({ revision }), revision, nextState));
  try {
    const result = await environment.db.batch(statements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The policy revision changed or cannot make that transition.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The policy revision changed or cannot make that transition.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ revision, state: nextState });
});

reservationApi.patch("/staff/reservations/:id/status", async (context) => {
  const environment = reservationEnvironment(context);
  if (environment instanceof Response) return environment;
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to manage reservations.", 401);
  if (!hasCapability(actor, "reservations:write")) return apiFailure(context, "FORBIDDEN", "This account cannot update reservations.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const id = context.req.param("id");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the status change as JSON.", 415);
  }
  const body = await readLimitedJson(context.req.raw);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The status change is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The status change is not valid JSON.", 400);
  const parsed = ReservationTransitionInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the requested status change.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "request", [issue.message]])));
  const input = parsed.data;
  if (input.action === "expire" && actor.user.role !== "owner" && actor.user.role !== "manager") {
    return apiFailure(context, "FORBIDDEN", "Only an owner or manager can expire a request.", 403);
  }
  const nextState = ({ confirm: "confirmed", decline: "declined", cancel: "cancelled", expire: "expired", arrived: "arrived", no_show: "no_show" } as const)[input.action];
  const current = await environment.db.prepare(`SELECT request.status, request.revision, request.is_synthetic AS isSynthetic,
      request.contact_type AS contactType, request.business_date AS businessDate,
      request.requested_time_local AS requestedTimeLocal, request.starts_at_utc AS startsAtUtc,
      request.party_size AS partySize, request.created_at AS createdAt, allocation.zone_id AS zoneId
    FROM reservation_requests request LEFT JOIN reservation_allocations allocation
      ON allocation.reservation_id = request.id AND allocation.released_at IS NULL
    WHERE request.id = ? AND request.is_synthetic = 1 LIMIT 1`)
    .bind(id).first<{ status: ReservationStatus["status"]; revision: number; isSynthetic: number; contactType: string;
      businessDate: string; requestedTimeLocal: string; startsAtUtc: string; partySize: number; createdAt: string; zoneId: string | null }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
  if (current.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "The reservation changed. Reload it before continuing.", 409);
  const assigned = await environment.db.prepare(`SELECT assignment.id, assignment.table_id AS tableId,
      assignment.table_revision AS tableRevision, table_row.revision AS currentRevision
    FROM reservation_table_allocations assignment JOIN dining_tables table_row ON table_row.id = assignment.table_id
    WHERE assignment.reservation_id = ? AND assignment.released_at IS NULL ORDER BY assignment.table_id`).bind(id)
    .all<{ id: string; tableId: string; tableRevision: number; currentRevision: number }>();
  const assignedIds = assigned.results.map(({ tableId }) => tableId);
  const transitions: Record<string, readonly string[]> = {
    pending: ["confirmed", "declined", "cancelled", "expired"],
    confirmed: ["arrived", "cancelled", "no_show"],
  };
  if (!transitions[current.status]?.includes(nextState)) return apiFailure(context, "INVALID_TRANSITION", "That reservation status change is not allowed.", 422);
  const now = new Date().toISOString();
  let arrivalTables: SelectedReservationTable[] = [];
  let diningSessionId: string | undefined;
  if (input.action === "arrived") {
    const tableIds = input.tableIds;
    if (!current.zoneId || !tableIds) return apiFailure(context, "CONFLICT", "The confirmed reservation has no active seating assignment.", 409);
    if (assignedIds.length && (assignedIds.length !== tableIds.length || assignedIds.some((tableId) => !tableIds.includes(tableId)))) {
      return apiFailure(context, "CONFLICT", "This reservation has assigned tables. Use those tables or change the assignment first.", 409);
    }
    const selection = await selectReservationTables(environment.db, current.zoneId, current.partySize, tableIds, assignedIds);
    if (selection.error) return selectionFailure(context, selection.error);
    arrivalTables = selection.tables;
  }
  if (input.action === "expire" && current.startsAtUtc > now) return apiFailure(context, "CONFLICT", "A future request cannot be expired.", 409);
  let endAtUtc = current.startsAtUtc;
  if (input.action === "confirm" && input.zoneId) {
    const activeZone = await environment.db.prepare("SELECT id FROM zones WHERE id = ? AND active = 1 AND is_synthetic = 1 LIMIT 1").bind(input.zoneId).first<{ id: string }>();
    if (!activeZone) return apiFailure(context, "INVALID_REQUEST", "Choose an active synthetic seating zone.", 422, { zoneId: ["Choose an active zone."] });
    const weekday = new Date(`${current.businessDate}T12:00:00+07:00`).getUTCDay();
    const zone = await environment.db.prepare(`SELECT duration_minutes AS durationMinutes, ends_at_local AS endsAtLocal
      FROM reservation_service_windows WHERE weekday = ? AND active = 1 AND is_synthetic = 1
        AND starts_at_local <= ? AND ends_at_local > ? AND (zone_id IS NULL OR zone_id = ?)
      ORDER BY CASE WHEN zone_id = ? THEN 0 ELSE 1 END LIMIT 1`)
      .bind(weekday, current.requestedTimeLocal, current.requestedTimeLocal, input.zoneId, input.zoneId)
      .first<{ durationMinutes: number; endsAtLocal: string }>();
    if (!zone || addLocalMinutes(current.requestedTimeLocal, zone.durationMinutes) > zone.endsAtLocal) {
      return apiFailure(context, "CONFLICT", "No configured synthetic service window supports this request.", 409);
    }
    const blackout = await environment.db.prepare(`SELECT 1 AS unavailable FROM reservation_blackouts
      WHERE business_date = ? AND active = 1 AND is_synthetic = 1 AND (zone_id IS NULL OR zone_id = ?) LIMIT 1`)
      .bind(current.businessDate, input.zoneId).first();
    if (blackout) return apiFailure(context, "CONFLICT", "The selected synthetic seating zone is unavailable for that date.", 409);
    const start = Date.parse(current.startsAtUtc);
    if (!Number.isFinite(start) || start <= Date.parse(now)) return apiFailure(context, "CONFLICT", "A past reservation cannot be confirmed.", 409);
    endAtUtc = new Date(start + zone.durationMinutes * 60000).toISOString();
  }

  const nextRevision = current.revision + 1;
  const eventKey = `staff:${id}:${nextRevision}`;
  const statements = [] as D1PreparedStatement[];
  if (input.action === "arrived") {
    diningSessionId = crypto.randomUUID();
    const operationId = crypto.randomUUID();
    statements.push(
      environment.db.prepare(`INSERT INTO dining_sessions
        (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id, reservation_id)
        SELECT ?, 'active', party_size, 1, 1, ?, ?, ?, ? FROM reservation_requests
        WHERE id = ? AND status = 'confirmed' AND revision = ? AND is_synthetic = 1`)
        .bind(diningSessionId, actor.user.id, now, operationId, id, id, input.expectedRevision),
      environment.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, ?, 'reservation.dining_session_opened', 'dining_session', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), actor.user.id, diningSessionId, context.get("requestId"), now,
          JSON.stringify({ reservationId: id, partySize: current.partySize, tableCount: arrivalTables.length })),
    );
    for (const table of arrivalTables) {
      statements.push(
        environment.db.prepare(`INSERT INTO table_allocations
          (id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?)`)
          .bind(crypto.randomUUID(), diningSessionId, table.id, table.revision, actor.user.id, now, operationId),
        environment.db.prepare(`UPDATE dining_tables SET operational_status = 'occupied', revision = revision + 1, updated_at = ?
          WHERE id = ? AND is_synthetic = 1 AND operational_status = ? AND revision = ?`)
          .bind(now, table.id, table.status, table.revision),
        environment.db.prepare(`INSERT INTO audit_events
          (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
          VALUES (?, ?, 'dining_session.table_allocated', 'dining_table', ?, ?, ?, ?)`)
          .bind(crypto.randomUUID(), actor.user.id, table.id, context.get("requestId"), now,
            JSON.stringify({ sessionId: diningSessionId, reservationId: id, revision: table.revision + 1 })),
      );
    }
  }
  const reservationUpdateIndex = statements.length;
  statements.push(
    environment.db.prepare(`UPDATE reservation_requests SET status = ?, revision = revision + 1, updated_at = ?
      WHERE id = ? AND status = ? AND revision = ? AND is_synthetic = 1`)
      .bind(nextState, now, id, current.status, input.expectedRevision),
    environment.db.prepare(`INSERT INTO reservation_events
      (id, reservation_id, event_key, prior_state, next_state, actor_id, reason_code, request_id, occurred_at, revision)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS
        (SELECT 1 FROM reservation_requests WHERE id = ? AND status = ? AND revision = ?)`)
      .bind(crypto.randomUUID(), id, eventKey, current.status, nextState, actor.user.id, input.reasonCode,
        context.get("requestId"), now, nextRevision, id, nextState, nextRevision),
  );
  if (input.action === "confirm" && input.zoneId) {
    statements.push(environment.db.prepare(`INSERT INTO reservation_allocations
      (id, reservation_id, zone_id, guest_count, starts_at_utc, ends_at_utc, allocated_by, allocated_at)
      SELECT ?, id, ?, party_size, starts_at_utc, ?, ?, ? FROM reservation_requests
      WHERE id = ? AND status = 'confirmed' AND revision = ?`)
      .bind(crypto.randomUUID(), input.zoneId, endAtUtc, actor.user.id, now, id, nextRevision));
  }
  if (["cancel", "decline", "expire", "no_show"].includes(input.action)) {
    statements.push(environment.db.prepare(`UPDATE reservation_allocations SET released_at = ?, release_reason = ?
      WHERE reservation_id = ? AND released_at IS NULL AND EXISTS
        (SELECT 1 FROM reservation_requests WHERE id = ? AND status = ? AND revision = ?)`)
      .bind(now, input.reasonCode, id, id, nextState, nextRevision));
  }
  if (input.action === "arrived") {
    statements.push(environment.db.prepare(`UPDATE reservation_table_allocations SET released_by = ?, released_at = ?, release_reason = 'guest_arrived', release_actor_type = 'staff'
      WHERE reservation_id = ? AND released_at IS NULL AND EXISTS
        (SELECT 1 FROM reservation_requests WHERE id = ? AND status = 'arrived' AND revision = ?)`)
      .bind(actor.user.id, now, id, id, nextRevision));
    statements.push(environment.db.prepare(`UPDATE reservation_allocations SET released_at = ?, release_reason = 'guest_arrived'
      WHERE reservation_id = ? AND released_at IS NULL AND EXISTS
        (SELECT 1 FROM reservation_requests WHERE id = ? AND status = 'arrived' AND revision = ?)`)
      .bind(now, id, id, nextRevision));
    statements.push(environment.db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'reservation.capacity_released', 'reservation', ?, ?, ?, ? WHERE EXISTS (
        SELECT 1 FROM reservation_allocations WHERE reservation_id = ? AND released_at = ? AND release_reason = 'guest_arrived')`)
      .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
        JSON.stringify({ reasonCode: "guest_arrived", revision: nextRevision }), id, now));
  }
  if (["cancel", "no_show"].includes(input.action)) {
    const releaseReason = input.action === "cancel" ? "cancelled" : "no_show";
    for (const assignment of assigned.results) statements.push(
      environment.db.prepare(`UPDATE reservation_table_allocations SET released_by = ?, released_at = ?, release_reason = ?, release_actor_type = 'staff'
        WHERE id = ? AND released_at IS NULL AND EXISTS (SELECT 1 FROM reservation_requests
          WHERE id = ? AND status = ? AND revision = ?)`)
        .bind(actor.user.id, now, releaseReason, assignment.id, id, nextState, nextRevision),
      environment.db.prepare(`UPDATE dining_tables SET operational_status = 'available', revision = revision + 1, updated_at = ?
        WHERE id = ? AND operational_status = 'reserved' AND revision = ? AND EXISTS (
          SELECT 1 FROM reservation_table_allocations WHERE id = ? AND released_at = ? AND release_reason = ?)`)
        .bind(now, assignment.tableId, assignment.currentRevision, assignment.id, now, releaseReason),
    );
  }
  statements.push(environment.db.prepare(`UPDATE notification_outbox SET state = 'cancelled',
      last_error_code = 'superseded_reservation_update', lease_until = NULL, updated_at = ?
    WHERE reservation_id = ? AND channel = 'email' AND provider_state = 'not_submitted'
      AND state IN ('pending', 'retry') AND EXISTS (
        SELECT 1 FROM reservation_events event WHERE event.reservation_id = notification_outbox.reservation_id
          AND event.revision < ?)
      AND EXISTS (SELECT 1 FROM reservation_requests WHERE id = ? AND is_synthetic = 1)`)
    .bind(now, id, nextRevision, id));
  statements.push(environment.db.prepare(`INSERT INTO notification_outbox
    (id, reservation_id, event_type, channel, state, idempotency_key, attempts, created_at, updated_at)
    SELECT ?, id, ?, ?, 'pending', ?, 0, ?, ? FROM reservation_requests
    WHERE id = ? AND status = ? AND revision = ?`)
    .bind(crypto.randomUUID(), `reservation.${nextState}`,
      reservationNotificationChannel(current.isSynthetic === 1, current.contactType, nextState),
      `reservation-change:${id}:${nextRevision}`, now, now, id, nextState, nextRevision));
  statements.push(environment.db.prepare(`INSERT INTO audit_events
    (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'reservation', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM reservation_requests WHERE id = ? AND status = ? AND revision = ?)`)
    .bind(crypto.randomUUID(), actor.user.id, `reservation.${nextState}`, id, context.get("requestId"), now,
      JSON.stringify({ reasonCode: input.reasonCode, revision: nextRevision }), id, nextState, nextRevision));
  try {
    const result = await environment.db.batch(statements);
    if (result[reservationUpdateIndex]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The reservation changed. Reload it before continuing.", 409);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const latest = await environment.db.prepare("SELECT revision FROM reservation_requests WHERE id = ? AND is_synthetic = 1").bind(id).first<{ revision: number }>();
    if (!latest) return apiFailure(context, "NOT_FOUND", "The reservation was not found.", 404);
    if (latest.revision !== input.expectedRevision || /capacity|zone_unavailable|service_window|blackout|table_allocation|reservation_table|reservation_arrival/i.test(message)) {
      return apiFailure(context, "CONFLICT", "The reservation or seating capacity changed. Reload the queue and try again.", 409);
    }
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The reservation status could not be saved.", 503);
  }
  const saved = await environment.db.prepare(`SELECT request.id, request.status, request.revision, request.updated_at AS updatedAt,
      allocation.zone_id AS zoneId FROM reservation_requests request
      LEFT JOIN reservation_allocations allocation ON allocation.id = (
        SELECT latest.id FROM reservation_allocations latest WHERE latest.reservation_id = request.id
        ORDER BY latest.allocated_at DESC, latest.id DESC LIMIT 1)
      WHERE request.id = ? LIMIT 1`).bind(id).first<Record<string, unknown>>();
  context.header("Cache-Control", "no-store");
  return context.json(ReservationMutationSchema.parse({ ...saved, zoneId: saved?.zoneId ?? null,
    ...(diningSessionId ? { diningSessionId, tableCount: arrivalTables.length } : {}) }), 200);
});

function reservationEnvironment(context: RequestContext) {
  const hostname = new URL(context.req.url).hostname.toLowerCase();
  if (context.env.APP_ENV !== "development" || context.env.RESERVATIONS_ENABLED !== "true" ||
      !["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname)) {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  if (!context.env.DB || !context.env.RESERVATION_TOKEN_SECRET || context.env.RESERVATION_TOKEN_SECRET.length < 32) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Local reservation services are unavailable.", 503);
  }
  return { db: context.env.DB, secret: context.env.RESERVATION_TOKEN_SECRET };
}

function publicReservationEnvironment(context: RequestContext, scope: "synthetic" | "actual") {
  if (scope === "synthetic") return reservationEnvironment(context);
  const environment = context.env as Env & {
    PROTECTED_ACTUAL_RESERVATIONS_ENABLED?: string;
  };
  const appEnvironment = String(environment.APP_ENV ?? "");
  const isolatedTest = appEnvironment === "test" && isolatedTestOperationAuthorized(environment);
  if ((appEnvironment !== "staging" && appEnvironment !== "production" && !isolatedTest)
    || environment.DEV_AUTH_ENABLED !== "false" || String(environment.PROTECTED_AUTH_ENABLED) !== "true"
    || String(environment.PROTECTED_ACTUAL_RESERVATIONS_ENABLED) !== "true"
    || (appEnvironment === "production" && !productionOperationAuthorized(environment))) {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  const secret = environment.RESERVATION_TOKEN_SECRET;
  if (!environment.DB || !secret || secret.length < 32
    || secret === "nonna-local-synthetic-reservation-token-key-v1") {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Protected reservation services are unavailable.", 503);
  }
  return { db: environment.DB, secret };
}

function protectedReservationActor(context: RequestContext, capability: string, mutation = false) {
  const env = context.env as Env & {
    PROTECTED_ACTUAL_RESERVATIONS_ENABLED?: string;
    PROTECTED_ACTUAL_ARRIVALS_ENABLED?: string;
  };
  const arrivalMutation = /\/(?:arrival-options|arrive)$/.test(context.req.path);
  const enabled = String(env.PROTECTED_ACTUAL_RESERVATIONS_ENABLED) === "true"
    && (!arrivalMutation || String(env.PROTECTED_ACTUAL_ARRIVALS_ENABLED) === "true");
  return getProtectedActor(context, enabled, capability, mutation);
}

function protectedArrivalAudit(
  db: D1Database,
  actorId: string,
  requestId: string,
  action: string,
  entityType: string,
  entityId: string,
  occurredAt: string,
  details: Record<string, unknown>,
) {
  return db.prepare(`INSERT INTO audit_events
    (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), actorId, action, entityType, entityId, requestId, occurredAt,
      JSON.stringify({ ...details, executionScope: "protected_actual" }));
}

function protectedReservationTransitionAudit(
  db: D1Database,
  actorId: string,
  requestId: string,
  nextState: string,
  reservationId: string,
  revision: number,
  occurredAt: string,
  details: Record<string, unknown>,
) {
  return db.prepare(`INSERT INTO audit_events
    (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'reservation', ?, ?, ?, ? WHERE EXISTS (
      SELECT 1 FROM reservation_requests WHERE id = ? AND is_synthetic = 0 AND status = ? AND revision = ?)`)
    .bind(crypto.randomUUID(), actorId, `reservation.${nextState}`, reservationId, requestId, occurredAt,
      JSON.stringify({ ...details, executionScope: "protected_actual" }), reservationId, nextState, revision);
}

export function reservationNotificationChannel(isSynthetic: boolean, contactType: string, nextState: string): "email" | "synthetic" {
  return isSynthetic && contactType === "email"
    && ["confirmed", "declined", "cancelled"].includes(nextState) ? "email" : "synthetic";
}

async function localPolicy(db: D1Database) {
  const row = await db.prepare(`SELECT revision.value_json AS valueJson FROM settings_revisions revision
    JOIN users author ON author.id = revision.author_id AND author.is_synthetic = 1
    WHERE revision.setting_key = 'reservation_policy' AND revision.state = 'published'
    ORDER BY revision.revision DESC LIMIT 1`).first<{ valueJson: string }>();
  if (!row) return null;
  try {
    const parsed = localPolicySchema.safeParse(JSON.parse(row.valueJson));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function actualAuthorPolicy(db: D1Database) {
  const row = await db.prepare(`SELECT revision.value_json AS valueJson FROM settings_revisions revision
    JOIN users author ON author.id = revision.author_id AND author.is_synthetic = 0
      AND author.status = 'active' AND author.role IN ('owner', 'manager')
    WHERE revision.setting_key = 'reservation_policy' AND revision.state = 'published'
    ORDER BY revision.revision DESC LIMIT 1`).first<{ valueJson: string }>();
  if (!row) return null;
  try {
    const parsed = localPolicySchema.safeParse(JSON.parse(row.valueJson));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// Match the actual public page projection, not the internal protected page slug.
// A synthetic page, unpublished revision, or missing translation cannot authorize intake.
async function actualReservationPrivacyPublished(db: D1Database, locale: "th-TH" | "en") {
  const row = await db.prepare(`SELECT revision.id FROM protected_page_routes route
    JOIN pages page ON page.id = route.page_id AND page.is_synthetic = 0
    JOIN page_publications publication ON publication.page_id = page.id AND publication.locale = ?
    JOIN content_page_revisions revision ON revision.id = publication.revision_id
      AND revision.page_id = page.id AND revision.is_synthetic = 0
    WHERE route.public_slug = 'privacy' AND page.kind = 'page' AND page.archived_at IS NULL
      AND revision.locale = publication.locale AND revision.state = 'published'
    LIMIT 1`).bind(locale === "th-TH" ? "th" : "en").first<{ id: string }>();
  return Boolean(row);
}

function publicReservationPolicy(db: D1Database, scope: "synthetic" | "actual") {
  return scope === "actual" ? actualAuthorPolicy(db) : localPolicy(db);
}

function scopedIdempotencyKey(key: string, scope: "synthetic" | "actual") {
  return scope === "actual" ? `protected_actual:${key}` : key;
}

function validateTiming(date: string, time: string, policy: z.infer<typeof localPolicySchema>, now: Date) {
  const start = new Date(`${date}T${time}:00+07:00`);
  const minStart = new Date(now.getTime() + policy.minLeadMinutes * 60000);
  const maxDate = new Date(now.getTime() + policy.maxAdvanceDays * 86400000);
  if (start < minStart || start > maxDate) return "Choose a date within the configured development booking range.";
  return null;
}

function addLocalMinutes(time: string, duration: number) {
  const [hours, minutes] = time.split(":").map(Number);
  const total = hours * 60 + minutes + duration;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

type SelectedReservationTable = { id: string; zoneId: string; capacity: number; status: string; revision: number; zoneActive: number };
type ReservationTableSelectionError = "not_found" | "unavailable" | "zone" | "capacity" | "incompatible";

async function selectReservationTables(
  db: D1Database,
  zoneId: string,
  partySize: number,
  tableIds: string[],
  assignedTableIds: string[],
  synthetic = true,
): Promise<{ tables: SelectedReservationTable[]; error?: never } | { tables?: never; error: ReservationTableSelectionError }> {
  const placeholders = tableIds.map(() => "?").join(",");
  const provenance = Number(synthetic);
  const selected = await db.prepare(`SELECT table_row.id, table_row.zone_id AS zoneId, table_row.capacity,
      table_row.operational_status AS status, table_row.revision, zones.active AS zoneActive
    FROM dining_tables table_row JOIN zones ON zones.id = table_row.zone_id
    WHERE table_row.id IN (${placeholders}) AND table_row.is_synthetic = ? AND zones.is_synthetic = ?`)
    .bind(...tableIds, provenance, provenance).all<SelectedReservationTable>();
  if (selected.results.length !== tableIds.length) return { error: "not_found" };
  if (selected.results.some((table) => table.zoneId !== zoneId)) return { error: "zone" };
  if (selected.results.some((table) => !table.zoneActive ||
      (table.status !== "available" && !(table.status === "reserved" && assignedTableIds.includes(table.id))))) {
    return { error: "unavailable" };
  }
  if (selected.results.reduce((sum, table) => sum + table.capacity, 0) < partySize) return { error: "capacity" };
  if (selected.results.length > 1) {
    const ids = selected.results.map((table) => table.id);
    const pairPlaceholders = ids.map(() => "?").join(",");
    const pairs = await db.prepare(`SELECT first_table_id AS firstTableId, second_table_id AS secondTableId
      FROM table_compatibility WHERE active = 1 AND is_synthetic = ?
        AND first_table_id IN (${pairPlaceholders}) AND second_table_id IN (${pairPlaceholders})`)
      .bind(provenance, ...ids, ...ids).all<{ firstTableId: string; secondTableId: string }>();
    const compatible = new Set(pairs.results.map(({ firstTableId, secondTableId }) => `${firstTableId}\0${secondTableId}`));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const [first, second] = [ids[i]!, ids[j]!].sort();
      if (!compatible.has(`${first}\0${second}`)) return { error: "incompatible" };
    }
  }
  return { tables: selected.results };
}

function selectionFailure(context: RequestContext, error: ReservationTableSelectionError) {
  if (error === "not_found") return apiFailure(context, "NOT_FOUND", "One or more tables were not found in this operating scope.", 404);
  if (error === "unavailable") return apiFailure(context, "CONFLICT", "One or more tables are no longer available.", 409);
  const message = error === "zone" ? "Choose tables in the confirmed reservation zone."
    : error === "capacity" ? "The selected tables do not have enough seats."
    : "Every selected table pair must be marked compatible.";
  return apiFailure(context, "INVALID_REQUEST", message, 422);
}

function bangkokToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

function bangkokDateAfter(date: string, days: number) {
  const value = new Date(`${date}T12:00:00+07:00`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00+07:00`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function consumeRateLimit(
  db: D1Database,
  scope: "create" | "status",
  source: string,
  now: string,
  limit: number,
  windowMinutes: number,
  reservationScope: "synthetic" | "actual" = "synthetic",
) {
  const identifierHash = await sha256(reservationScope === "actual" ? `${scope}:protected_actual:${source}` : `${scope}:${source}`);
  const cutoff = new Date(Date.parse(now) - windowMinutes * 60000).toISOString();
  const result = await db.prepare(`
    INSERT INTO reservation_rate_limits (scope, identifier_hash, window_started_at, attempts)
    VALUES (?, ?, ?, 1)
    ON CONFLICT(scope, identifier_hash) DO UPDATE SET
      attempts = CASE WHEN reservation_rate_limits.window_started_at <= ? THEN 1 ELSE reservation_rate_limits.attempts + 1 END,
      window_started_at = CASE WHEN reservation_rate_limits.window_started_at <= ? THEN excluded.window_started_at ELSE reservation_rate_limits.window_started_at END
    RETURNING attempts
  `).bind(scope, identifierHash, now, cutoff, cutoff).first<{ attempts: number }>();
  return Boolean(result && result.attempts <= limit);
}

async function tokenFor(secret: string, idempotencyKey: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`nonna:reservation-status:v1:${idempotencyKey}`)));
  return Array.from(signature, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readLimitedJson(request: Request): Promise<{ kind: "too-large" } | { kind: "invalid" } | { kind: "json"; value: unknown }> {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > maximumBodyBytes) return { kind: "too-large" };
  if (!request.body) return { kind: "invalid" };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maximumBodyBytes) {
        await reader.cancel();
        return { kind: "too-large" };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    return { kind: "json", value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
  } catch {
    return { kind: "invalid" };
  }
}

function reservationNotFound(context: RequestContext) {
  context.header("Cache-Control", "no-store");
  context.header("Referrer-Policy", "no-referrer");
  context.header("X-Robots-Tag", "noindex, nofollow");
  return apiFailure(context, "NOT_FOUND", "The reservation status could not be found.", 404);
}
