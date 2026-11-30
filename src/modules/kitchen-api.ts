import { Hono } from "hono";
import { KitchenQueueSchema, KitchenTransitionInputSchema, KitchenTransitionResultSchema, PreparationStationsSettingsSchema } from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";
import { aggregateOrderStatus } from "./order-state";

export const kitchenApi = new Hono<RequestEnvironment>();

kitchenApi.get("/staff/kitchen/orders", (context) => loadQueue(context, "kitchen"));
kitchenApi.get("/staff/beverages/orders", (context) => loadQueue(context, "beverages"));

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
            AND allocation.operation_id = session.last_operation_id AND table_row.operational_status = 'occupied')
        AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id AND table_row.operational_status <> 'occupied')
      ORDER BY CASE item.status WHEN 'submitted' THEN 0 WHEN 'accepted' THEN 1 WHEN 'preparing' THEN 2 ELSE 3 END,
        item.created_at, item.id LIMIT 200`).bind(station.key).all<QueueRow>();
    return context.json(KitchenQueueSchema.parse({
      items: rows.results.map((row) => ({ ...row, takeaway: Boolean(row.takeaway) })), synthetic: true,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The local kitchen queue is unavailable.", 503);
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
