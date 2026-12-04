import { Hono } from "hono";
import {
  KitchenItemAvailabilityInputSchema,
  KitchenItemAvailabilityResultSchema,
  KitchenIssueAcknowledgeInputSchema,
  KitchenIssueAcknowledgeResultSchema,
  KitchenIssueInboxSchema,
  KitchenIssueRecordSchema,
  KitchenIssueReportInputSchema,
  KitchenIssueReportResultSchema,
  KitchenQueueSchema,
  KitchenStationOperationsSchema,
  KitchenStationPauseInputSchema,
  KitchenStationPauseResultSchema,
  KitchenTransitionInputSchema,
  KitchenTransitionResultSchema,
  MenuOptionChoicesSchema,
  PreparationStationsSettingsSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, getProtectedActor, hasCapability, isLocalDevelopment, validCsrf, type Actor, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";
import { aggregateOrderStatus } from "./order-state";

export const kitchenApi = new Hono<RequestEnvironment>();

kitchenApi.get("/staff/kitchen/orders", (context) => loadQueue(context, "kitchen"));
kitchenApi.get("/staff/beverages/orders", (context) => loadQueue(context, "beverages"));
kitchenApi.get("/staff/kitchen/operations", (context) => loadStationOperations(context, "kitchen"));
kitchenApi.get("/staff/beverages/operations", (context) => loadStationOperations(context, "beverages"));
kitchenApi.patch("/staff/kitchen/pause", (context) => setStationPause(context, "kitchen"));
kitchenApi.patch("/staff/beverages/pause", (context) => setStationPause(context, "beverages"));
kitchenApi.patch("/staff/kitchen/items/:itemId/availability", (context) => setItemAvailability(context, "kitchen"));
kitchenApi.patch("/staff/beverages/items/:itemId/availability", (context) => setItemAvailability(context, "beverages"));
kitchenApi.post("/staff/kitchen/items/:itemId/issues", (context) => reportKitchenIssue(context));
kitchenApi.get("/admin/kitchen/issues", (context) => loadKitchenIssues(context));
kitchenApi.post("/admin/kitchen/issues/:issueId/acknowledge", (context) => acknowledgeKitchenIssue(context));
kitchenApi.get("/protected/staff/kitchen/orders", (context) => loadQueue(context, "kitchen", true));
kitchenApi.get("/protected/staff/beverages/orders", (context) => loadQueue(context, "beverages", true));
kitchenApi.get("/protected/staff/kitchen/operations", (context) => loadStationOperations(context, "kitchen", true));
kitchenApi.get("/protected/staff/beverages/operations", (context) => loadStationOperations(context, "beverages", true));
kitchenApi.patch("/protected/staff/kitchen/pause", (context) => setStationPause(context, "kitchen", true));
kitchenApi.patch("/protected/staff/beverages/pause", (context) => setStationPause(context, "beverages", true));
kitchenApi.patch("/protected/staff/kitchen/items/:itemId/availability", (context) => setItemAvailability(context, "kitchen", true));
kitchenApi.patch("/protected/staff/beverages/items/:itemId/availability", (context) => setItemAvailability(context, "beverages", true));
kitchenApi.post("/protected/staff/kitchen/items/:itemId/issues", (context) => reportKitchenIssue(context, true));
kitchenApi.post("/protected/staff/beverages/items/:itemId/issues", (context) => reportKitchenIssue(context, true, "beverage"));
kitchenApi.get("/protected/admin/kitchen/issues", (context) => loadKitchenIssues(context, true));
kitchenApi.post("/protected/admin/kitchen/issues/:issueId/acknowledge", (context) => acknowledgeKitchenIssue(context, true));
kitchenApi.post("/protected/staff/kitchen/items/:id/transition", (context) => transitionItem(context, "kitchen", true));
kitchenApi.post("/protected/staff/beverages/items/:id/transition", (context) => transitionItem(context, "beverages", true));

kitchenApi.get("/protected/staff/preparation-stations", async (context) => {
  const access = await authorizeEither(context, ["kitchen:read", "beverage:read"], false, true);
  if (access instanceof Response) return access;
  return loadPreparationStations(context, true);
});

kitchenApi.get("/staff/preparation-stations", async (context) => {
  const access = await authorizeEither(context, ["kitchen:read", "beverage:read"]);
  if (access instanceof Response) return access;
  return loadPreparationStations(context);
});

async function loadPreparationStations(context: RequestContext, protectedActual = false) {
  context.header("Cache-Control", "no-store");
  const source = protectedActual ? `JOIN users author ON author.id = revision.author_id AND author.is_synthetic = 0` : "";
  const row = await context.env.DB!.prepare(`SELECT revision.value_json AS valueJson FROM settings_revisions revision ${source}
    WHERE revision.setting_key = 'preparation_stations' AND revision.state = 'published'
    ORDER BY revision.revision DESC LIMIT 1`).first<{ valueJson: string }>();
  if (!row) return context.json({ stations: [
    { key: "food", displayNameTh: null, displayNameEn: null },
    { key: "beverage", displayNameTh: null, displayNameEn: null },
  ] });
  let settings: unknown;
  try { settings = JSON.parse(row.valueJson) as unknown; }
  catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Preparation station labels are unavailable.", 503); }
  const parsed = PreparationStationsSettingsSchema.safeParse(settings);
  if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "Preparation station labels are unavailable.", 503);
  return context.json(parsed.data);
}

async function loadQueue(context: RequestContext, path: string, protectedActual = false) {
  const station = stationContext(path)!;
  context.header("Cache-Control", "no-store");
  const access = await authorize(context, station.readCapability, false, protectedActual);
  if (access instanceof Response) return access;
  const scope = protectedActual ? 0 : 1;
  const issueScope = protectedActual ? "AND json_extract(report.details_json, '$.isSynthetic') = 0 AND json_extract(report.details_json, '$.executionScope') = 'protected_actual'" : "";
  try {
    const rows = await access.db.prepare(`SELECT item.id, item.order_id AS orderId,
        COALESCE((SELECT group_concat(table_row.display_id, ' + ') FROM table_allocations allocation
          JOIN dining_tables table_row ON table_row.id = allocation.table_id AND table_row.is_synthetic = ${scope}
          WHERE allocation.session_id = order_row.session_id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id AND allocation.is_synthetic = ${scope}), '—') AS tableDisplay,
        COALESCE((SELECT group_concat(DISTINCT zone.name_th) FROM table_allocations allocation
          JOIN dining_tables table_row ON table_row.id = allocation.table_id AND table_row.is_synthetic = ${scope}
          JOIN zones zone ON zone.id = table_row.zone_id AND zone.is_synthetic = ${scope}
          WHERE allocation.session_id = order_row.session_id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id AND allocation.is_synthetic = ${scope}), '') AS zoneNames,
        item.item_name_snapshot AS itemName, item.quantity, item.special_instructions AS specialInstructions,
        item.takeaway, item.option_snapshot_json AS optionSnapshotJson, item.locale AS locale,
        item.status, item.revision, item.created_at AS createdAt,
        (SELECT event.occurred_at FROM order_item_events event WHERE event.order_item_id = item.id
          AND event.to_status = 'preparing' ORDER BY event.revision DESC LIMIT 1) AS preparationStartedAt,
        (SELECT report.occurred_at FROM audit_events report
          WHERE report.entity_type = 'order_item' AND report.entity_id = item.id
            AND report.action = 'kitchen.issue.reported'
            AND json_extract(report.details_json, '$.station') = ?
            AND json_extract(report.details_json, '$.issueCode') = 'delay'
            ${issueScope}
            AND NOT EXISTS (SELECT 1 FROM audit_events acknowledgement
              WHERE acknowledgement.action = 'kitchen.issue.acknowledged'
                ${protectedActual ? "AND json_extract(acknowledgement.details_json, '$.isSynthetic') = 0 AND json_extract(acknowledgement.details_json, '$.executionScope') = 'protected_actual'" : ""}
                AND json_extract(acknowledgement.details_json, '$.issueId') = report.id)
          ORDER BY report.occurred_at DESC, report.id DESC LIMIT 1) AS delayReportedAt
      FROM order_items item JOIN orders order_row ON order_row.id = item.order_id AND order_row.is_synthetic = ${scope}
      JOIN dining_sessions session ON session.id = order_row.session_id AND session.status = 'active'
        AND session.is_synthetic = ${scope}
      WHERE item.preparation_station = ? AND item.is_synthetic = ${scope}
        AND item.status IN ('submitted', 'accepted', 'preparing', 'ready')
        AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row
          ON table_row.id = allocation.table_id AND table_row.is_synthetic = ${scope}
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id AND allocation.is_synthetic = ${scope}
            AND table_row.operational_status IN ('occupied', 'paying', 'paid'))
        AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row
          ON table_row.id = allocation.table_id AND table_row.is_synthetic = ${scope}
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id AND allocation.is_synthetic = ${scope}
            AND table_row.operational_status NOT IN ('occupied', 'paying', 'paid'))
      ORDER BY CASE item.status WHEN 'submitted' THEN 0 WHEN 'accepted' THEN 1 WHEN 'preparing' THEN 2 ELSE 3 END,
        item.created_at, item.id LIMIT 200`).bind(station.key, station.key).all<QueueRow>();
    return context.json(KitchenQueueSchema.parse({
      items: rows.results.map(({ optionSnapshotJson, locale, ...row }) => ({ ...row, takeaway: Boolean(row.takeaway),
        optionChoices: MenuOptionChoicesSchema.parse(JSON.parse(optionSnapshotJson)).map(({ id, nameTh, nameEn, addPriceSatang }) => ({
          id, name: locale === "th-TH" ? nameTh : nameEn, addPriceSatang,
        })) })), synthetic: !protectedActual,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", protectedActual ? "The protected kitchen queue is unavailable." : "The local kitchen queue is unavailable.", 503);
  }
}

async function loadStationOperations(context: RequestContext, path: string, protectedActual = false) {
  const station = stationContext(path)!;
  context.header("Cache-Control", "no-store");
  const access = await authorize(context, station.readCapability, false, protectedActual);
  if (access instanceof Response) return access;
  const scope = protectedActual ? 0 : 1;
  try {
    const [control, result] = await Promise.all([
      access.db.prepare(`SELECT is_paused AS paused, revision FROM preparation_station_controls
        WHERE station = ? AND is_synthetic = ${scope} LIMIT 1`).bind(station.key)
        .first<{ paused: number; revision: number }>(),
      access.db.prepare(`SELECT item.id,
          COALESCE((SELECT translation.name FROM menu_translations translation
            WHERE translation.item_id = item.id AND translation.revision = revision.revision
              AND translation.locale = 'th-TH' AND translation.state = 'published' LIMIT 1),
            (SELECT translation.name FROM menu_translations translation
              WHERE translation.item_id = item.id AND translation.revision = revision.revision
                AND translation.locale = 'en' AND translation.state = 'published' LIMIT 1), item.slug) AS name,
          revision.sold_out AS publishedSoldOut,
          COALESCE(availability.is_sold_out, 0) AS soldOut,
          COALESCE(availability.revision, 0) AS revision
        FROM menu_items item
        JOIN menu_item_revisions revision ON revision.item_id = item.id
          AND revision.revision = item.published_revision AND revision.state = 'published'
        JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = ${scope}
          AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
        LEFT JOIN preparation_item_availability availability ON availability.menu_item_id = item.id
          AND availability.station = revision.preparation_station AND availability.is_synthetic = ${scope}
        WHERE item.is_synthetic = ${scope} AND item.archived_at IS NULL AND item.published_revision = revision.revision
          AND revision.available = 1 AND revision.preparation_station = ?
        ORDER BY item.sort_order, item.id LIMIT 200`).bind(station.key).all<StationItemRow>(),
    ]);
    return context.json(KitchenStationOperationsSchema.parse({
      station: station.key,
      paused: Boolean(control?.paused),
      revision: control?.revision ?? 0,
      items: result.results.map((row) => ({
        ...row,
        publishedSoldOut: Boolean(row.publishedSoldOut),
        soldOut: Boolean(row.soldOut),
      })),
      synthetic: !protectedActual,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Preparation station controls are unavailable.", 503);
  }
}

async function setStationPause(context: RequestContext, path: string, protectedActual = false) {
  const station = stationContext(path)!;
  const access = await authorize(context, "settings:write", true, protectedActual);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The station control update is too large.", 413);
  const parsed = KitchenStationPauseInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the station control update and try again.", 422);
  const { expectedRevision, paused } = parsed.data;
  const scope = protectedActual ? 0 : 1;
  const requestId = context.get("requestId");
  const now = new Date().toISOString();
  try {
    const result = await access.db.batch([
      access.db.prepare(`INSERT INTO preparation_station_controls
        (station, is_synthetic, is_paused, revision, updated_by, last_request_id, updated_at)
        SELECT ?, ${scope}, ?, 1, ?, ?, ? WHERE ? = 0 OR EXISTS (
          SELECT 1 FROM preparation_station_controls
          WHERE station = ? AND is_synthetic = ${scope} AND revision = ?)
        ON CONFLICT(station, is_synthetic) DO UPDATE SET is_paused = excluded.is_paused,
          revision = preparation_station_controls.revision + 1, updated_by = excluded.updated_by,
          last_request_id = excluded.last_request_id, updated_at = excluded.updated_at
        WHERE preparation_station_controls.revision = ?`)
        .bind(station.key, Number(paused), access.actor.user.id, requestId, now,
          expectedRevision, station.key, expectedRevision, expectedRevision),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'preparation_station', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM preparation_station_controls
          WHERE station = ? AND is_synthetic = ${scope} AND last_request_id = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, `${station.key}.station.${paused ? "paused" : "resumed"}`,
          station.key, requestId, now, JSON.stringify({ station: station.key, isSynthetic: !protectedActual,
            ...(protectedActual ? { executionScope: "protected_actual" } : {}), paused, revision: expectedRevision + 1 }),
          station.key, requestId),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The station control changed. Reload and try again.", 409);
    return context.json(KitchenStationPauseResultSchema.parse({ station: station.key, paused, revision: expectedRevision + 1 }));
  } catch {
    return apiFailure(context, "CONFLICT", "The station control could not be committed. Reload and try again.", 409);
  }
}

async function setItemAvailability(context: RequestContext, path: string, protectedActual = false) {
  const station = stationContext(path)!;
  const access = await authorize(context, station.writeCapability, true, protectedActual);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The item availability update is too large.", 413);
  const parsed = KitchenItemAvailabilityInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the item availability update and try again.", 422);
  const { expectedRevision, soldOut } = parsed.data;
  const scope = protectedActual ? 0 : 1;
  const itemId = context.req.param("itemId");
  const item = await access.db.prepare(`SELECT item.id FROM menu_items item
    JOIN menu_item_revisions revision ON revision.item_id = item.id
      AND revision.revision = item.published_revision AND revision.state = 'published'
    JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = ${scope}
      AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
    WHERE item.id = ? AND item.is_synthetic = ${scope} AND item.archived_at IS NULL
      AND item.published_revision = revision.revision AND revision.available = 1 AND revision.preparation_station = ?
    LIMIT 1`).bind(itemId, station.key).first<{ id: string }>();
  if (!item) return apiFailure(context, "NOT_FOUND", "The item is not available at this preparation station.", 404);

  const requestId = context.get("requestId");
  const now = new Date().toISOString();
  try {
    const result = await access.db.batch([
      access.db.prepare(`INSERT INTO preparation_item_availability
        (menu_item_id, station, is_synthetic, is_sold_out, revision, updated_by, last_request_id, updated_at)
        SELECT ?, ?, ${scope}, ?, 1, ?, ?, ? WHERE ? = 0 OR EXISTS (
          SELECT 1 FROM preparation_item_availability
          WHERE menu_item_id = ? AND station = ? AND is_synthetic = ${scope} AND revision = ?)
        ON CONFLICT(menu_item_id, station, is_synthetic) DO UPDATE SET is_sold_out = excluded.is_sold_out,
          revision = preparation_item_availability.revision + 1, updated_by = excluded.updated_by,
          last_request_id = excluded.last_request_id, updated_at = excluded.updated_at
        WHERE preparation_item_availability.revision = ?`)
        .bind(itemId, station.key, Number(soldOut), access.actor.user.id, requestId, now,
          expectedRevision, itemId, station.key, expectedRevision, expectedRevision),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'preparation_item_availability', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM preparation_item_availability
          WHERE menu_item_id = ? AND station = ? AND is_synthetic = ${scope} AND last_request_id = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, `${station.key}.item.${soldOut ? "sold_out" : "restored"}`,
          itemId, requestId, now, JSON.stringify({ station: station.key, itemId, isSynthetic: !protectedActual,
            ...(protectedActual ? { executionScope: "protected_actual" } : {}), soldOut, revision: expectedRevision + 1 }),
          itemId, station.key, requestId),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Item availability changed. Reload and try again.", 409);
    return context.json(KitchenItemAvailabilityResultSchema.parse({ id: itemId, soldOut, revision: expectedRevision + 1 }));
  } catch {
    return apiFailure(context, "CONFLICT", "Item availability could not be committed. Reload and try again.", 409);
  }
}

async function reportKitchenIssue(context: RequestContext, protectedActual = false, stationKey: "food" | "beverage" = "food") {
  context.header("Cache-Control", "no-store");
  const access = await authorize(context, stationKey === "food" ? "kitchen:write" : "beverage:write", true, protectedActual);
  if (access instanceof Response) return access;
  const scope = protectedActual ? 0 : 1;
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!/^[A-Za-z0-9._:-]{16,64}$/.test(idempotencyKey)) {
    return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  }
  const body = await readBoundedJsonBody(context.req.raw, 1024);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The kitchen issue report is too large.", 413);
  const parsed = KitchenIssueReportInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the item revision and issue type.", 422);

  const itemId = context.req.param("itemId");
  const reportId = `kitchen-issue-report:${protectedActual ? "actual:" : ""}${idempotencyKey}`;
  const actualOrderJoin = protectedActual ? `JOIN orders order_row ON order_row.id = item.order_id AND order_row.is_synthetic = 0` : "";
  const requestHash = await digest(JSON.stringify({ itemId, ...parsed.data, actorId: access.actor.user.id }));
  const existing = await access.db.prepare(`SELECT entity_id AS itemId, details_json AS detailsJson
    FROM audit_events WHERE id = ? AND action = 'kitchen.issue.reported'`).bind(reportId)
    .first<{ itemId: string; detailsJson: string }>();
  if (existing) {
    const details = parseIssueDetails(existing.detailsJson);
    if (existing.itemId !== itemId || details?.requestHash !== requestHash) {
      return apiFailure(context, "CONFLICT", "This retry key was already used for another kitchen issue.", 409);
    }
    const issue = await getKitchenIssueRecord(access.db, reportId, protectedActual);
    return issue ? context.json(KitchenIssueReportResultSchema.parse({ issue, created: false }))
      : apiFailure(context, "SERVICE_UNAVAILABLE", "The recorded kitchen issue is unavailable.", 503);
  }

  const current = await access.db.prepare(`SELECT item.status, item.revision FROM order_items item ${actualOrderJoin}
    WHERE item.id = ? AND item.is_synthetic = ${scope} AND item.preparation_station = ?
      ${protectedActual ? `AND EXISTS (SELECT 1 FROM dining_sessions session WHERE session.id = order_row.session_id
        AND session.status = 'active' AND session.is_synthetic = 0)` : ""} LIMIT 1`)
    .bind(itemId, stationKey).first<{ status: string; revision: number }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The item was not found in this preparation queue.", 404);
  if (current.revision !== parsed.data.expectedRevision || !["accepted", "preparing"].includes(current.status)) {
    return apiFailure(context, "CONFLICT", "Only a current accepted or preparing item can receive a new issue report.", 409);
  }
  const pendingIssue = await access.db.prepare(`SELECT report.id FROM audit_events report
    WHERE report.entity_type = 'order_item' AND report.entity_id = ? AND report.action = 'kitchen.issue.reported'
      AND json_extract(report.details_json, '$.station') = ?
      ${protectedActual ? "AND json_extract(report.details_json, '$.executionScope') = 'protected_actual' AND json_extract(report.details_json, '$.isSynthetic') = 0" : ""}
      AND NOT EXISTS (SELECT 1 FROM audit_events acknowledgement
        WHERE acknowledgement.action = 'kitchen.issue.acknowledged'
          ${protectedActual ? "AND json_extract(acknowledgement.details_json, '$.executionScope') = 'protected_actual' AND json_extract(acknowledgement.details_json, '$.isSynthetic') = 0" : ""}
          AND json_extract(acknowledgement.details_json, '$.issueId') = report.id)
    LIMIT 1`).bind(itemId, stationKey).first<{ id: string }>();
  if (pendingIssue) return apiFailure(context, "CONFLICT", "A manager already has an unresolved issue report for this item.", 409);

  const now = new Date().toISOString();
  const details = JSON.stringify({ station: stationKey, issueCode: parsed.data.issueCode, requestHash,
    ...(protectedActual ? { isSynthetic: false, executionScope: "protected_actual" } : {}) });
  try {
    const result = await access.db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'kitchen.issue.reported', 'order_item', item.id, ?, ?, ?
      FROM order_items item ${actualOrderJoin}
      WHERE item.id = ? AND item.is_synthetic = ${scope} AND item.preparation_station = ?
        AND item.status IN ('accepted', 'preparing') AND item.revision = ?
        ${protectedActual ? `AND EXISTS (SELECT 1 FROM dining_sessions session WHERE session.id = order_row.session_id
          AND session.status = 'active' AND session.is_synthetic = 0)` : ""}
        AND NOT EXISTS (SELECT 1 FROM audit_events report
          WHERE report.entity_type = 'order_item' AND report.entity_id = item.id AND report.action = 'kitchen.issue.reported'
            AND json_extract(report.details_json, '$.station') = ?
            ${protectedActual ? "AND json_extract(report.details_json, '$.executionScope') = 'protected_actual' AND json_extract(report.details_json, '$.isSynthetic') = 0" : ""}
            AND NOT EXISTS (SELECT 1 FROM audit_events acknowledgement
              WHERE acknowledgement.action = 'kitchen.issue.acknowledged'
                ${protectedActual ? "AND json_extract(acknowledgement.details_json, '$.executionScope') = 'protected_actual' AND json_extract(acknowledgement.details_json, '$.isSynthetic') = 0" : ""}
                AND json_extract(acknowledgement.details_json, '$.issueId') = report.id))`)
      .bind(reportId, access.actor.user.id, context.get("requestId"), now,
        details, itemId, stationKey, parsed.data.expectedRevision, stationKey)
      .run();
    if (result.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The item changed or already has an unresolved report.", 409);
  } catch {
    const raced = await access.db.prepare("SELECT details_json AS detailsJson FROM audit_events WHERE id = ? AND action = 'kitchen.issue.reported'")
      .bind(reportId).first<{ detailsJson: string }>();
    if (parseIssueDetails(raced?.detailsJson)?.requestHash === requestHash) {
      const issue = await getKitchenIssueRecord(access.db, reportId, protectedActual);
      if (issue) return context.json(KitchenIssueReportResultSchema.parse({ issue, created: false }));
    }
    return apiFailure(context, "CONFLICT", "The issue report changed concurrently. Refresh the kitchen queue.", 409);
  }

  const issue = await getKitchenIssueRecord(access.db, reportId, protectedActual);
  if (!issue) return apiFailure(context, "SERVICE_UNAVAILABLE", "The issue report was not persisted.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(KitchenIssueReportResultSchema.parse({ issue, created: true }), 201);
}

async function loadKitchenIssues(context: RequestContext, protectedActual = false) {
  context.header("Cache-Control", "no-store");
  const access = await authorizeKitchenManager(context, false, protectedActual);
  if (access instanceof Response) return access;
  const scope = protectedActual ? 0 : 1;
  const issueStations = protectedActual ? "IN ('food', 'beverage')" : "= 'food'";
  try {
    const orderJoin = protectedActual ? `JOIN orders order_row ON order_row.id = item.order_id AND order_row.is_synthetic = 0` : "";
    const rows = await access.db.prepare(`SELECT report.id, item.id AS itemId, item.order_id AS orderId,
        item.item_name_snapshot AS itemName, item.status AS itemStatus,
        json_extract(report.details_json, '$.issueCode') AS issueCode, report.occurred_at AS reportedAt
      FROM audit_events report JOIN order_items item ON item.id = report.entity_id AND item.is_synthetic = ${scope}
      ${orderJoin}
      WHERE report.entity_type = 'order_item' AND report.action = 'kitchen.issue.reported'
        AND json_extract(report.details_json, '$.station') ${issueStations}
        ${protectedActual ? "AND json_extract(report.details_json, '$.executionScope') = 'protected_actual' AND json_extract(report.details_json, '$.isSynthetic') = 0" : ""}
        AND NOT EXISTS (SELECT 1 FROM audit_events acknowledgement
          WHERE acknowledgement.action = 'kitchen.issue.acknowledged'
            ${protectedActual ? "AND json_extract(acknowledgement.details_json, '$.executionScope') = 'protected_actual' AND json_extract(acknowledgement.details_json, '$.isSynthetic') = 0" : ""}
            AND json_extract(acknowledgement.details_json, '$.issueId') = report.id)
      ORDER BY report.occurred_at DESC, report.id LIMIT 100`).all();
    return context.json(KitchenIssueInboxSchema.parse({ issues: rows.results, synthetic: !protectedActual }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The manager kitchen issue inbox is unavailable.", 503);
  }
}

async function acknowledgeKitchenIssue(context: RequestContext, protectedActual = false) {
  const access = await authorizeKitchenManager(context, true, protectedActual);
  if (access instanceof Response) return access;
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!/^[A-Za-z0-9._:-]{16,64}$/.test(idempotencyKey)) {
    return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  }
  const body = await readBoundedJsonBody(context.req.raw, 512);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The issue acknowledgement is too large.", 413);
  if (!KitchenIssueAcknowledgeInputSchema.safeParse(body.kind === "valid" ? body.value : null).success) {
    return apiFailure(context, "INVALID_REQUEST", "Use an empty acknowledgement request.", 422);
  }

  const issueId = context.req.param("issueId");
  const eventId = `kitchen-issue-ack:${issueId}:${idempotencyKey}`;
  const requestHash = await digest(JSON.stringify({ issueId, actorId: access.actor.user.id }));
  const existing = await access.db.prepare(`SELECT occurred_at AS occurredAt, details_json AS detailsJson
    FROM audit_events WHERE id = ? AND action = 'kitchen.issue.acknowledged'`).bind(eventId)
    .first<{ occurredAt: string; detailsJson: string }>();
  if (existing) {
    const details = parseIssueDetails(existing.detailsJson);
    if (details?.requestHash !== requestHash
      || (protectedActual && (details.executionScope !== "protected_actual" || details.isSynthetic !== false))) {
      return apiFailure(context, "CONFLICT", "This retry key was already used for another acknowledgement.", 409);
    }
    return context.json(KitchenIssueAcknowledgeResultSchema.parse({ issueId, acknowledgedAt: existing.occurredAt, created: false }));
  }
  const scope = protectedActual ? 0 : 1;
  const orderJoin = protectedActual ? `JOIN orders order_row ON order_row.id = item.order_id AND order_row.is_synthetic = 0` : "";
  const report = await access.db.prepare(`SELECT report.entity_id AS itemId FROM audit_events report
    JOIN order_items item ON item.id = report.entity_id AND item.is_synthetic = ${scope}
    ${orderJoin}
    WHERE report.id = ? AND report.action = 'kitchen.issue.reported' AND report.entity_type = 'order_item'
      ${protectedActual ? "AND json_extract(report.details_json, '$.executionScope') = 'protected_actual' AND json_extract(report.details_json, '$.isSynthetic') = 0" : ""}
    LIMIT 1`)
    .bind(issueId).first<{ itemId: string }>();
  if (!report) return apiFailure(context, "NOT_FOUND", "The kitchen issue was not found.", 404);
  const now = new Date().toISOString();
  try {
    const result = await access.db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'kitchen.issue.acknowledged', 'order_item', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM audit_events report
        JOIN order_items item ON item.id = report.entity_id AND item.is_synthetic = ${scope}
        ${protectedActual ? "JOIN orders order_row ON order_row.id = item.order_id AND order_row.is_synthetic = 0" : ""}
        WHERE report.id = ? AND report.action = 'kitchen.issue.reported' AND report.entity_type = 'order_item'
          ${protectedActual ? "AND json_extract(report.details_json, '$.executionScope') = 'protected_actual' AND json_extract(report.details_json, '$.isSynthetic') = 0" : ""})
        AND NOT EXISTS (SELECT 1 FROM audit_events acknowledgement
          WHERE acknowledgement.action = 'kitchen.issue.acknowledged'
            ${protectedActual ? "AND json_extract(acknowledgement.details_json, '$.executionScope') = 'protected_actual' AND json_extract(acknowledgement.details_json, '$.isSynthetic') = 0" : ""}
            AND json_extract(acknowledgement.details_json, '$.issueId') = ?)`)
      .bind(eventId, access.actor.user.id, report.itemId, context.get("requestId"), now,
        JSON.stringify({ issueId, requestHash, isSynthetic: !protectedActual,
          ...(protectedActual ? { executionScope: "protected_actual" } : {}) }), issueId, issueId).run();
    if (result.meta.changes !== 1) return apiFailure(context, "CONFLICT", "This kitchen issue was already acknowledged.", 409);
  } catch {
    const raced = await access.db.prepare(`SELECT occurred_at AS occurredAt, details_json AS detailsJson
      FROM audit_events WHERE id = ? AND action = 'kitchen.issue.acknowledged'`).bind(eventId)
      .first<{ occurredAt: string; detailsJson: string }>();
    const racedDetails = parseIssueDetails(raced?.detailsJson);
    if (raced && racedDetails?.requestHash === requestHash
      && (!protectedActual || (racedDetails.executionScope === "protected_actual" && racedDetails.isSynthetic === false))) {
      return context.json(KitchenIssueAcknowledgeResultSchema.parse({ issueId, acknowledgedAt: raced.occurredAt, created: false }));
    }
    return apiFailure(context, "CONFLICT", "This kitchen issue was resolved concurrently.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(KitchenIssueAcknowledgeResultSchema.parse({ issueId, acknowledgedAt: now, created: true }), 201);
}

async function getKitchenIssueRecord(db: D1Database, issueId: string, protectedActual = false) {
  const scope = protectedActual ? 0 : 1;
  const orderJoin = protectedActual ? `JOIN orders order_row ON order_row.id = item.order_id AND order_row.is_synthetic = 0` : "";
  const issueScope = protectedActual ? `AND json_extract(report.details_json, '$.executionScope') = 'protected_actual'
    AND json_extract(report.details_json, '$.isSynthetic') = 0` : "";
  const row = await db.prepare(`SELECT report.id, item.id AS itemId, item.order_id AS orderId,
      item.item_name_snapshot AS itemName, item.status AS itemStatus,
      json_extract(report.details_json, '$.issueCode') AS issueCode, report.occurred_at AS reportedAt
    FROM audit_events report JOIN order_items item ON item.id = report.entity_id AND item.is_synthetic = ${scope}
    ${orderJoin}
    WHERE report.id = ? AND report.action = 'kitchen.issue.reported' ${issueScope} LIMIT 1`)
    .bind(issueId).first();
  const parsed = KitchenIssueRecordSchema.safeParse(row);
  return parsed.success ? parsed.data : null;
}

async function authorizeKitchenManager(context: RequestContext, mutation = false, protectedActual = false): Promise<Access | Response> {
  context.header("Cache-Control", "no-store");
  const access = await authorize(context, "settings:write", mutation, protectedActual);
  if (access instanceof Response) return access;
  if ((access.actor.user.role !== "owner" && access.actor.user.role !== "manager")
    || !hasCapability(access.actor, "kitchen:read")) {
    return apiFailure(context, "FORBIDDEN", "Only authorized managers can review kitchen issue reports.", 403);
  }
  return access;
}

function parseIssueDetails(json: string | undefined) {
  if (!json) return null;
  try {
    const value = JSON.parse(json) as { requestHash?: unknown; isSynthetic?: unknown; executionScope?: unknown };
    return typeof value.requestHash === "string" ? value : null;
  } catch { return null; }
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

kitchenApi.post("/staff/kitchen/items/:id/transition", (context) => transitionItem(context, "kitchen"));
kitchenApi.post("/staff/beverages/items/:id/transition", (context) => transitionItem(context, "beverages"));

async function transitionItem(context: RequestContext, path: string, protectedActual = false) {
  const station = stationContext(path)!;
  const access = await authorize(context, station.writeCapability, true, protectedActual);
  if (access instanceof Response) return access;
  const scope = protectedActual ? 0 : 1;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The kitchen update is too large.", 413);
  const parsed = KitchenTransitionInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the kitchen update and try again.", 422, Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "body", [issue.message]])));
  const { expectedRevision, action, reason } = parsed.data;
  const id = context.req.param("id");
  const orderJoin = protectedActual ? `JOIN orders order_row ON order_row.id = item.order_id AND order_row.is_synthetic = 0` : "";
  const current = await access.db.prepare(`SELECT item.id, item.order_id AS orderId, item.status, item.revision
    FROM order_items item ${orderJoin}
    WHERE item.id = ? AND item.is_synthetic = ${scope} AND item.preparation_station = ?
      ${protectedActual ? `AND EXISTS (SELECT 1 FROM dining_sessions session WHERE session.id = order_row.session_id
        AND session.status = 'active' AND session.is_synthetic = 0)` : ""} LIMIT 1`).bind(id, station.key)
    .first<{ id: string; orderId: string; status: string; revision: number }>();
  if (!current) return apiFailure(context, "NOT_FOUND", protectedActual ? "The item was not found in the protected queue." : "The food item was not found in the local queue.", 404);
  if (current.revision !== expectedRevision) return apiFailure(context, "CONFLICT", "The kitchen item changed. Refresh the queue.", 409);
  const toStatus = ({ accept: "accepted", start: "preparing", ready: "ready", reject: "rejected", delivered: "delivered" } as const)[action];
  const allowed = action === "accept" ? current.status === "submitted"
    : action === "start" ? current.status === "accepted"
      : action === "ready" ? current.status === "preparing"
        : action === "reject" ? current.status === "submitted" || current.status === "accepted"
          : station.key === "beverage" && current.status === "ready";
  if (!allowed) return apiFailure(context, "CONFLICT", "That preparation transition is not available from the current state.", 409);
  if (action === "reject") {
    const bill = await access.db.prepare(`SELECT 1 AS present FROM bills bill
      JOIN orders order_row ON order_row.session_id = bill.session_id ${protectedActual ? "AND order_row.is_synthetic = 0" : ""}
      WHERE order_row.id = ? AND bill.is_synthetic = ${scope} LIMIT 1`).bind(current.orderId).first();
    if (bill) return apiFailure(context, "CONFLICT", "The item is part of a requested bill; ask a manager to resolve the bill before rejecting it.", 409);
  }

  const now = new Date().toISOString();
  try {
    const result = await access.db.batch([
      access.db.prepare(`UPDATE order_items SET status = ?, revision = revision + 1
        WHERE id = ? AND revision = ? AND status = ? AND preparation_station = ? AND is_synthetic = ${scope}`)
        .bind(toStatus, id, expectedRevision, current.status, station.key),
      access.db.prepare(`INSERT INTO order_item_events
        (id, order_item_id, revision, from_status, to_status, actor_id, reason, request_id, occurred_at)
        SELECT ?, id, revision, ?, ?, ?, ?, ?, ? FROM order_items
        WHERE id = ? AND is_synthetic = ${scope} AND revision = ? AND status = ?
          AND NOT EXISTS (SELECT 1 FROM order_item_events WHERE order_item_id = ? AND revision = ?)`)
        .bind(crypto.randomUUID(), current.status, toStatus, access.actor.user.id, reason ?? null, context.get("requestId"), now,
          id, expectedRevision + 1, toStatus, id, expectedRevision + 1),
      aggregateOrderStatus(access.db, current.orderId, !protectedActual),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'order_item', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM order_item_events event JOIN order_items item ON item.id = event.order_item_id
          AND item.is_synthetic = ${scope} WHERE event.order_item_id = ? AND event.revision = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, `${station.key}.item.transitioned`, id, context.get("requestId"), now,
          JSON.stringify({ from: current.status, to: toStatus, reason: reason ?? null,
            ...(protectedActual ? { isSynthetic: false, executionScope: "protected_actual" } : {}) }), id, expectedRevision + 1),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The kitchen item changed. Refresh the queue.", 409);
    return context.json(KitchenTransitionResultSchema.parse({ id, status: toStatus, revision: expectedRevision + 1 }));
  } catch {
    return apiFailure(context, "CONFLICT", "The kitchen update could not be committed. Refresh the queue.", 409);
  }
}

type Access = { db: D1Database; actor: Actor };
type PreparationStation = { key: "food" | "beverage"; readCapability: string; writeCapability: string };
type QueueRow = {
  id: string; orderId: string; tableDisplay: string; zoneNames: string; itemName: string; quantity: number;
  specialInstructions: string; takeaway: number; optionSnapshotJson: string; locale: "th-TH" | "en";
  status: "submitted" | "accepted" | "preparing" | "ready";
  revision: number; createdAt: string; preparationStartedAt: string | null; delayReportedAt: string | null;
};
type StationItemRow = { id: string; name: string; publishedSoldOut: number; soldOut: number; revision: number };

async function authorize(context: RequestContext, capability: string, mutation = false, protectedActual = false): Promise<Access | Response> {
  if (protectedActual) {
    const enabled = (context.env as unknown as { PROTECTED_ACTUAL_KITCHEN_ENABLED?: string }).PROTECTED_ACTUAL_KITCHEN_ENABLED === "true";
    const actor = await getProtectedActor(context, enabled, capability, mutation);
    if (actor instanceof Response) return actor;
    return { db: context.env.DB!, actor };
  }
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The local kitchen workspace is unavailable.", 404);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "The local kitchen database is unavailable.", 503);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot access the kitchen queue.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The kitchen update could not be verified.", 403);
  return { db: context.env.DB, actor };
}

async function authorizeEither(context: RequestContext, capabilities: readonly string[], mutation = false, protectedActual = false): Promise<Access | Response> {
  const first = await authorize(context, capabilities[0]!, mutation, protectedActual);
  if (!(first instanceof Response) || first.status !== 403 || capabilities.length < 2) return first;
  return authorize(context, capabilities[1]!, mutation, protectedActual);
}

function stationContext(path: string): PreparationStation | null {
  if (path === "kitchen") return { key: "food", readCapability: "kitchen:read", writeCapability: "kitchen:write" };
  if (path === "beverages") return { key: "beverage", readCapability: "beverage:read", writeCapability: "beverage:write" };
  return null;
}
