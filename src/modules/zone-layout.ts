import { Hono } from "hono";
import { z } from "zod";
import {
  AdminZoneLayoutSchema,
  ProtectedAdminZoneLayoutSchema,
  DiningTableCreateInputSchema,
  DiningTableEditInputSchema,
  DiningSessionCreateResultSchema,
  DiningSessionMoveInputSchema,
  DiningSessionMoveResultSchema,
  DiningSessionCloseInputSchema,
  DiningSessionCloseResultSchema,
  StaffDiningSessionsSchema,
  StaffTableOperationsSchema,
  ProtectedActualStaffTableOperationsSchema,
  TableCompatibilityCreateInputSchema,
  TableCompatibilityEditInputSchema,
  TableStatusOperationInputSchema,
  WalkInDiningSessionInputSchema,
  ProtectedStaffDiningSessionsSchema,
  ZoneCreateInputSchema,
  ZoneEditInputSchema,
  WaitlistCreateInputSchema,
  WaitlistEntrySchema,
  WaitlistListSchema,
  WaitlistMutationResultSchema,
  WaitlistSeatInputSchema,
  WaitlistSeatResultSchema,
  WaitlistTransitionInputSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, getProtectedActor, hasCapability, isLocalDevelopment, validCsrf, type Actor, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const zoneLayoutApi = new Hono<RequestEnvironment>();

zoneLayoutApi.get("/staff/dining-sessions", async (context) => {
  const access = await authorize(context, "dining:read");
  if (access instanceof Response) return access;
  const sessions = await access.db.prepare(`SELECT id, party_size AS partySize, opened_at AS openedAt, revision
    FROM dining_sessions WHERE status = 'active' AND is_synthetic = 1 ORDER BY opened_at DESC LIMIT 500`).all<SessionRow>();
  if (!sessions.results.length) {
    context.header("Cache-Control", "no-store");
    return context.json({ sessions: [] });
  }
  const ids = sessions.results.map((session) => session.id);
  const allocations = await access.db.prepare(`SELECT allocation.session_id AS sessionId, table_row.display_id AS displayId, zones.name_th AS zoneName
    FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
      JOIN zones ON zones.id = table_row.zone_id
    WHERE allocation.session_id IN (${ids.map(() => "?").join(",")}) AND allocation.released_at IS NULL
    ORDER BY zones.prefix, table_row.table_number`).bind(...ids).all<SessionTableRow>();
  const bySession = new Map<string, SessionTableRow[]>();
  for (const table of allocations.results) bySession.set(table.sessionId, [...(bySession.get(table.sessionId) ?? []), table]);
  const parsed = StaffDiningSessionsSchema.safeParse({
    sessions: sessions.results.map((session) => ({ ...session, tables: (bySession.get(session.id) ?? []).map(({ displayId, zoneName }) => ({ displayId, zoneName })) })),
  });
  if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "Dining session data is unavailable.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(parsed.data);
});

zoneLayoutApi.get("/protected/staff/dining-sessions", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  const env = context.env as Env & {
    PROTECTED_STAFF_ORDERING_ENABLED?: string;
    PROTECTED_SERVICE_DAYS_ENABLED?: string;
  };
  const featureEnabled = String(env.PROTECTED_STAFF_ORDERING_ENABLED) === "true"
    && String(env.PROTECTED_SERVICE_DAYS_ENABLED) === "true";
  const actor = await getProtectedActor(context, featureEnabled, "dining:write");
  if (actor instanceof Response) return actor;
  const db = context.env.DB;
  if (!db) return apiFailure(context, "SERVICE_UNAVAILABLE", "Actual dining sessions are unavailable.", 503);
  if (actor.user.role !== "owner" && actor.user.role !== "manager" && actor.user.role !== "staff") {
    return apiFailure(context, "FORBIDDEN", "This account cannot enter orders for a table.", 403);
  }
  if (actor.user.role === "staff") {
    const receptionist = await db.prepare(`SELECT 1 AS allowed FROM users user
      JOIN employee_records employee ON employee.user_id = user.id AND employee.is_synthetic = 0
      WHERE user.id = ? AND user.role = 'staff' AND user.status = 'active' AND user.is_synthetic = 0
        AND employee.classification = 'R' AND employee.employment_status = 'active' LIMIT 1`)
      .bind(actor.user.id).first<{ allowed: number }>();
    if (!receptionist) return apiFailure(context, "FORBIDDEN", "Only an active receptionist can enter table orders.", 403);
  }

  try {
    const rows = await db.prepare(`WITH eligible_sessions AS (
        SELECT session.id, session.party_size AS partySize, session.opened_at AS openedAt,
          session.revision, session.last_operation_id AS lastOperationId
        FROM dining_sessions session
        WHERE session.status = 'active' AND session.is_synthetic = 0
          AND EXISTS (SELECT 1 FROM actual_service_days day WHERE day.status = 'open')
          AND EXISTS (SELECT 1 FROM table_allocations allocation
            JOIN dining_tables table_row ON table_row.id = allocation.table_id AND table_row.is_synthetic = 0
            JOIN zones zone ON zone.id = table_row.zone_id AND zone.is_synthetic = 0
            WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
              AND allocation.operation_id = session.last_operation_id AND allocation.is_synthetic = 0
              AND table_row.operational_status = 'occupied')
          AND NOT EXISTS (SELECT 1 FROM table_allocations allocation
            JOIN dining_tables table_row ON table_row.id = allocation.table_id
            JOIN zones zone ON zone.id = table_row.zone_id
            WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
              AND allocation.operation_id = session.last_operation_id
              AND (allocation.is_synthetic <> 0 OR table_row.is_synthetic <> 0 OR zone.is_synthetic <> 0
                OR table_row.operational_status <> 'occupied'))
        ORDER BY session.opened_at DESC LIMIT 500
      )
      SELECT eligible.id, eligible.partySize, eligible.openedAt, eligible.revision,
        eligible.id AS sessionId, table_row.display_id AS displayId, zone.name_th AS zoneName
      FROM eligible_sessions eligible
      JOIN table_allocations allocation ON allocation.session_id = eligible.id
        AND allocation.released_at IS NULL AND allocation.operation_id = eligible.lastOperationId
        AND allocation.is_synthetic = 0
      JOIN dining_tables table_row ON table_row.id = allocation.table_id AND table_row.is_synthetic = 0
        AND table_row.operational_status = 'occupied'
      JOIN zones zone ON zone.id = table_row.zone_id AND zone.is_synthetic = 0
      ORDER BY eligible.openedAt DESC, zone.prefix, table_row.table_number`).all<SessionRow & SessionTableRow>();
    const sessions = new Map<string, SessionRow & { tables: Array<{ displayId: string; zoneName: string }> }>();
    for (const row of rows.results) {
      let session = sessions.get(row.id);
      if (!session) {
        session = { id: row.id, partySize: row.partySize, openedAt: row.openedAt, revision: row.revision, tables: [] };
        sessions.set(row.id, session);
      }
      session.tables.push({ displayId: row.displayId, zoneName: row.zoneName });
    }
    return context.json(ProtectedStaffDiningSessionsSchema.parse({
      synthetic: false,
      sessions: [...sessions.values()],
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Actual dining sessions are unavailable.", 503);
  }
});

zoneLayoutApi.get("/staff/waitlist", async (context) => {
  const access = await authorize(context, "dining:read");
  if (access instanceof Response) return access;
  const rows = await access.db.prepare(`SELECT entry.id, entry.party_size AS partySize,
      entry.preferred_zone_id AS preferredZoneId, zone.name_th AS preferredZoneName,
      entry.status, entry.revision, entry.seated_session_id AS seatedSessionId,
      entry.created_at AS createdAt, entry.updated_at AS updatedAt
    FROM waitlist_entries entry LEFT JOIN zones zone ON zone.id = entry.preferred_zone_id
    WHERE entry.is_synthetic = 1
    ORDER BY entry.created_at, entry.rowid LIMIT 500`)
    .all<WaitlistRow>();
  context.header("Cache-Control", "no-store");
  return context.json(WaitlistListSchema.parse({ entries: rows.results.map((row) => ({ ...row, synthetic: true })), synthetic: true }));
});

zoneLayoutApi.post("/staff/waitlist", async (context) => {
  const access = await authorize(context, "dining:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, WaitlistCreateInputSchema);
  if (input instanceof Response) return input;
  if (input.preferredZoneId && !await access.db.prepare("SELECT 1 FROM zones WHERE id = ? AND is_synthetic = 1 AND active = 1")
    .bind(input.preferredZoneId).first()) return apiFailure(context, "INVALID_REQUEST", "Choose an active synthetic zone preference.", 422);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`INSERT INTO waitlist_entries
        (id, party_size, preferred_zone_id, status, revision, seated_session_id, created_by, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, 'waiting', 1, NULL, ?, 1, ?, ?)`)
        .bind(id, input.partySize, input.preferredZoneId, access.actor.user.id, now, now),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'waitlist.created', 'waitlist_entry', id, ?, ?, ? FROM waitlist_entries
        WHERE id = ? AND status = 'waiting' AND revision = 1 AND is_synthetic = 1`)
        .bind(crypto.randomUUID(), access.actor.user.id, context.get("requestId"), now,
          JSON.stringify({ partySize: input.partySize, preferredZoneId: input.preferredZoneId, revision: 1 }), id),
    ]);
    if (results.some((result) => result.meta.changes !== 1)) return apiFailure(context, "CONFLICT", "The waiting party could not be added.", 409);
  } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The waiting list could not be saved.", 503); }
  const entry = await getWaitlistEntry(access.db, id);
  if (!entry) return apiFailure(context, "SERVICE_UNAVAILABLE", "The waiting party could not be confirmed.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(WaitlistEntrySchema.parse({ ...entry, synthetic: true }), 201);
});

zoneLayoutApi.patch("/staff/waitlist/:id/status", async (context) => {
  const access = await authorize(context, "dining:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, WaitlistTransitionInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const current = await access.db.prepare(`SELECT id, status, revision, seated_session_id AS seatedSessionId
    FROM waitlist_entries WHERE id = ? AND is_synthetic = 1`).bind(id)
    .first<Pick<WaitlistRow, "id" | "status" | "revision" | "seatedSessionId">>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The waiting party was not found.", 404);
  if (current.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "The waiting list changed. Reload before updating it.", 409);
  if (input.status === current.status) return context.json(WaitlistMutationResultSchema.parse({
    id, status: current.status, revision: current.revision, diningSessionId: current.seatedSessionId,
  }));
  const allowed = current.status === "waiting" ? ["called", "cancelled", "no_show"]
    : current.status === "called" ? ["waiting", "cancelled", "no_show"] : [];
  if (!allowed.includes(input.status)) return apiFailure(context, "INVALID_TRANSITION", "That waiting list update is not allowed.", 422);
  const firstInQueue = input.status === "called" ? await oldestOpenWaitlistEntry(access.db) : null;
  const priorityException = Boolean(firstInQueue && firstInQueue.id !== id);
  if (priorityException && !canOverrideWaitlistPriority(access.actor)) return apiFailure(context, "FORBIDDEN", "Only an owner or manager can make a priority exception.", 403);
  if (priorityException && !input.priorityExceptionReason) return apiFailure(context, "INVALID_REQUEST", "Record a reason for this priority exception.", 422);
  if (!priorityException && input.priorityExceptionReason) return apiFailure(context, "INVALID_REQUEST", "A reason is only used for an out-of-order exception.", 422);
  const now = new Date().toISOString();
  const revision = current.revision + 1;
  try {
    const results = await access.db.batch([
      access.db.prepare(`UPDATE waitlist_entries SET status = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND is_synthetic = 1 AND revision = ? AND status = ?`)
        .bind(input.status, now, id, input.expectedRevision, current.status),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'waitlist_entry', id, ?, ?, ? FROM waitlist_entries
        WHERE id = ? AND is_synthetic = 1 AND status = ? AND revision = ?`)
        .bind(crypto.randomUUID(), access.actor.user.id, `waitlist.${input.status}`, context.get("requestId"), now,
          JSON.stringify({ priorStatus: current.status, status: input.status, revision,
            priorityException, reason: priorityException ? input.priorityExceptionReason : null }), id, input.status, revision),
    ]);
    if (results.some((result) => result.meta.changes !== 1)) return apiFailure(context, "CONFLICT", "The waiting list changed. Reload before updating it.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The waiting party status could not be saved.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json(WaitlistMutationResultSchema.parse({ id, status: input.status, revision, diningSessionId: null }));
});

zoneLayoutApi.post("/staff/waitlist/:id/seat", async (context) => {
  const access = await authorize(context, "dining:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, WaitlistSeatInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const entry = await access.db.prepare(`SELECT id, party_size AS partySize, status, revision
    FROM waitlist_entries WHERE id = ? AND is_synthetic = 1`).bind(id).first<WaitlistRow>();
  if (!entry) return apiFailure(context, "NOT_FOUND", "The waiting party was not found.", 404);
  if (entry.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "The waiting list changed. Reload before seating this party.", 409);
  if (entry.status !== "waiting" && entry.status !== "called") return apiFailure(context, "CONFLICT", "Only a waiting or called party can be seated.", 409);
  const firstInQueue = await oldestOpenWaitlistEntry(access.db);
  const priorityException = Boolean(firstInQueue && firstInQueue.id !== id);
  if (priorityException && !canOverrideWaitlistPriority(access.actor)) return apiFailure(context, "FORBIDDEN", "Only an owner or manager can make a priority exception.", 403);
  if (priorityException && !input.priorityExceptionReason) return apiFailure(context, "INVALID_REQUEST", "Record a reason for this priority exception.", 422);
  if (!priorityException && input.priorityExceptionReason) return apiFailure(context, "INVALID_REQUEST", "A reason is only used for an out-of-order exception.", 422);
  return openDiningSession(context, access, { partySize: entry.partySize, tableIds: input.tableIds },
    { ...entry, priorityExceptionReason: priorityException ? input.priorityExceptionReason : undefined });
});

zoneLayoutApi.post("/staff/dining-sessions", async (context) => {
  const access = await authorize(context, "dining:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, WalkInDiningSessionInputSchema);
  if (input instanceof Response) return input;
  return openDiningSession(context, access, input);
});

async function openDiningSession(context: RequestContext, access: ZoneAccess, input: { partySize: number; tableIds: string[] },
  waitlist?: Pick<WaitlistRow, "id" | "status" | "revision"> & { priorityExceptionReason?: string }) {
  const placeholders = input.tableIds.map(() => "?").join(",");
  const selected = await access.db.prepare(`SELECT table_row.id, table_row.zone_id AS zoneId, table_row.capacity,
      table_row.operational_status AS status, table_row.revision, zones.active AS zoneActive
    FROM dining_tables table_row JOIN zones ON zones.id = table_row.zone_id
    WHERE table_row.id IN (${placeholders}) AND table_row.is_synthetic = 1 AND zones.is_synthetic = 1`).bind(...input.tableIds).all<AvailableTableRow>();
  if (selected.results.length !== input.tableIds.length) return apiFailure(context, "NOT_FOUND", "One or more synthetic tables were not found.", 404);
  if (selected.results.some((table) => table.status !== "available" || !table.zoneActive)) return apiFailure(context, "CONFLICT", "One or more tables are no longer available.", 409);
  if (new Set(selected.results.map((table) => table.zoneId)).size !== 1) return apiFailure(context, "INVALID_REQUEST", "A dining group must be seated in one zone.", 422);
  if (selected.results.reduce((sum, table) => sum + table.capacity, 0) < input.partySize) return apiFailure(context, "INVALID_REQUEST", "The selected tables do not have enough seats.", 422);
  if (selected.results.length > 1) {
    const ids = selected.results.map((table) => table.id);
    const pairs = await access.db.prepare(`SELECT first_table_id AS firstTableId, second_table_id AS secondTableId
      FROM table_compatibility WHERE active = 1 AND is_synthetic = 1
        AND first_table_id IN (${placeholders}) AND second_table_id IN (${placeholders})`).bind(...ids, ...ids).all<{ firstTableId: string; secondTableId: string }>();
    const compatible = new Set(pairs.results.map(({ firstTableId, secondTableId }) => `${firstTableId}\0${secondTableId}`));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const [first, second] = [ids[i]!, ids[j]!].sort();
      if (!compatible.has(`${first}\0${second}`)) return apiFailure(context, "INVALID_REQUEST", "Every selected table pair must be marked compatible.", 422);
    }
  }

  const sessionId = crypto.randomUUID();
  const operationId = crypto.randomUUID();
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  if (waitlist) {
    statements.push(access.db.prepare(`UPDATE waitlist_entries SET status = 'seated', seated_session_id = ?, revision = revision + 1, updated_at = ?
      WHERE id = ? AND is_synthetic = 1 AND status IN ('waiting', 'called') AND revision = ?`)
      .bind(sessionId, now, waitlist.id, waitlist.revision));
    statements.push(access.db.prepare(`INSERT INTO dining_sessions (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
      SELECT ?, 'active', ?, 1, 1, ?, ?, ? WHERE EXISTS (SELECT 1 FROM waitlist_entries
        WHERE id = ? AND is_synthetic = 1 AND status = 'seated' AND revision = ? AND seated_session_id = ?)`)
      .bind(sessionId, input.partySize, access.actor.user.id, now, operationId, waitlist.id, waitlist.revision + 1, sessionId));
    statements.push(access.db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'waitlist.seated', 'waitlist_entry', id, ?, ?, ? FROM waitlist_entries
      WHERE id = ? AND status = 'seated' AND revision = ? AND seated_session_id = ?`)
      .bind(crypto.randomUUID(), access.actor.user.id, context.get("requestId"), now,
        JSON.stringify({ priorStatus: waitlist.status, status: "seated", revision: waitlist.revision + 1,
          diningSessionId: sessionId, priorityException: Boolean(waitlist.priorityExceptionReason), reason: waitlist.priorityExceptionReason ?? null }),
        waitlist.id, waitlist.revision + 1, sessionId));
  } else {
    statements.push(access.db.prepare(`INSERT INTO dining_sessions (id, status, party_size, revision, is_synthetic, opened_by, opened_at, last_operation_id)
      VALUES (?, 'active', ?, 1, 1, ?, ?, ?)`).bind(sessionId, input.partySize, access.actor.user.id, now, operationId));
  }
  statements.push(access.db.prepare(`INSERT INTO audit_events
    (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES (?, ?, 'dining_session.opened', 'dining_session', ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), access.actor.user.id, sessionId, context.get("requestId"), now,
      JSON.stringify({ partySize: input.partySize, tableCount: selected.results.length, ...(waitlist ? { waitlistId: waitlist.id } : {}) })));
  for (const table of selected.results) {
    statements.push(access.db.prepare(`INSERT INTO table_allocations (id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)`).bind(crypto.randomUUID(), sessionId, table.id, table.revision, access.actor.user.id, now, operationId));
    statements.push(access.db.prepare(`UPDATE dining_tables SET operational_status = 'occupied', revision = revision + 1, updated_at = ?
      WHERE id = ? AND is_synthetic = 1 AND operational_status = 'available' AND revision = ?`).bind(now, table.id, table.revision));
    statements.push(access.db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      VALUES (?, ?, 'dining_session.table_allocated', 'dining_table', ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), access.actor.user.id, table.id, context.get("requestId"), now,
        JSON.stringify({ sessionId, revision: table.revision + 1 })));
  }
  try {
    // D1 batch metadata can include trigger writes, so validate the committed rows instead of aggregate changes.
    await access.db.batch(statements);
  } catch {
    return apiFailure(context, "CONFLICT", "The table allocation changed. Reload the floor plan and try again.", 409);
  }
  const persisted = await access.db.prepare(`SELECT
      EXISTS (SELECT 1 FROM dining_sessions WHERE id = ? AND status = 'active' AND is_synthetic = 1) AS sessionExists,
      (SELECT COUNT(*) FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = ? AND allocation.operation_id = ? AND allocation.released_at IS NULL
          AND allocation.is_synthetic = 1 AND table_row.operational_status = 'occupied') AS allocatedTableCount,
      ${waitlist ? `(SELECT COUNT(*) FROM waitlist_entries WHERE id = ? AND status = 'seated' AND seated_session_id = ? AND revision = ?) AS waitlistSeated` : `1 AS waitlistSeated`}`)
    .bind(sessionId, sessionId, operationId, ...(waitlist ? [waitlist.id, sessionId, waitlist.revision + 1] : []))
    .first<{ sessionExists: number; allocatedTableCount: number; waitlistSeated: number }>();
  if (!persisted || persisted.sessionExists !== 1 || persisted.allocatedTableCount !== selected.results.length || persisted.waitlistSeated !== 1) {
    return apiFailure(context, "CONFLICT", "The table allocation or waiting list changed. Reload and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  if (waitlist) return context.json(WaitlistSeatResultSchema.parse({
    waitlistId: waitlist.id, revision: waitlist.revision + 1, status: "seated", diningSessionId: sessionId,
    partySize: input.partySize, tableCount: selected.results.length, synthetic: true,
  }), 201);
  const created = DiningSessionCreateResultSchema.parse({ id: sessionId, partySize: input.partySize, openedAt: now, revision: 1, tableCount: selected.results.length });
  return context.json(created, 201);
}

zoneLayoutApi.post("/staff/dining-sessions/:id/move", async (context) => {
  const access = await authorize(context, "dining:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, DiningSessionMoveInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const session = await access.db.prepare(`SELECT id, party_size AS partySize, revision, last_operation_id AS lastOperationId
    FROM dining_sessions WHERE id = ? AND status = 'active' AND is_synthetic = 1`).bind(id).first<SessionRow & { lastOperationId: string }>();
  if (!session) return apiFailure(context, "NOT_FOUND", "The active synthetic dining session was not found.", 404);
  if (session.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "The dining session changed. Reload and try again.", 409);
  const current = await access.db.prepare(`SELECT allocation.table_id AS tableId, allocation.operation_id AS operationId,
      table_row.display_id AS displayId, table_row.operational_status AS status, table_row.revision
    FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
    WHERE allocation.session_id = ? AND allocation.released_at IS NULL AND allocation.is_synthetic = 1
    ORDER BY table_row.display_id LIMIT 10`).bind(id).all<SessionAllocationRow>();
  if (!current.results.length || current.results.some((table) => table.status !== "occupied" || table.operationId !== session.lastOperationId)) {
    return apiFailure(context, "CONFLICT", "The active table group is unavailable for a move.", 409);
  }

  const placeholders = input.tableIds.map(() => "?").join(",");
  const selected = await access.db.prepare(`SELECT table_row.id, table_row.zone_id AS zoneId, table_row.capacity,
      table_row.operational_status AS status, table_row.revision, zones.active AS zoneActive
    FROM dining_tables table_row JOIN zones ON zones.id = table_row.zone_id
    WHERE table_row.id IN (${placeholders}) AND table_row.is_synthetic = 1 AND zones.is_synthetic = 1`).bind(...input.tableIds).all<AvailableTableRow>();
  if (selected.results.length !== input.tableIds.length) return apiFailure(context, "NOT_FOUND", "One or more synthetic tables were not found.", 404);
  if (selected.results.some((table) => table.status !== "available" || !table.zoneActive)) return apiFailure(context, "CONFLICT", "One or more destination tables are no longer available.", 409);
  if (selected.results.reduce((sum, table) => sum + table.capacity, 0) < session.partySize) return apiFailure(context, "INVALID_REQUEST", "The destination tables do not have enough seats.", 422);
  if (new Set(selected.results.map((table) => table.zoneId)).size !== 1) return apiFailure(context, "INVALID_REQUEST", "The destination group must be in one zone.", 422);
  if (selected.results.length > 1) {
    const tableIds = selected.results.map((table) => table.id);
    const pairs = await access.db.prepare(`SELECT first_table_id AS firstTableId, second_table_id AS secondTableId
      FROM table_compatibility WHERE active = 1 AND is_synthetic = 1
        AND first_table_id IN (${placeholders}) AND second_table_id IN (${placeholders})`).bind(...tableIds, ...tableIds).all<{ firstTableId: string; secondTableId: string }>();
    const compatible = new Set(pairs.results.map(({ firstTableId, secondTableId }) => `${firstTableId}\0${secondTableId}`));
    for (let i = 0; i < tableIds.length; i++) for (let j = i + 1; j < tableIds.length; j++) {
      const [first, second] = [tableIds[i]!, tableIds[j]!].sort();
      if (!compatible.has(`${first}\0${second}`)) return apiFailure(context, "INVALID_REQUEST", "Every destination table pair must be marked compatible.", 422);
    }
  }

  const operationId = crypto.randomUUID();
  const now = new Date().toISOString();
  const nextRevision = session.revision + 1;
  const statements = [
    access.db.prepare(`UPDATE dining_sessions SET revision = ?, last_operation_id = ?
      WHERE id = ? AND status = 'active' AND is_synthetic = 1 AND revision = ? AND last_operation_id = ?`)
      .bind(nextRevision, operationId, id, input.expectedRevision, session.lastOperationId),
    audit(access.db, access.actor.user.id, context.get("requestId"), "dining_session.moved", id, now, {
      revision: nextRevision, fromTables: current.results.map((table) => table.displayId), toTables: selected.results.length,
    }),
    access.db.prepare(`UPDATE table_allocations SET released_by = ?, released_at = ?, release_reason = 'moved', released_by_operation_id = ?
      WHERE session_id = ? AND released_at IS NULL AND is_synthetic = 1 AND operation_id = ?
        AND EXISTS (SELECT 1 FROM dining_sessions WHERE id = ? AND last_operation_id = ?)`)
      .bind(access.actor.user.id, now, operationId, id, session.lastOperationId, id, operationId),
  ];
  for (const table of current.results) {
    statements.push(
      access.db.prepare(`UPDATE dining_tables SET operational_status = 'needs_cleaning', revision = revision + 1, updated_at = ?
        WHERE id = ? AND operational_status = 'occupied' AND revision = ? AND EXISTS (
          SELECT 1 FROM table_allocations WHERE table_id = ? AND session_id = ? AND released_by_operation_id = ?
        )`).bind(now, table.tableId, table.revision, table.tableId, id, operationId),
      audit(access.db, access.actor.user.id, context.get("requestId"), "dining_session.table_vacated", table.tableId, now, { sessionId: id, reasonCode: "moved" }),
    );
  }
  for (const table of selected.results) {
    statements.push(
      access.db.prepare(`INSERT INTO table_allocations (id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?)`).bind(crypto.randomUUID(), id, table.id, table.revision, access.actor.user.id, now, operationId),
      access.db.prepare(`UPDATE dining_tables SET operational_status = 'occupied', revision = revision + 1, updated_at = ?
        WHERE id = ? AND is_synthetic = 1 AND operational_status = 'available' AND revision = ?`).bind(now, table.id, table.revision),
      audit(access.db, access.actor.user.id, context.get("requestId"), "dining_session.table_allocated", table.id, now, { sessionId: id, revision: table.revision + 1 }),
    );
  }
  try {
    await access.db.batch(statements);
  } catch {
    return apiFailure(context, "CONFLICT", "The move could not be completed. Reload the dining session and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(DiningSessionMoveResultSchema.parse({ id, revision: nextRevision, tableCount: selected.results.length }));
});

zoneLayoutApi.post("/staff/dining-sessions/:id/close", async (context) => {
  const access = await authorize(context, "dining:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, DiningSessionCloseInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const session = await access.db.prepare(`SELECT id, revision, last_operation_id AS lastOperationId FROM dining_sessions
    WHERE id = ? AND status = 'active' AND is_synthetic = 1`).bind(id).first<{ id: string; revision: number; lastOperationId: string }>();
  if (!session) return apiFailure(context, "NOT_FOUND", "The active synthetic dining session was not found.", 404);
  if (session.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "The dining session changed. Reload and try again.", 409);
  const unfulfilled = await access.db.prepare(`SELECT 1 AS pending FROM orders
    WHERE session_id = ? AND status NOT IN ('delivered', 'rejected', 'cancelled', 'corrected') LIMIT 1`).bind(id).first();
  if (unfulfilled) return apiFailure(context, "CONFLICT", "Finish or resolve the active food orders before closing this table session.", 409);
  const financial = await access.db.prepare(`SELECT
      EXISTS (SELECT 1 FROM orders WHERE session_id = ? AND status NOT IN ('rejected', 'cancelled', 'corrected')) AS hasOrders,
      (SELECT status FROM bills WHERE session_id = ? AND is_synthetic = 1 LIMIT 1) AS billStatus`)
    .bind(id, id).first<{ hasOrders: number; billStatus: string | null }>();
  if (financial?.hasOrders && financial.billStatus !== "settled") {
    return apiFailure(context, "CONFLICT", "Settle the shared bill before recording guest departure.", 409);
  }
  const unresolvedServiceRequest = await access.db.prepare(`SELECT request_type AS type, pricing_state AS pricingState
    FROM service_requests WHERE session_id = ? AND is_synthetic = 1 AND status IN ('requested', 'acknowledged')
    ORDER BY created_at, id LIMIT 1`).bind(id).first<{ type: string; pricingState: string }>();
  if (unresolvedServiceRequest) {
    const message = unresolvedServiceRequest.pricingState === "awaiting_policy"
      ? "A table service request is still unresolved. Its policy is not configured; staff must reject it with a reason or resolve an approved policy before guest departure."
      : "Resolve all active table service requests before recording guest departure.";
    return apiFailure(context, "CONFLICT", message, 409);
  }
  const allocations = await access.db.prepare(`SELECT allocation.table_id AS tableId, table_row.revision,
      table_row.operational_status AS status
    FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
    WHERE allocation.session_id = ? AND allocation.released_at IS NULL AND allocation.is_synthetic = 1
      AND allocation.operation_id = ? AND table_row.operational_status IN ('occupied', 'paid')
    ORDER BY table_row.display_id LIMIT 10`).bind(id, session.lastOperationId)
    .all<{ tableId: string; revision: number; status: "occupied" | "paid" }>();
  if (!allocations.results.length) return apiFailure(context, "CONFLICT", "The active session has no tables ready for departure.", 409);

  const operationId = crypto.randomUUID();
  const now = new Date().toISOString();
  const statements = [
    access.db.prepare(`UPDATE dining_sessions SET status = 'closed', closed_by = ?, closed_at = ?, revision = revision + 1, last_operation_id = ?
      WHERE id = ? AND status = 'active' AND is_synthetic = 1 AND revision = ? AND last_operation_id = ?
        AND NOT EXISTS (SELECT 1 FROM service_requests request WHERE request.session_id = dining_sessions.id
          AND request.is_synthetic = 1 AND request.status IN ('requested', 'acknowledged'))`)
      .bind(access.actor.user.id, now, operationId, id, input.expectedRevision, session.lastOperationId),
    access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'dining_session.closed', 'dining_session', ?, ?, ?, ? WHERE EXISTS (
        SELECT 1 FROM dining_sessions WHERE id = ? AND status = 'closed' AND closed_by = ? AND closed_at = ? AND last_operation_id = ?) `)
      .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
        JSON.stringify({ revision: input.expectedRevision + 1, tableCount: allocations.results.length }),
        id, access.actor.user.id, now, operationId),
    access.db.prepare(`UPDATE table_allocations SET released_by = ?, released_at = ?, release_reason = 'session_closed', released_by_operation_id = ?
      WHERE session_id = ? AND released_at IS NULL AND is_synthetic = 1 AND operation_id = ?
        AND EXISTS (SELECT 1 FROM dining_sessions WHERE id = ? AND status = 'closed' AND closed_by = ? AND closed_at = ? AND last_operation_id = ?)`)
      .bind(access.actor.user.id, now, operationId, id, session.lastOperationId, id, access.actor.user.id, now, operationId),
  ];
  for (const table of allocations.results) statements.push(
    access.db.prepare(`UPDATE dining_tables SET operational_status = 'needs_cleaning', revision = revision + 1, updated_at = ?
      WHERE id = ? AND is_synthetic = 1 AND operational_status = ? AND revision = ? AND EXISTS (
        SELECT 1 FROM table_allocations WHERE table_id = ? AND session_id = ? AND release_reason = 'session_closed'
          AND released_by_operation_id = ? AND released_at = ?)`)
      .bind(now, table.tableId, table.status, table.revision, table.tableId, id, operationId, now),
    access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'dining_session.table_vacated', 'dining_table', ?, ?, ?, ? WHERE EXISTS (
        SELECT 1 FROM dining_tables table_row WHERE table_row.id = ? AND table_row.operational_status = 'needs_cleaning'
          AND EXISTS (SELECT 1 FROM table_allocations allocation WHERE allocation.table_id = table_row.id
            AND allocation.session_id = ? AND allocation.released_by_operation_id = ? AND allocation.release_reason = 'session_closed'))`)
      .bind(crypto.randomUUID(), access.actor.user.id, table.tableId, context.get("requestId"), now,
        JSON.stringify({ sessionId: id, reasonCode: "guest_departure" }), table.tableId, id, operationId),
  );
  statements.push(access.db.prepare(`UPDATE guest_device_sessions SET revoked_at = ? WHERE session_id = ? AND revoked_at IS NULL
    AND EXISTS (SELECT 1 FROM dining_sessions WHERE id = ? AND status = 'closed' AND last_operation_id = ?)`)
    .bind(now, id, id, operationId));
  try {
    await access.db.batch(statements);
  } catch {
    return apiFailure(context, "CONFLICT", "Departure could not be recorded. Reload and try again.", 409);
  }
  const committed = await access.db.prepare(`SELECT session.status, session.revision, session.last_operation_id AS operationId,
      (SELECT COUNT(*) FROM table_allocations WHERE session_id = session.id AND released_at IS NULL) AS activeAllocations,
      (SELECT COUNT(*) FROM table_allocations WHERE session_id = session.id AND released_by_operation_id = ? AND release_reason = 'session_closed') AS releasedAllocations,
      (SELECT COUNT(*) FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_by_operation_id = ?
          AND table_row.operational_status = 'needs_cleaning') AS cleaningTables,
      (SELECT COUNT(*) FROM guest_device_sessions WHERE session_id = session.id AND revoked_at IS NULL) AS activeGuestTokens
    FROM dining_sessions session WHERE session.id = ? AND session.is_synthetic = 1`)
    .bind(operationId, operationId, id).first<{ status: string; revision: number; operationId: string; activeAllocations: number;
      releasedAllocations: number; cleaningTables: number; activeGuestTokens: number }>();
  if (committed?.status !== "closed" || committed.revision !== input.expectedRevision + 1 || committed.operationId !== operationId
    || committed.activeAllocations !== 0 || committed.releasedAllocations !== allocations.results.length
    || committed.cleaningTables !== allocations.results.length || committed.activeGuestTokens !== 0) {
    return apiFailure(context, "CONFLICT", "The dining session changed. Reload and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(DiningSessionCloseResultSchema.parse({ id, revision: input.expectedRevision + 1, status: "closed", cleaningTableCount: allocations.results.length }));
});

zoneLayoutApi.get("/staff/tables/cleaning", async (context) => {
  const access = await authorize(context, ["tables:read", "tables:clean", "tables:manage"]);
  if (access instanceof Response) return access;
  const includeUnavailable = hasCapability(access.actor, "tables:manage");
  const result = await access.db.prepare(`SELECT table_row.id, table_row.zone_id AS zoneId, zones.name_th AS zoneName, table_row.display_id AS displayId,
      table_row.capacity, table_row.layout_x AS layoutX, table_row.layout_y AS layoutY,
      table_row.operational_status AS status, table_row.revision
    FROM dining_tables table_row JOIN zones ON zones.id = table_row.zone_id
    WHERE table_row.is_synthetic = 1 AND (table_row.operational_status <> 'unavailable' OR ? = 1)
    ORDER BY zones.prefix, table_row.table_number LIMIT 500`).bind(Number(includeUnavailable)).all();
  const parsed = StaffTableOperationsSchema.safeParse({ tables: result.results });
  if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "Table operations are unavailable.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(parsed.data);
});

zoneLayoutApi.post("/staff/tables/:id/status", async (context) => {
  const access = await authorize(context, "tables:clean", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, TableStatusOperationInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const table = await access.db.prepare(`SELECT operational_status AS status, revision FROM dining_tables
    WHERE id = ? AND is_synthetic = 1`).bind(id).first<{ status: string; revision: number }>();
  if (!table) return apiFailure(context, "NOT_FOUND", "The synthetic table was not found.", 404);
  const canManage = hasCapability(access.actor, "tables:manage");
  const managerOnly = input.reasonCode === "temporary_closure" || input.reasonCode === "reopened";
  if (managerOnly && !canManage) return apiFailure(context, "FORBIDDEN", "Only a manager can change table availability.", 403);
  if (table.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "The table changed. Reload and try again.", 409);
  const allowed = (table.status === "available" && input.nextStatus === "needs_cleaning" && input.reasonCode === "table_marked_dirty")
    || (table.status === "needs_cleaning" && input.nextStatus === "cleaning" && input.reasonCode === "cleaning_started")
    || (table.status === "cleaning" && input.nextStatus === "available" && input.reasonCode === "cleaning_completed")
    || (canManage && table.status === "available" && input.nextStatus === "unavailable" && input.reasonCode === "temporary_closure")
    || (canManage && table.status === "unavailable" && input.nextStatus === "available" && input.reasonCode === "reopened");
  if (!allowed) return apiFailure(context, "CONFLICT", "That table state change is not allowed.", 409);
  const now = new Date().toISOString();
  const results = await access.db.batch([
    access.db.prepare(`UPDATE dining_tables SET operational_status = ?, revision = revision + 1, updated_at = ?
      WHERE id = ? AND is_synthetic = 1 AND operational_status = ? AND revision = ?`)
      .bind(input.nextStatus, now, id, table.status, input.expectedRevision),
    audit(access.db, access.actor.user.id, context.get("requestId"), "table.status.changed", id, now,
      { from: table.status, to: input.nextStatus, reasonCode: input.reasonCode, revision: input.expectedRevision + 1 }),
  ]);
  if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The table changed. Reload and try again.", 409);
  context.header("Cache-Control", "no-store");
  return context.json({ id, status: input.nextStatus, revision: input.expectedRevision + 1 });
});

zoneLayoutApi.get("/staff/protected/actual/tables/cleaning", async (context) => {
  const access = await authorizeProtectedTableCleaning(context);
  if (access instanceof Response) return access;
  const includeUnavailable = hasCapability(access.actor, "tables:manage");
  const result = await access.db.prepare(`SELECT table_row.id, table_row.zone_id AS zoneId, zone.name_th AS zoneName,
      table_row.display_id AS displayId, table_row.capacity, table_row.layout_x AS layoutX,
      table_row.layout_y AS layoutY, table_row.operational_status AS status, table_row.revision
    FROM dining_tables table_row JOIN zones zone ON zone.id = table_row.zone_id AND zone.is_synthetic = 0
    WHERE table_row.is_synthetic = 0 AND (table_row.operational_status <> 'unavailable' OR ? = 1)
    ORDER BY zone.prefix, table_row.table_number LIMIT 500`).bind(Number(includeUnavailable)).all();
  const parsed = ProtectedActualStaffTableOperationsSchema.safeParse({ tables: result.results, synthetic: false });
  if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "Actual table cleaning operations are unavailable.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(parsed.data);
});

zoneLayoutApi.post("/staff/protected/actual/tables/:id/status", async (context) => {
  const access = await authorizeProtectedTableCleaning(context, true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, TableStatusOperationInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const table = await access.db.prepare(`SELECT table_row.operational_status AS status, table_row.revision
    FROM dining_tables table_row JOIN zones zone ON zone.id = table_row.zone_id AND zone.is_synthetic = 0
    WHERE table_row.id = ? AND table_row.is_synthetic = 0`).bind(id).first<{ status: string; revision: number }>();
  if (!table) return apiFailure(context, "NOT_FOUND", "The actual table was not found.", 404);
  const canManage = hasCapability(access.actor, "tables:manage");
  const managerOnly = input.reasonCode === "temporary_closure" || input.reasonCode === "reopened";
  if (managerOnly && !canManage) return apiFailure(context, "FORBIDDEN", "Only a manager can change table availability.", 403);
  if (table.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "The table changed. Reload and try again.", 409);
  const allowed = (table.status === "available" && input.nextStatus === "needs_cleaning" && input.reasonCode === "table_marked_dirty")
    || (table.status === "needs_cleaning" && input.nextStatus === "cleaning" && input.reasonCode === "cleaning_started")
    || (table.status === "cleaning" && input.nextStatus === "available" && input.reasonCode === "cleaning_completed")
    || (canManage && table.status === "available" && input.nextStatus === "unavailable" && input.reasonCode === "temporary_closure")
    || (canManage && table.status === "unavailable" && input.nextStatus === "available" && input.reasonCode === "reopened");
  if (!allowed) return apiFailure(context, "CONFLICT", "That table state change is not allowed.", 409);
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`UPDATE dining_tables SET operational_status = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND is_synthetic = 0 AND operational_status = ? AND revision = ?
          AND EXISTS (SELECT 1 FROM zones WHERE id = dining_tables.zone_id AND is_synthetic = 0)`)
        .bind(input.nextStatus, now, id, table.status, input.expectedRevision),
      protectedLayoutAudit(access.db, access.actor.user.id, context.get("requestId"), "table.status.changed", "dining_table", id, now,
        { from: table.status, to: input.nextStatus, reasonCode: input.reasonCode, revision: input.expectedRevision + 1 },
        "dining_tables", input.expectedRevision + 1),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The table changed. Reload and try again.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The table status could not be saved.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ id, status: input.nextStatus, revision: input.expectedRevision + 1 });
});

// Protected actual configuration is deliberately exposed on a separate, staging-only route
// family. The legacy `/admin/zones` routes below remain local synthetic tools.
zoneLayoutApi.get("/admin/protected/zones", async (context) => {
  const access = await authorizeProtectedLayout(context, "zones:read");
  if (access instanceof Response) return access;
  const [zones, tables, compatibility] = await Promise.all([
    access.db.prepare(`SELECT id, prefix, name_th AS nameTh, name_en AS nameEn, capacity, active, revision, is_synthetic AS synthetic
      FROM zones WHERE is_synthetic = 0 ORDER BY prefix LIMIT 100`).all<ZoneRow>(),
    access.db.prepare(`SELECT table_row.id, table_row.zone_id AS zoneId, table_row.table_number AS tableNumber,
      table_row.display_id AS displayId, table_row.capacity, table_row.layout_x AS layoutX, table_row.layout_y AS layoutY,
      table_row.qr_locator AS qrLocator, table_row.operational_status AS status, table_row.revision,
      table_row.is_synthetic AS synthetic
      FROM dining_tables table_row JOIN zones ON zones.id = table_row.zone_id
      WHERE table_row.is_synthetic = 0 AND zones.is_synthetic = 0
      ORDER BY zones.prefix, table_row.table_number LIMIT 500`).all<TableRow>(),
    access.db.prepare(`SELECT compatibility.id, compatibility.first_table_id AS firstTableId,
      compatibility.second_table_id AS secondTableId, compatibility.active, compatibility.revision,
      compatibility.is_synthetic AS synthetic
      FROM table_compatibility compatibility
      JOIN dining_tables first_table ON first_table.id = compatibility.first_table_id AND first_table.is_synthetic = 0
      JOIN dining_tables second_table ON second_table.id = compatibility.second_table_id AND second_table.is_synthetic = 0
      JOIN zones first_zone ON first_zone.id = first_table.zone_id AND first_zone.is_synthetic = 0
      JOIN zones second_zone ON second_zone.id = second_table.zone_id AND second_zone.is_synthetic = 0
      WHERE compatibility.is_synthetic = 0 ORDER BY compatibility.created_at DESC LIMIT 2000`).all<CompatibilityRow>(),
  ]);
  const byZone = new Map<string, TableRow[]>();
  for (const table of tables.results) byZone.set(table.zoneId, [...(byZone.get(table.zoneId) ?? []), { ...table, synthetic: false }]);
  const parsed = ProtectedAdminZoneLayoutSchema.safeParse({
    zones: zones.results.map((zone) => ({ ...zone, active: Boolean(zone.active), synthetic: false, tables: byZone.get(zone.id) ?? [] })),
    compatibility: compatibility.results.map((item) => ({ ...item, active: Boolean(item.active), synthetic: false })),
    synthetic: false,
  });
  if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "The floor plan data is unavailable.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(parsed.data);
});

zoneLayoutApi.post("/admin/protected/zones", async (context) => {
  const access = await authorizeProtectedLayout(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, ZoneCreateInputSchema);
  if (input instanceof Response) return input;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`INSERT INTO zones (id, prefix, name_th, name_en, capacity, active, is_synthetic, revision, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 1, 0, 1, ?, ?)`).bind(id, input.prefix, input.nameTh, input.nameEn, input.capacity, now, now),
      protectedLayoutAudit(access.db, access.actor.user.id, context.get("requestId"), "zone.created", "zone", id, now,
        { revision: 1 }, "zones", 1),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The zone identifier is already in use.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The zone prefix may already be in use.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, prefix: input.prefix, nameTh: input.nameTh, nameEn: input.nameEn, capacity: input.capacity,
    active: true, revision: 1, synthetic: false, tables: [] }, 201);
});

zoneLayoutApi.patch("/admin/protected/zones/:id", async (context) => {
  const access = await authorizeProtectedLayout(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, ZoneEditInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`UPDATE zones SET prefix = ?, name_th = ?, name_en = ?, capacity = ?, active = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND is_synthetic = 0 AND revision = ?
          AND (prefix = ? OR NOT EXISTS (SELECT 1 FROM dining_tables table_row
            WHERE table_row.zone_id = zones.id AND table_row.is_synthetic = 0))`)
        .bind(input.prefix, input.nameTh, input.nameEn, input.capacity, Number(input.active), now, id, input.expectedRevision, input.prefix),
      protectedLayoutAudit(access.db, access.actor.user.id, context.get("requestId"), "zone.updated", "zone", id, now,
        { revision: input.expectedRevision + 1 }, "zones", input.expectedRevision + 1),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The zone changed, is in use, or cannot be edited.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The zone prefix may be in use or the capacity conflicts with existing reservations.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: input.expectedRevision + 1 });
});

zoneLayoutApi.post("/admin/protected/zones/:id/tables", async (context) => {
  const access = await authorizeProtectedLayout(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, DiningTableCreateInputSchema);
  if (input instanceof Response) return input;
  const zoneId = context.req.param("id");
  const zone = await access.db.prepare("SELECT prefix, active FROM zones WHERE id = ? AND is_synthetic = 0")
    .bind(zoneId).first<{ prefix: string; active: number }>();
  if (!zone) return apiFailure(context, "NOT_FOUND", "The zone was not found.", 404);
  if (!zone.active) return apiFailure(context, "CONFLICT", "Tables cannot be added to an unavailable zone.", 409);
  const id = crypto.randomUUID();
  const displayId = `${zone.prefix}-${input.tableNumber}`;
  const qrLocator = randomLocator();
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`INSERT INTO dining_tables
        (id, zone_id, table_number, display_id, capacity, layout_x, layout_y, qr_locator, is_synthetic, created_at, updated_at)
        SELECT ?, zones.id, ?, ?, ?, ?, ?, ?, 0, ?, ? FROM zones
        WHERE zones.id = ? AND zones.is_synthetic = 0 AND zones.active = 1 AND zones.prefix = ?`)
        .bind(id, input.tableNumber, displayId, input.capacity, input.layoutX, input.layoutY, qrLocator, now, now, zoneId, zone.prefix),
      protectedLayoutAudit(access.db, access.actor.user.id, context.get("requestId"), "table.created", "dining_table", id, now,
        { zoneId, displayId }, "dining_tables", 1),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The table number is already in use or the zone changed.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The table number is already in use.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, zoneId, ...input, displayId, qrLocator, status: "available", revision: 1, synthetic: false }, 201);
});

zoneLayoutApi.patch("/admin/protected/tables/:id", async (context) => {
  const access = await authorizeProtectedLayout(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, DiningTableEditInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const results = await access.db.batch([
    access.db.prepare(`UPDATE dining_tables SET capacity = ?, layout_x = ?, layout_y = ?, revision = revision + 1, updated_at = ?
      WHERE id = ? AND is_synthetic = 0 AND revision = ?
        AND EXISTS (SELECT 1 FROM zones WHERE id = dining_tables.zone_id AND is_synthetic = 0)`)
      .bind(input.capacity, input.layoutX, input.layoutY, now, id, input.expectedRevision),
    protectedLayoutAudit(access.db, access.actor.user.id, context.get("requestId"), "table.configuration.updated", "dining_table", id, now,
      { revision: input.expectedRevision + 1 }, "dining_tables", input.expectedRevision + 1),
  ]);
  if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The table changed. Reload the floor plan and try again.", 409);
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: input.expectedRevision + 1 });
});

zoneLayoutApi.post("/admin/protected/table-compatibility", async (context) => {
  const access = await authorizeProtectedLayout(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, TableCompatibilityCreateInputSchema);
  if (input instanceof Response) return input;
  const pair = await access.db.prepare(`SELECT COUNT(*) AS count, MIN(first_table.zone_id) AS minZone,
      MAX(second_table.zone_id) AS maxZone,
      SUM(CASE WHEN first_table.operational_status = 'available' AND second_table.operational_status = 'available' THEN 1 ELSE 0 END) AS available
    FROM dining_tables first_table JOIN dining_tables second_table ON second_table.id = ?
    JOIN zones first_zone ON first_zone.id = first_table.zone_id AND first_zone.is_synthetic = 0
    JOIN zones second_zone ON second_zone.id = second_table.zone_id AND second_zone.is_synthetic = 0
    WHERE first_table.id = ? AND first_table.is_synthetic = 0 AND second_table.is_synthetic = 0`)
    .bind(input.compatibleTableId, input.tableId)
    .first<{ count: number; minZone: string | null; maxZone: string | null; available: number }>();
  if (pair?.count !== 1) return apiFailure(context, "NOT_FOUND", "Both actual tables must exist.", 404);
  if (pair.minZone !== pair.maxZone) return apiFailure(context, "INVALID_REQUEST", "Only tables in the same zone can be combined.", 422);
  if (pair.available !== 1) return apiFailure(context, "CONFLICT", "Compatibility can only change while both tables are available.", 409);
  const id = crypto.randomUUID();
  const [first, second] = [input.tableId, input.compatibleTableId].sort();
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`INSERT INTO table_compatibility
        (id, first_table_id, second_table_id, active, revision, is_synthetic, created_by, updated_by, created_at, updated_at)
        SELECT ?, first_table.id, second_table.id, 1, 1, 0, ?, ?, ?, ?
        FROM dining_tables first_table JOIN dining_tables second_table ON second_table.id = ?
        JOIN zones first_zone ON first_zone.id = first_table.zone_id AND first_zone.is_synthetic = 0
        JOIN zones second_zone ON second_zone.id = second_table.zone_id AND second_zone.is_synthetic = 0
        WHERE first_table.id = ? AND first_table.is_synthetic = 0 AND second_table.is_synthetic = 0
          AND first_table.zone_id = second_table.zone_id
          AND first_table.operational_status = 'available' AND second_table.operational_status = 'available'`)
        .bind(id, access.actor.user.id, access.actor.user.id, now, now, second, first),
      protectedLayoutAudit(access.db, access.actor.user.id, context.get("requestId"), "table.compatibility.created", "table_compatibility", id, now,
        { revision: 1 }, "table_compatibility", 1),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "That table pair is unavailable or already configured.", 409);
  } catch { return apiFailure(context, "CONFLICT", "That table pair is already configured.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, firstTableId: first, secondTableId: second, active: true, revision: 1, synthetic: false }, 201);
});

zoneLayoutApi.patch("/admin/protected/table-compatibility/:id", async (context) => {
  const access = await authorizeProtectedLayout(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, TableCompatibilityEditInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const results = await access.db.batch([
    access.db.prepare(`UPDATE table_compatibility SET active = ?, revision = revision + 1, updated_by = ?, updated_at = ?
      WHERE id = ? AND is_synthetic = 0 AND revision = ?
        AND EXISTS (SELECT 1 FROM dining_tables first_table JOIN dining_tables second_table
          ON second_table.id = table_compatibility.second_table_id
          JOIN zones first_zone ON first_zone.id = first_table.zone_id AND first_zone.is_synthetic = 0
          JOIN zones second_zone ON second_zone.id = second_table.zone_id AND second_zone.is_synthetic = 0
          WHERE first_table.id = table_compatibility.first_table_id AND first_table.is_synthetic = 0
            AND second_table.is_synthetic = 0)`)
      .bind(Number(input.active), access.actor.user.id, now, id, input.expectedRevision),
    protectedLayoutAudit(access.db, access.actor.user.id, context.get("requestId"), "table.compatibility.updated", "table_compatibility", id, now,
      { active: input.active, revision: input.expectedRevision + 1 }, "table_compatibility", input.expectedRevision + 1),
  ]);
  if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The compatibility rule changed or the tables are in use.", 409);
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: input.expectedRevision + 1, active: input.active });
});

zoneLayoutApi.get("/admin/zones", async (context) => {
  const access = await authorize(context, "zones:read");
  if (access instanceof Response) return access;
  const [zones, tables, compatibility] = await Promise.all([
    access.db.prepare(`SELECT id, prefix, name_th AS nameTh, name_en AS nameEn, capacity, active, revision, is_synthetic AS synthetic
      FROM zones WHERE is_synthetic = 1 ORDER BY prefix LIMIT 100`).all<ZoneRow>(),
    access.db.prepare(`SELECT id, zone_id AS zoneId, table_number AS tableNumber, display_id AS displayId, capacity,
      layout_x AS layoutX, layout_y AS layoutY, qr_locator AS qrLocator, operational_status AS status,
      revision, is_synthetic AS synthetic FROM dining_tables WHERE is_synthetic = 1 ORDER BY zone_id, table_number LIMIT 500`).all<TableRow>(),
    access.db.prepare(`SELECT id, first_table_id AS firstTableId, second_table_id AS secondTableId, active,
      revision, is_synthetic AS synthetic FROM table_compatibility WHERE is_synthetic = 1 ORDER BY created_at DESC LIMIT 2000`).all<CompatibilityRow>(),
  ]);
  const byZone = new Map<string, TableRow[]>();
  for (const table of tables.results) byZone.set(table.zoneId, [...(byZone.get(table.zoneId) ?? []), { ...table, synthetic: Boolean(table.synthetic) }]);
  context.header("Cache-Control", "no-store");
  const parsed = AdminZoneLayoutSchema.safeParse({
    zones: zones.results.map((zone) => ({ ...zone, active: Boolean(zone.active), synthetic: Boolean(zone.synthetic), tables: byZone.get(zone.id) ?? [] })),
    compatibility: compatibility.results.map((item) => ({ ...item, active: Boolean(item.active), synthetic: Boolean(item.synthetic) })),
  });
  if (!parsed.success) {
    console.error(JSON.stringify({ level: "error", code: "ZONE_LAYOUT_SCHEMA_INVALID", requestId: context.get("requestId"), paths: parsed.error.issues.map((issue) => issue.path.join(".")) }));
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The floor plan data is unavailable.", 503);
  }
  return context.json(parsed.data);
});

zoneLayoutApi.post("/admin/zones", async (context) => {
  const access = await authorize(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, ZoneCreateInputSchema);
  if (input instanceof Response) return input;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`INSERT INTO zones (id, prefix, name_th, name_en, capacity, active, is_synthetic, revision, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 1, 1, 1, ?, ?)`).bind(id, input.prefix, input.nameTh, input.nameEn, input.capacity, now, now),
      audit(access.db, access.actor.user.id, context.get("requestId"), "zone.created", id, now, { revision: 1 }),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The zone identifier is already in use.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The zone prefix may already be in use.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, prefix: input.prefix, nameTh: input.nameTh, nameEn: input.nameEn, capacity: input.capacity, active: true, revision: 1, synthetic: true, tables: [] }, 201);
});

zoneLayoutApi.patch("/admin/zones/:id", async (context) => {
  const access = await authorize(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, ZoneEditInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`UPDATE zones SET prefix = ?, name_th = ?, name_en = ?, capacity = ?, active = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND is_synthetic = 1 AND revision = ?`).bind(input.prefix, input.nameTh, input.nameEn, input.capacity, Number(input.active), now, id, input.expectedRevision),
      audit(access.db, access.actor.user.id, context.get("requestId"), "zone.updated", id, now, { revision: input.expectedRevision + 1 }),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The zone changed, is in use, or cannot be edited.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The zone prefix may be in use or the capacity conflicts with existing reservations.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: input.expectedRevision + 1 });
});

zoneLayoutApi.post("/admin/zones/:id/tables", async (context) => {
  const access = await authorize(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, DiningTableCreateInputSchema);
  if (input instanceof Response) return input;
  const zoneId = context.req.param("id");
  const zone = await access.db.prepare("SELECT prefix, active FROM zones WHERE id = ? AND is_synthetic = 1").bind(zoneId).first<{ prefix: string; active: number }>();
  if (!zone) return apiFailure(context, "NOT_FOUND", "The zone was not found.", 404);
  if (!zone.active) return apiFailure(context, "CONFLICT", "Tables cannot be added to an unavailable zone.", 409);
  const id = crypto.randomUUID();
  const displayId = `${zone.prefix}-${input.tableNumber}`;
  const qrLocator = randomLocator();
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`INSERT INTO dining_tables (id, zone_id, table_number, display_id, capacity, layout_x, layout_y, qr_locator, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`).bind(id, zoneId, input.tableNumber, displayId, input.capacity, input.layoutX, input.layoutY, qrLocator, now, now),
      audit(access.db, access.actor.user.id, context.get("requestId"), "table.created", id, now, { zoneId, displayId }),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The table number is already in use.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The table number is already in use.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, zoneId, ...input, displayId, qrLocator, status: "available", revision: 1, synthetic: true }, 201);
});

zoneLayoutApi.patch("/admin/tables/:id", async (context) => {
  const access = await authorize(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, DiningTableEditInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const results = await access.db.batch([
    access.db.prepare(`UPDATE dining_tables SET capacity = ?, layout_x = ?, layout_y = ?, revision = revision + 1, updated_at = ?
      WHERE id = ? AND is_synthetic = 1 AND revision = ?`).bind(input.capacity, input.layoutX, input.layoutY, now, id, input.expectedRevision),
    audit(access.db, access.actor.user.id, context.get("requestId"), "table.configuration.updated", id, now, { revision: input.expectedRevision + 1 }),
  ]);
  if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The table changed. Reload the floor plan and try again.", 409);
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: input.expectedRevision + 1 });
});

zoneLayoutApi.post("/admin/table-compatibility", async (context) => {
  const access = await authorize(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, TableCompatibilityCreateInputSchema);
  if (input instanceof Response) return input;
  const pair = await access.db.prepare(`SELECT COUNT(*) AS count, MIN(zone_id) AS minZone, MAX(zone_id) AS maxZone,
      SUM(CASE WHEN operational_status = 'available' THEN 1 ELSE 0 END) AS available
    FROM dining_tables WHERE id IN (?, ?) AND is_synthetic = 1`).bind(input.tableId, input.compatibleTableId)
    .first<{ count: number; minZone: string | null; maxZone: string | null; available: number }>();
  if (pair?.count !== 2) return apiFailure(context, "NOT_FOUND", "Both synthetic tables must exist.", 404);
  if (pair.minZone !== pair.maxZone) return apiFailure(context, "INVALID_REQUEST", "Only tables in the same zone can be combined.", 422);
  if (pair.available !== 2) return apiFailure(context, "CONFLICT", "Compatibility can only change while both tables are available.", 409);
  const id = crypto.randomUUID();
  const [first, second] = [input.tableId, input.compatibleTableId].sort();
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`INSERT INTO table_compatibility (id, first_table_id, second_table_id, active, revision, is_synthetic, created_by, updated_by, created_at, updated_at)
        VALUES (?, ?, ?, 1, 1, 1, ?, ?, ?, ?)`).bind(id, first, second, access.actor.user.id, access.actor.user.id, now, now),
      audit(access.db, access.actor.user.id, context.get("requestId"), "table.compatibility.created", id, now, { revision: 1 }),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "That table pair is already configured.", 409);
  } catch { return apiFailure(context, "CONFLICT", "That table pair is already configured.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, firstTableId: first, secondTableId: second, active: true, revision: 1, synthetic: true }, 201);
});

zoneLayoutApi.patch("/admin/table-compatibility/:id", async (context) => {
  const access = await authorize(context, "zones:write", true);
  if (access instanceof Response) return access;
  const input = await parseBody(context, TableCompatibilityEditInputSchema);
  if (input instanceof Response) return input;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const results = await access.db.batch([
    access.db.prepare(`UPDATE table_compatibility SET active = ?, revision = revision + 1, updated_by = ?, updated_at = ?
      WHERE id = ? AND is_synthetic = 1 AND revision = ?`).bind(Number(input.active), access.actor.user.id, now, id, input.expectedRevision),
    audit(access.db, access.actor.user.id, context.get("requestId"), "table.compatibility.updated", id, now, { active: input.active, revision: input.expectedRevision + 1 }),
  ]);
  if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The compatibility rule changed or the tables are in use.", 409);
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision: input.expectedRevision + 1, active: input.active });
});

type ZoneCapability = "zones:read" | "zones:write" | "tables:read" | "tables:clean" | "tables:manage" | "dining:read" | "dining:write";

async function authorizeProtectedTableCleaning(context: RequestContext, mutation = false) {
  const enabled = String((context.env as Env & { PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED?: string }).PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED) === "true";
  const actor = await getProtectedActor(context, enabled, "tables:clean", mutation);
  if (actor instanceof Response) return actor;
  return { db: context.env.DB!, actor };
}

async function authorizeProtectedLayout(context: RequestContext, capability: "zones:read" | "zones:write", mutation = false) {
  const featureEnabled = String((context.env as unknown as { PROTECTED_ZONE_LAYOUT_ENABLED?: string }).PROTECTED_ZONE_LAYOUT_ENABLED) === "true";
  const actor = await getProtectedActor(context, featureEnabled, capability, mutation);
  if (actor instanceof Response) return actor;
  return { db: context.env.DB!, actor };
}

async function authorize(context: RequestContext, capability: ZoneCapability | readonly ZoneCapability[], mutation = false) {
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to use local restaurant operations.", 401);
  const allowed = typeof capability === "string"
    ? hasCapability(actor, capability)
    : capability.some((required) => hasCapability(actor, required));
  if (!allowed) return apiFailure(context, "FORBIDDEN", "This account cannot use these restaurant operations.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return { db: context.env.DB, actor };
}

async function parseBody<T>(context: RequestContext, schema: z.ZodType<T>): Promise<T | Response> {
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send this update as JSON.", 415);
  const body = await readBoundedJsonBody(context.req.raw, 16_384);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The update is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The update is not valid JSON.", 400);
  const parsed = schema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the floor plan fields.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "request", [issue.message]])));
  return parsed.data;
}

function audit(db: D1Database, actorId: string, requestId: string, action: string, entityId: string, occurredAt: string, details: Record<string, unknown>) {
  return db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1`)
    .bind(crypto.randomUUID(), actorId, action, action.startsWith("zone.") ? "zone" : action.startsWith("dining_session.") ? "dining_session" : action.startsWith("table.compatibility") ? "table_compatibility" : "dining_table",
      entityId, requestId, occurredAt, JSON.stringify(details));
}

type ProtectedLayoutTable = "zones" | "dining_tables" | "table_compatibility";

function protectedLayoutAudit(
  db: D1Database,
  actorId: string,
  requestId: string,
  action: string,
  entityType: "zone" | "dining_table" | "table_compatibility",
  entityId: string,
  occurredAt: string,
  details: Record<string, unknown>,
  table: ProtectedLayoutTable,
  revision: number,
) {
  return db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1
      AND EXISTS (SELECT 1 FROM ${table} WHERE id = ? AND is_synthetic = 0 AND revision = ?)`)
    .bind(crypto.randomUUID(), actorId, action, entityType, entityId, requestId, occurredAt,
      JSON.stringify({ ...details, executionScope: "protected_actual" }), entityId, revision);
}

function randomLocator() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function getWaitlistEntry(db: D1Database, id: string) {
  return db.prepare(`SELECT entry.id, entry.party_size AS partySize,
      entry.preferred_zone_id AS preferredZoneId, zone.name_th AS preferredZoneName,
      entry.status, entry.revision, entry.seated_session_id AS seatedSessionId,
      entry.created_at AS createdAt, entry.updated_at AS updatedAt
    FROM waitlist_entries entry LEFT JOIN zones zone ON zone.id = entry.preferred_zone_id
    WHERE entry.id = ? AND entry.is_synthetic = 1 LIMIT 1`).bind(id).first<WaitlistRow>();
}

async function oldestOpenWaitlistEntry(db: D1Database) {
  return db.prepare(`SELECT id, status FROM waitlist_entries WHERE is_synthetic = 1 AND status IN ('waiting', 'called')
    ORDER BY created_at, rowid LIMIT 1`).first<{ id: string; status: "waiting" | "called" }>();
}

function canOverrideWaitlistPriority(actor: Actor) {
  return actor.user.role === "owner" || actor.user.role === "manager";
}

type ZoneRow = { id: string; prefix: string; nameTh: string; nameEn: string; capacity: number; active: number; revision: number; synthetic: number };
type ZoneAccess = { db: D1Database; actor: Actor };
type WaitlistRow = {
  id: string; partySize: number; preferredZoneId: string | null; preferredZoneName: string | null;
  status: "waiting" | "called" | "seated" | "cancelled" | "no_show"; revision: number;
  seatedSessionId: string | null; createdAt: string; updatedAt: string;
};
type TableRow = { id: string; zoneId: string; tableNumber: number; displayId: string; capacity: number; layoutX: number; layoutY: number; qrLocator: string; status: "available" | "reserved" | "occupied" | "paying" | "paid" | "needs_cleaning" | "cleaning" | "unavailable"; revision: number; synthetic: number | boolean };
type CompatibilityRow = { id: string; firstTableId: string; secondTableId: string; active: number; revision: number; synthetic: number };
type SessionRow = { id: string; partySize: number; openedAt: string; revision: number };
type SessionTableRow = { sessionId: string; displayId: string; zoneName: string };
type AvailableTableRow = { id: string; zoneId: string; capacity: number; status: string; revision: number; zoneActive: number };
type SessionAllocationRow = { tableId: string; operationId: string; displayId: string; status: string; revision: number };
