import { Hono } from "hono";
import { FulfillmentActionInputSchema, FulfillmentActionResultSchema, FulfillmentQueueSchema, MenuOptionChoicesSchema } from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestEnvironment } from "./auth";
import { aggregateOrderStatus } from "./order-state";
import { readBoundedJsonBody } from "./request-body";

export const fulfillmentApi = new Hono<RequestEnvironment>();

fulfillmentApi.get("/staff/fulfillment/orders", async (context) => {
  const access = await authorize(context, "fulfillment:read");
  if (access instanceof Response) return access;
  context.header("Cache-Control", "no-store");
  try {
    const rows = await access.db.prepare(`SELECT item.id, item.item_name_snapshot AS itemName, item.quantity,
        item.special_instructions AS specialInstructions, item.takeaway, item.option_snapshot_json AS optionSnapshotJson,
        item.locale AS locale, item.status,
        state.picked_up_quantity AS pickedUpQuantity, state.delivered_quantity AS deliveredQuantity,
        state.revision, item.created_at AS createdAt,
        COALESCE((SELECT group_concat(table_row.display_id, ' + ') FROM table_allocations allocation
          JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = order_row.session_id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id), '—') AS tableDisplay,
        COALESCE((SELECT group_concat(DISTINCT zone.name_th) FROM table_allocations allocation
          JOIN dining_tables table_row ON table_row.id = allocation.table_id JOIN zones zone ON zone.id = table_row.zone_id
          WHERE allocation.session_id = order_row.session_id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id), '') AS zoneNames
      FROM order_items item JOIN order_item_fulfillment state ON state.order_item_id = item.id
      JOIN orders order_row ON order_row.id = item.order_id
      JOIN dining_sessions session ON session.id = order_row.session_id AND session.status = 'active'
      WHERE item.preparation_station = 'food' AND item.is_synthetic = 1 AND order_row.is_synthetic = 1
        AND item.status IN ('ready', 'delivered') AND state.delivered_quantity < item.quantity
        AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id AND table_row.operational_status IN ('occupied', 'paying', 'paid'))
        AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
            AND allocation.operation_id = session.last_operation_id AND table_row.operational_status NOT IN ('occupied', 'paying', 'paid'))
      ORDER BY item.created_at, item.id LIMIT 200`).all<FulfillmentRow>();
    return context.json(FulfillmentQueueSchema.parse({
      items: rows.results.map(({ optionSnapshotJson, locale, ...row }) => ({ ...row, takeaway: Boolean(row.takeaway),
        optionChoices: MenuOptionChoicesSchema.parse(JSON.parse(optionSnapshotJson)).map(({ id, nameTh, nameEn, addPriceSatang }) => ({
          id, name: locale === "th-TH" ? nameTh : nameEn, addPriceSatang,
        })) })), synthetic: true,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The local fulfillment queue is unavailable.", 503);
  }
});

fulfillmentApi.post("/staff/fulfillment/items/:id/action", async (context) => {
  const access = await authorize(context, "fulfillment:write", true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The fulfillment update is too large.", 413);
  const parsed = FulfillmentActionInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the fulfillment action and try again.", 422, Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "body", [issue.message]])));
  const input = parsed.data;
  const id = context.req.param("id");
  const current = await access.db.prepare(`SELECT item.id, item.order_id AS orderId, item.status AS itemStatus,
      item.revision AS itemRevision, item.quantity, state.revision, state.picked_up_quantity AS pickedUpQuantity,
      state.delivered_quantity AS deliveredQuantity
    FROM order_items item JOIN order_item_fulfillment state ON state.order_item_id = item.id
    JOIN orders order_row ON order_row.id = item.order_id
    JOIN dining_sessions session ON session.id = order_row.session_id AND session.status = 'active'
    WHERE item.id = ? AND item.preparation_station = 'food' AND item.is_synthetic = 1
      AND order_row.is_synthetic = 1 AND item.status IN ('ready', 'delivered')
      AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND table_row.operational_status IN ('occupied', 'paying', 'paid'))
      AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND table_row.operational_status NOT IN ('occupied', 'paying', 'paid'))
    LIMIT 1`).bind(id).first<FulfillmentCurrent>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The ready food item was not found.", 404);
  if (current.revision !== input.expectedRevision) return apiFailure(context, "CONFLICT", "The fulfillment item changed. Refresh the queue.", 409);
  if (input.action !== "report_issue" && current.itemStatus !== "ready") return apiFailure(context, "CONFLICT", "Only ready food can be picked up or delivered.", 409);
  const quantity = input.quantity ?? 0;
  if (input.action === "pickup" && quantity > current.quantity - current.pickedUpQuantity) {
    return apiFailure(context, "UNPROCESSABLE_ENTITY", "Pickup quantity exceeds the remaining undelivered food.", 422);
  }
  if (input.action === "deliver" && quantity > current.pickedUpQuantity - current.deliveredQuantity) {
    return apiFailure(context, "UNPROCESSABLE_ENTITY", "Delivery quantity exceeds the food already picked up.", 422);
  }

  const pickedUpQuantity = current.pickedUpQuantity + (input.action === "pickup" ? quantity : 0);
  const deliveredQuantity = current.deliveredQuantity + (input.action === "deliver" ? quantity : 0);
  const now = new Date().toISOString();
  const nextRevision = current.revision + 1;
  const nextItemStatus = input.action === "deliver" && deliveredQuantity === current.quantity ? "delivered" : current.itemStatus;
  const statements = [
    access.db.prepare(`UPDATE order_item_fulfillment SET picked_up_quantity = ?, delivered_quantity = ?,
        revision = revision + 1, last_action = ?, updated_at = ?
      WHERE order_item_id = ? AND revision = ? AND picked_up_quantity = ? AND delivered_quantity = ?`)
      .bind(pickedUpQuantity, deliveredQuantity, input.action, now, id, input.expectedRevision, current.pickedUpQuantity, current.deliveredQuantity),
    access.db.prepare(`INSERT INTO order_item_fulfillment_events
        (id, order_item_id, revision, action, quantity, issue_code, actor_id, request_id, occurred_at)
      SELECT ?, order_item_id, revision, ?, ?, ?, ?, ?, ? FROM order_item_fulfillment
      WHERE order_item_id = ? AND revision = ? AND last_action = ?`)
      .bind(crypto.randomUUID(), input.action, quantity, input.issueCode ?? null, access.actor.user.id,
        context.get("requestId"), now, id, nextRevision, input.action),
  ];
  if (nextItemStatus === "delivered" && current.itemStatus === "ready") {
    statements.push(access.db.prepare(`UPDATE order_items SET status = 'delivered', revision = revision + 1
      WHERE id = ? AND revision = ? AND status = 'ready'`).bind(id, current.itemRevision));
    statements.push(access.db.prepare(`INSERT INTO order_item_events
        (id, order_item_id, revision, from_status, to_status, actor_id, reason, request_id, occurred_at)
      SELECT ?, id, revision, 'ready', 'delivered', ?, NULL, ?, ? FROM order_items
      WHERE id = ? AND revision = ? AND status = 'delivered'
        AND NOT EXISTS (SELECT 1 FROM order_item_events WHERE order_item_id = ? AND revision = ?)`)
      .bind(crypto.randomUUID(), access.actor.user.id, context.get("requestId"), now, id, current.itemRevision + 1, id, current.itemRevision + 1));
  }
  statements.push(aggregateOrderStatus(access.db, current.orderId));
  statements.push(access.db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, 'food.fulfillment.recorded', 'order_item', ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM order_item_fulfillment_events WHERE order_item_id = ? AND revision = ?)`)
    .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
      JSON.stringify({ action: input.action, quantity, issueCode: input.issueCode ?? null }), id, nextRevision));

  try {
    const result = await access.db.batch(statements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The fulfillment item changed. Refresh the queue.", 409);
    if (nextItemStatus === "delivered" && current.itemStatus === "ready" && result[2]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The food item changed before delivery was recorded.", 409);
    }
    return context.json(FulfillmentActionResultSchema.parse({
      id, action: input.action, pickedUpQuantity, deliveredQuantity,
      revision: nextRevision, itemStatus: nextItemStatus,
    }));
  } catch {
    return apiFailure(context, "CONFLICT", "The fulfillment action could not be committed. Refresh the queue.", 409);
  }
});

type Access = { db: D1Database; actor: NonNullable<Awaited<ReturnType<typeof getActor>>> };
type FulfillmentRow = {
  id: string; itemName: string; quantity: number; specialInstructions: string; takeaway: number;
  optionSnapshotJson: string; locale: "th-TH" | "en"; tableDisplay: string;
  zoneNames: string; status: "ready" | "delivered"; pickedUpQuantity: number; deliveredQuantity: number; revision: number; createdAt: string;
};
type FulfillmentCurrent = {
  id: string; orderId: string; itemStatus: "ready" | "delivered"; itemRevision: number; quantity: number;
  revision: number; pickedUpQuantity: number; deliveredQuantity: number;
};

async function authorize(context: Parameters<typeof apiFailure>[0], capability: string, mutation = false): Promise<Access | Response> {
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The local fulfillment workspace is unavailable.", 404);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "The local fulfillment database is unavailable.", 503);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot access food fulfillment.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The fulfillment update could not be verified.", 403);
  return { db: context.env.DB, actor };
}
