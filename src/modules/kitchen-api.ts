import { Hono } from "hono";
import {
  KitchenItemAvailabilityInputSchema,
  KitchenItemAvailabilityResultSchema,
  KitchenQueueSchema,
  KitchenStationOperationsSchema,
  KitchenStationPauseInputSchema,
  KitchenStationPauseResultSchema,
  KitchenTransitionInputSchema,
  KitchenTransitionResultSchema,
  PreparationStationsSettingsSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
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

kitchenApi.get("/staff/preparation-stations", async (context) => {
  context.header("Cache-Control", "no-store");
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The local staff workspace is unavailable.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (!hasCapability(actor, "kitchen:read") && !hasCapability(actor, "beverage:read")) {
    return apiFailure(context, "FORBIDDEN", "This account cannot access preparation station labels.", 403);
  }
  const row = await context.env.DB.prepare(`SELECT value_json AS valueJson FROM settings_revisions
    WHERE setting_key = 'preparation_stations' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
    .first<{ valueJson: string }>();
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
});

async function loadQueue(context: RequestContext, path: string) {
  const station = stationContext(path)!;
  context.header("Cache-Control", "no-store");
  const access = await authorize(context, station.readCapability);
  if (access instanceof Response) return access;
  try {
    const rows = await access.db.prepare(`SELECT item.id, item.order_id AS orderId,
        COALESCE((SELECT group_concat(table_row.display_id, ' + ') FROM table_allocations allocation
          JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = order_row.session_id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id), '—') AS tableDisplay,
        COALESCE((SELECT group_concat(DISTINCT zone.name_th) FROM table_allocations allocation
          JOIN dining_tables table_row ON table_row.id = allocation.table_id JOIN zones zone ON zone.id = table_row.zone_id
          WHERE allocation.session_id = order_row.session_id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id), '') AS zoneNames,
        item.item_name_snapshot AS itemName, item.quantity, item.special_instructions AS specialInstructions,
        item.takeaway, item.status, item.revision, item.created_at AS createdAt,
        (SELECT event.occurred_at FROM order_item_events event WHERE event.order_item_id = item.id
          AND event.to_status = 'preparing' ORDER BY event.revision DESC LIMIT 1) AS preparationStartedAt
      FROM order_items item JOIN orders order_row ON order_row.id = item.order_id
      JOIN dining_sessions session ON session.id = order_row.session_id AND session.status = 'active'
      WHERE item.preparation_station = ? AND item.is_synthetic = 1 AND order_row.is_synthetic = 1
        AND item.status IN ('submitted', 'accepted', 'preparing', 'ready')
        AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id AND table_row.operational_status IN ('occupied', 'paying', 'paid'))
        AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id AND table_row.operational_status NOT IN ('occupied', 'paying', 'paid'))
      ORDER BY CASE item.status WHEN 'submitted' THEN 0 WHEN 'accepted' THEN 1 WHEN 'preparing' THEN 2 ELSE 3 END,
        item.created_at, item.id LIMIT 200`).bind(station.key).all<QueueRow>();
    return context.json(KitchenQueueSchema.parse({
      items: rows.results.map((row) => ({ ...row, takeaway: Boolean(row.takeaway) })), synthetic: true,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The local kitchen queue is unavailable.", 503);
  }
}

async function loadStationOperations(context: RequestContext, path: string) {
  const station = stationContext(path)!;
  context.header("Cache-Control", "no-store");
  const access = await authorize(context, station.readCapability);
  if (access instanceof Response) return access;
  try {
    const [control, result] = await Promise.all([
      access.db.prepare(`SELECT is_paused AS paused, revision FROM preparation_station_controls
        WHERE station = ? AND is_synthetic = 1 LIMIT 1`).bind(station.key)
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
        JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = 1
          AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
        LEFT JOIN preparation_item_availability availability ON availability.menu_item_id = item.id
          AND availability.station = revision.preparation_station AND availability.is_synthetic = 1
        WHERE item.is_synthetic = 1 AND item.archived_at IS NULL AND item.published_revision = revision.revision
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
      synthetic: true,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Preparation station controls are unavailable.", 503);
  }
}

async function setStationPause(context: RequestContext, path: string) {
  const station = stationContext(path)!;
  const access = await authorize(context, "settings:write", true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The station control update is too large.", 413);
  const parsed = KitchenStationPauseInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the station control update and try again.", 422);
  const { expectedRevision, paused } = parsed.data;
  const requestId = context.get("requestId");
  const now = new Date().toISOString();
  try {
    const result = await access.db.batch([
      access.db.prepare(`INSERT INTO preparation_station_controls
        (station, is_synthetic, is_paused, revision, updated_by, last_request_id, updated_at)
        SELECT ?, 1, ?, 1, ?, ?, ? WHERE ? = 0 OR EXISTS (
          SELECT 1 FROM preparation_station_controls
          WHERE station = ? AND is_synthetic = 1 AND revision = ?)
        ON CONFLICT(station, is_synthetic) DO UPDATE SET is_paused = excluded.is_paused,
          revision = preparation_station_controls.revision + 1, updated_by = excluded.updated_by,
          last_request_id = excluded.last_request_id, updated_at = excluded.updated_at
        WHERE preparation_station_controls.revision = ?`)
        .bind(station.key, Number(paused), access.actor.user.id, requestId, now,
          expectedRevision, station.key, expectedRevision, expectedRevision),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'preparation_station', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM preparation_station_controls
          WHERE station = ? AND is_synthetic = 1 AND last_request_id = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, `${station.key}.station.${paused ? "paused" : "resumed"}`,
          station.key, requestId, now, JSON.stringify({ station: station.key, isSynthetic: true, paused, revision: expectedRevision + 1 }),
          station.key, requestId),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The station control changed. Reload and try again.", 409);
    return context.json(KitchenStationPauseResultSchema.parse({ station: station.key, paused, revision: expectedRevision + 1 }));
  } catch {
    return apiFailure(context, "CONFLICT", "The station control could not be committed. Reload and try again.", 409);
  }
}

async function setItemAvailability(context: RequestContext, path: string) {
  const station = stationContext(path)!;
  const access = await authorize(context, station.writeCapability, true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The item availability update is too large.", 413);
  const parsed = KitchenItemAvailabilityInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the item availability update and try again.", 422);
  const { expectedRevision, soldOut } = parsed.data;
  const itemId = context.req.param("itemId");
  const item = await access.db.prepare(`SELECT item.id FROM menu_items item
    JOIN menu_item_revisions revision ON revision.item_id = item.id
      AND revision.revision = item.published_revision AND revision.state = 'published'
    JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = 1
      AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
    WHERE item.id = ? AND item.is_synthetic = 1 AND item.archived_at IS NULL
      AND item.published_revision = revision.revision AND revision.available = 1 AND revision.preparation_station = ?
    LIMIT 1`).bind(itemId, station.key).first<{ id: string }>();
  if (!item) return apiFailure(context, "NOT_FOUND", "The item is not available at this preparation station.", 404);

  const requestId = context.get("requestId");
  const now = new Date().toISOString();
  try {
    const result = await access.db.batch([
      access.db.prepare(`INSERT INTO preparation_item_availability
        (menu_item_id, station, is_synthetic, is_sold_out, revision, updated_by, last_request_id, updated_at)
        SELECT ?, ?, 1, ?, 1, ?, ?, ? WHERE ? = 0 OR EXISTS (
          SELECT 1 FROM preparation_item_availability
          WHERE menu_item_id = ? AND station = ? AND is_synthetic = 1 AND revision = ?)
        ON CONFLICT(menu_item_id, station, is_synthetic) DO UPDATE SET is_sold_out = excluded.is_sold_out,
          revision = preparation_item_availability.revision + 1, updated_by = excluded.updated_by,
          last_request_id = excluded.last_request_id, updated_at = excluded.updated_at
        WHERE preparation_item_availability.revision = ?`)
        .bind(itemId, station.key, Number(soldOut), access.actor.user.id, requestId, now,
          expectedRevision, itemId, station.key, expectedRevision, expectedRevision),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'preparation_item_availability', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM preparation_item_availability
          WHERE menu_item_id = ? AND station = ? AND is_synthetic = 1 AND last_request_id = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, `${station.key}.item.${soldOut ? "sold_out" : "restored"}`,
          itemId, requestId, now, JSON.stringify({ station: station.key, itemId, isSynthetic: true, soldOut, revision: expectedRevision + 1 }),
          itemId, station.key, requestId),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Item availability changed. Reload and try again.", 409);
    return context.json(KitchenItemAvailabilityResultSchema.parse({ id: itemId, soldOut, revision: expectedRevision + 1 }));
  } catch {
    return apiFailure(context, "CONFLICT", "Item availability could not be committed. Reload and try again.", 409);
  }
}

kitchenApi.post("/staff/kitchen/items/:id/transition", (context) => transitionItem(context, "kitchen"));
kitchenApi.post("/staff/beverages/items/:id/transition", (context) => transitionItem(context, "beverages"));

async function transitionItem(context: RequestContext, path: string) {
  const station = stationContext(path)!;
  const access = await authorize(context, station.writeCapability, true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The kitchen update is too large.", 413);
  const parsed = KitchenTransitionInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the kitchen update and try again.", 422, Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "body", [issue.message]])));
  const { expectedRevision, action, reason } = parsed.data;
  const id = context.req.param("id");
  const current = await access.db.prepare(`SELECT id, order_id AS orderId, status, revision FROM order_items
    WHERE id = ? AND is_synthetic = 1 AND preparation_station = ? LIMIT 1`).bind(id, station.key)
    .first<{ id: string; orderId: string; status: string; revision: number }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The food item was not found in the local queue.", 404);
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
      JOIN orders order_row ON order_row.session_id = bill.session_id
      WHERE order_row.id = ? AND bill.is_synthetic = 1 LIMIT 1`).bind(current.orderId).first();
    if (bill) return apiFailure(context, "CONFLICT", "The item is part of a requested bill; ask a manager to resolve the bill before rejecting it.", 409);
  }

  const now = new Date().toISOString();
  try {
    const result = await access.db.batch([
      access.db.prepare(`UPDATE order_items SET status = ?, revision = revision + 1
        WHERE id = ? AND revision = ? AND status = ? AND preparation_station = ? AND is_synthetic = 1`)
        .bind(toStatus, id, expectedRevision, current.status, station.key),
      access.db.prepare(`INSERT INTO order_item_events
        (id, order_item_id, revision, from_status, to_status, actor_id, reason, request_id, occurred_at)
        SELECT ?, id, revision, ?, ?, ?, ?, ?, ? FROM order_items
        WHERE id = ? AND revision = ? AND status = ?
          AND NOT EXISTS (SELECT 1 FROM order_item_events WHERE order_item_id = ? AND revision = ?)`)
        .bind(crypto.randomUUID(), current.status, toStatus, access.actor.user.id, reason ?? null, context.get("requestId"), now,
          id, expectedRevision + 1, toStatus, id, expectedRevision + 1),
      aggregateOrderStatus(access.db, current.orderId),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'order_item', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM order_item_events WHERE order_item_id = ? AND revision = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, `${station.key}.item.transitioned`, id, context.get("requestId"), now,
          JSON.stringify({ from: current.status, to: toStatus, reason: reason ?? null }), id, expectedRevision + 1),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The kitchen item changed. Refresh the queue.", 409);
    return context.json(KitchenTransitionResultSchema.parse({ id, status: toStatus, revision: expectedRevision + 1 }));
  } catch {
    return apiFailure(context, "CONFLICT", "The kitchen update could not be committed. Refresh the queue.", 409);
  }
}

type Access = { db: D1Database; actor: NonNullable<Awaited<ReturnType<typeof getActor>>> };
type PreparationStation = { key: "food" | "beverage"; readCapability: string; writeCapability: string };
type QueueRow = {
  id: string; orderId: string; tableDisplay: string; zoneNames: string; itemName: string; quantity: number;
  specialInstructions: string; takeaway: number; status: "submitted" | "accepted" | "preparing" | "ready";
  revision: number; createdAt: string; preparationStartedAt: string | null;
};
type StationItemRow = { id: string; name: string; publishedSoldOut: number; soldOut: number; revision: number };

async function authorize(context: Parameters<typeof apiFailure>[0], capability: string, mutation = false): Promise<Access | Response> {
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The local kitchen workspace is unavailable.", 404);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "The local kitchen database is unavailable.", 503);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot access the kitchen queue.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The kitchen update could not be verified.", 403);
  return { db: context.env.DB, actor };
}

function stationContext(path: string): PreparationStation | null {
  if (path === "kitchen") return { key: "food", readCapability: "kitchen:read", writeCapability: "kitchen:write" };
  if (path === "beverages") return { key: "beverage", readCapability: "beverage:read", writeCapability: "beverage:write" };
  return null;
}
