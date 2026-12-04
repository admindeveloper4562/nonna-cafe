import { Hono } from "hono";
import {
  GuestOrderCancelInputSchema,
  GuestOrderEditInputSchema,
  GuestCurrentOrdersSchema,
  GuestOrderInputSchema,
  GuestOrderReceiptSchema,
  GUEST_ORDER_BODY_MAX_BYTES,
  MenuOptionChoicesSchema,
  ManagerOrderCorrectionInputSchema,
  ManagerOrderCorrectionContextSchema,
  OrderChangeResultSchema,
  type MenuOptionChoice,
  type GuestOrderInput,
} from "../../packages/contracts/src";
import { z } from "zod";
import { activeGuestSession, guestOrderingScope, guestOrderingSuspended, type GuestOrderingScope } from "./guest-ordering";
import { apiFailure, getActor, getProtectedActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const guestOrdersApi = new Hono<RequestEnvironment>();
const idempotencyKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const protectedActualOrderReceiptSchema = GuestOrderReceiptSchema.extend({ synthetic: z.literal(false) });

guestOrdersApi.post("/public/orders", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  const scope = guestOrderingScope(context);
  if (!scope) return apiFailure(context, "NOT_FOUND", "The ordering endpoint is unavailable.", 404);
  if (context.req.header("origin") !== new URL(context.req.url).origin) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the order as JSON.", 415);
  const db = context.env.DB;
  if (!db) return apiFailure(context, "SERVICE_UNAVAILABLE", "Local ordering is unavailable.", 503);
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(idempotencyKey)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);

  const body = await readBoundedJsonBody(context.req.raw, GUEST_ORDER_BODY_MAX_BYTES);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The order is too large.", 413);
  if (body.kind !== "valid") return apiFailure(context, "INVALID_REQUEST", "The order is not valid JSON.", 400);
  const parsed = GuestOrderInputSchema.safeParse(body.value);
  if (!parsed.success) {
    const errors = Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "order", [issue.message]]));
    return apiFailure(context, "INVALID_REQUEST", "Check the order details and try again.", 422, errors);
  }
  const input = parsed.data;
  const guest = await activeGuestSession(context, scope);
  if (!guest) return apiFailure(context, "NOT_FOUND", "The occupied table session is no longer available.", 404);
  if (await guestOrderingSuspended(db, scope === "synthetic")) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Table ordering is temporarily unavailable.", 503);
  }
  return submitOrder(context, guest.sessionId, input, idempotencyKey, {
    entrySource: "guest", guestDeviceSessionId: guest.guestDeviceSessionId, enteredBy: null,
  }, scope === "actual" ? "protected_actual" : "synthetic");
});

guestOrdersApi.post("/staff/dining-sessions/:sessionId/orders", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The staff ordering endpoint is unavailable.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to enter an order.", 401);
  if (!hasCapability(actor, "dining:write")) return apiFailure(context, "FORBIDDEN", "This account cannot enter orders for a table.", 403);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the order as JSON.", 415);
  }
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(idempotencyKey)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, GUEST_ORDER_BODY_MAX_BYTES);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The order is too large.", 413);
  if (body.kind !== "valid") return apiFailure(context, "INVALID_REQUEST", "The order is not valid JSON.", 400);
  const parsed = GuestOrderInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the order details and try again.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "order", [issue.message]])));

  const sessionId = context.req.param("sessionId");
  const activeSession = await context.env.DB.prepare(`SELECT 1 AS active FROM dining_sessions session
    WHERE session.id = ? AND session.status = 'active' AND session.is_synthetic = 1
      AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND table_row.operational_status = 'occupied')
      AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND table_row.operational_status <> 'occupied')`)
    .bind(sessionId).first<{ active: number }>();
  if (!activeSession) return apiFailure(context, "NOT_FOUND", "The occupied table session is no longer available.", 404);
  return submitInternalOrder(context, sessionId, parsed.data, idempotencyKey, {
    entrySource: "staff", enteredBy: actor.user.id,
  });
});

guestOrdersApi.post("/protected/staff/dining-sessions/:sessionId/orders", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  const enabled = String((context.env as Env & { PROTECTED_STAFF_ORDERING_ENABLED?: string }).PROTECTED_STAFF_ORDERING_ENABLED) === "true";
  const actor = await getProtectedActor(context, enabled, "dining:write", true);
  if (actor instanceof Response) return actor;
  const db = context.env.DB;
  if (!db) return apiFailure(context, "SERVICE_UNAVAILABLE", "Staff ordering is unavailable.", 503);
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
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the order as JSON.", 415);
  }
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(idempotencyKey)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, GUEST_ORDER_BODY_MAX_BYTES);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The order is too large.", 413);
  if (body.kind !== "valid") return apiFailure(context, "INVALID_REQUEST", "The order is not valid JSON.", 400);
  const parsed = GuestOrderInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the order details and try again.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "order", [issue.message]])));

  const sessionId = context.req.param("sessionId");
  const activeSession = await db.prepare(`SELECT 1 AS active FROM dining_sessions session
    WHERE session.id = ? AND session.status = 'active' AND session.is_synthetic = 0
      AND EXISTS (SELECT 1 FROM table_allocations allocation
        JOIN dining_tables table_row ON table_row.id = allocation.table_id AND table_row.is_synthetic = 0
        JOIN zones zone ON zone.id = table_row.zone_id AND zone.is_synthetic = 0
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND allocation.is_synthetic = 0
          AND table_row.operational_status = 'occupied')
      AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND allocation.is_synthetic = 0
          AND table_row.operational_status <> 'occupied')`)
    .bind(sessionId).first<{ active: number }>();
  if (!activeSession) return apiFailure(context, "NOT_FOUND", "The occupied table session is no longer available.", 404);
  return submitInternalOrder(context, sessionId, parsed.data, idempotencyKey, {
    entrySource: "staff", enteredBy: actor.user.id,
  }, "protected_actual");
});

export type InternalOrderOrigin =
  | { entrySource: "staff"; enteredBy: string }
  | { entrySource: "event_preorder"; enteredBy: string; privateEventId: string;
      expectedEventRevision: number; expectedPreorderRevision: number;
      expectedPreorderStatus: "pending_conversion" | "requires_review";
      expectedMenuRevisions: Array<{ itemId: string; revision: number }>;
      acceptCurrentMenu: boolean };
export type InternalOrderExecutionScope = "synthetic" | "protected_actual";
type OrderOrigin =
  | { entrySource: "guest"; guestDeviceSessionId: string; enteredBy: null }
  | (InternalOrderOrigin & { guestDeviceSessionId: null });

export type InternalOrderInput = Omit<GuestOrderInput, "items"> & {
  items: Array<GuestOrderInput["items"][number] & { locale?: "th-TH" | "en" }>;
};

export function submitInternalOrder(
  context: RequestContext,
  sessionId: string,
  input: InternalOrderInput,
  idempotencyKey: string,
  origin: InternalOrderOrigin,
  executionScope: InternalOrderExecutionScope = "synthetic",
) {
  if (executionScope === "protected_actual" && origin.entrySource !== "staff") {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  return submitOrder(context, sessionId, input, idempotencyKey, { ...origin, guestDeviceSessionId: null }, executionScope);
}

async function submitOrder(
  context: RequestContext,
  sessionId: string,
  input: InternalOrderInput,
  idempotencyKey: string,
  origin: OrderOrigin,
  executionScope: InternalOrderExecutionScope = "synthetic",
) {
  const db = context.env.DB;
  if (!db) return apiFailure(context, "SERVICE_UNAVAILABLE", "Local ordering is unavailable.", 503);
  if (executionScope === "protected_actual" && origin.entrySource !== "staff" && origin.entrySource !== "guest") {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  if (executionScope === "protected_actual" && origin.entrySource === "guest"
    && (!origin.guestDeviceSessionId || origin.enteredBy !== null)) {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  const synthetic = executionScope === "synthetic";
  if (!synthetic && origin.entrySource === "guest") {
    const openServiceDay = await db.prepare("SELECT 1 AS open FROM actual_service_days WHERE status = 'open' LIMIT 1")
      .first<{ open: number }>();
    if (!openServiceDay) return apiFailure(context, "CONFLICT", "The actual service day is not open for table orders.", 409);
  }
  const orderLocale = origin.entrySource === "event_preorder" ? input.items[0]?.locale ?? input.locale : input.locale;
  const lineLocales = new Map(input.items.map((line) => [line.itemId, line.locale ?? orderLocale]));
  const parsedInput = GuestOrderInputSchema.safeParse({
    locale: orderLocale,
    items: input.items.map(({ itemId, quantity, specialInstructions, takeaway, optionChoiceIds }) =>
      ({ itemId, quantity, specialInstructions, takeaway, optionChoiceIds })),
  });
  if (!parsedInput.success) return apiFailure(context, "INVALID_REQUEST", "Check the order details and try again.", 422,
    Object.fromEntries(parsedInput.error.issues.map((issue) => [issue.path.join(".") || "order", [issue.message]])));
  const orderInput: InternalOrderInput = {
    ...parsedInput.data,
    items: parsedInput.data.items.map((line) => ({ ...line, locale: lineLocales.get(line.itemId) ?? orderLocale })),
  };
  const requestHash = await digest(origin.entrySource === "guest"
    ? JSON.stringify(parsedInput.data) : JSON.stringify({ entrySource: origin.entrySource,
      ...(executionScope === "protected_actual" ? { executionScope } : {}),
      ...(origin.entrySource === "event_preorder" ? { privateEventId: origin.privateEventId,
        expectedPreorderRevision: origin.expectedPreorderRevision,
        expectedPreorderStatus: origin.expectedPreorderStatus, expectedMenuRevisions: origin.expectedMenuRevisions } : {}),
      input: orderInput }));
  const previous = await db.prepare(`SELECT id, request_hash AS requestHash, total_satang AS totalSatang,
      (SELECT count(*) FROM order_items item WHERE item.order_id = orders.id
        AND item.is_synthetic = orders.is_synthetic) AS lineCount
    FROM orders WHERE session_id = ? AND idempotency_key = ? AND is_synthetic = ? LIMIT 1`)
    .bind(sessionId, idempotencyKey, Number(synthetic)).first<OrderRow>();
  if (previous) return replay(context, previous, requestHash, synthetic);

  const ids = orderInput.items.map(({ itemId }) => itemId);
  const itemLocalePairs = orderInput.items.map(() => "(item.id = ? AND translation.locale = ?)").join(" OR ");
  try {
    const menu = await db.prepare(`SELECT item.id, revision.revision, revision.price_satang AS priceSatang,
        revision.option_choices_json AS optionChoicesJson,
        revision.preparation_station AS preparationStation, translation.name
      FROM menu_items item
      JOIN menu_item_revisions revision ON revision.item_id = item.id
        AND revision.revision = item.published_revision AND revision.state = 'published'
      JOIN menu_translations translation ON translation.item_id = item.id
        AND translation.revision = revision.revision AND translation.state = 'published'
      JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = ?
        AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
      WHERE (${itemLocalePairs}) AND item.is_synthetic = ? AND item.archived_at IS NULL
        AND item.published_revision = revision.revision AND revision.available = 1 AND revision.sold_out = 0
        AND revision.preparation_station IN ('food', 'beverage')
        AND NOT EXISTS (SELECT 1 FROM preparation_station_controls control
          WHERE control.station = revision.preparation_station AND control.is_synthetic = ? AND control.is_paused = 1)
        AND NOT EXISTS (SELECT 1 FROM preparation_item_availability availability
          WHERE availability.menu_item_id = item.id AND availability.station = revision.preparation_station
            AND availability.is_synthetic = ? AND availability.is_sold_out = 1)`)
      .bind(Number(synthetic), ...orderInput.items.flatMap((line) => [line.itemId, line.locale ?? orderLocale]),
        Number(synthetic), Number(synthetic), Number(synthetic)).all<MenuRowRecord>();
    const rows = decodeMenuRows(menu.results);
    if (rows.size !== ids.length) return apiFailure(context, "INVALID_REQUEST", "One or more items are unavailable for ordering.", 422);
    const pricedLines = priceOrderItems(orderInput.items, rows);
    if (!pricedLines) return apiFailure(context, "INVALID_REQUEST", "One or more menu options are no longer available.", 422);
    if (origin.entrySource === "event_preorder") {
      const expectedMenu = new Map(origin.expectedMenuRevisions.map((line) => [line.itemId, line.revision]));
      if (expectedMenu.size !== pricedLines.length || pricedLines.some(({ input: line, menuItem }) => expectedMenu.get(line.itemId) !== menuItem.revision)) {
        return apiFailure(context, "CONFLICT", "The published menu changed. Review the preorder again before conversion.", 409);
      }
    }
    const totalSatang = pricedLines.reduce((total, line) => total + line.unitPriceSatang * line.input.quantity, 0);
    if (!Number.isSafeInteger(totalSatang)) return apiFailure(context, "INVALID_REQUEST", "The order total is outside the supported range.", 422);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const receiptInput = { id, status: "submitted" as const, lineCount: ids.length, totalSatang, currency: "THB" as const, synthetic };
    const receipt = synthetic ? GuestOrderReceiptSchema.parse(receiptInput) : protectedActualOrderReceiptSchema.parse(receiptInput);
    const auditAction = origin.entrySource === "guest" ? "guest.order.submitted"
      : origin.entrySource === "staff" ? "staff.order.submitted" : "event_preorder.order.submitted";
    const eventColumns = origin.entrySource === "event_preorder" ? ", private_event_id" : "";
    const eventValues = origin.entrySource === "event_preorder" ? ", ?" : "";
    const eventBindings = origin.entrySource === "event_preorder" ? [origin.privateEventId] : [];
    const statements = [
      db.prepare(`INSERT INTO orders
        (id, session_id, guest_device_session_id, entry_source, entered_by${eventColumns}, idempotency_key, request_hash,
         status, revision, total_satang, currency, locale, is_synthetic, created_at)
        VALUES (?, ?, ?, ?, ?${eventValues}, ?, ?, 'building', 0, ?, 'THB', ?, ?, ?)`)
        .bind(id, sessionId, origin.guestDeviceSessionId, origin.entrySource, origin.enteredBy,
          ...eventBindings, idempotencyKey, requestHash, totalSatang, orderLocale, Number(synthetic), now),
      ...pricedLines.map(({ input: line, menuItem: item, optionChoices, unitPriceSatang }) => {
        return db.prepare(`INSERT INTO order_items
          (id, order_id, menu_item_id, menu_revision, item_name_snapshot, locale, preparation_station,
           unit_price_satang, quantity, line_total_satang, special_instructions, takeaway, option_snapshot_json, is_synthetic, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(crypto.randomUUID(), id, line.itemId, item.revision, item.name, line.locale ?? orderLocale, item.preparationStation,
            unitPriceSatang, line.quantity, unitPriceSatang * line.quantity, line.specialInstructions, Number(line.takeaway), JSON.stringify(optionChoices), Number(synthetic), now);
      }),
      db.prepare("UPDATE orders SET status = 'submitted', revision = 1 WHERE id = ? AND is_synthetic = ? AND status = 'building' AND revision = 0")
        .bind(id, Number(synthetic)),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, ?, ?, 'order', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), origin.enteredBy, auditAction, id, context.get("requestId"), now,
          JSON.stringify({ lineCount: ids.length, totalSatang, entrySource: origin.entrySource,
            ...(origin.entrySource === "event_preorder" ? { privateEventId: origin.privateEventId } : {}) })),
    ];
    if (origin.entrySource === "event_preorder") {
      const reviewedAt = origin.acceptCurrentMenu ? now : null;
      statements.push(db.prepare(`UPDATE private_events SET preorder_order_id = ?, preorder_converted_by = ?,
          preorder_converted_at = ?, preorder_reviewed_by = ?, preorder_reviewed_at = ?,
          preorder_status = CASE WHEN revision = ? AND status = 'arrived' AND dining_session_id = ?
            AND preorder_status = ? AND preorder_revision = ? AND preorder_order_id IS NULL
            THEN 'converted' ELSE 'conversion_conflict' END,
          revision = revision + 1, updated_at = ? WHERE id = ?`)
        .bind(id, origin.enteredBy, now, reviewedAt ? origin.enteredBy : null, reviewedAt,
          origin.expectedEventRevision, sessionId, origin.expectedPreorderStatus, origin.expectedPreorderRevision,
          now, origin.privateEventId));
      statements.push(db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'private_event.preorders.converted', 'private_event', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM private_events WHERE id = ? AND preorder_status = 'converted' AND preorder_order_id = ?)`)
        .bind(crypto.randomUUID(), origin.enteredBy, origin.privateEventId, context.get("requestId"), now,
          JSON.stringify({ preorderRevision: origin.expectedPreorderRevision, orderId: id, totalSatang,
            acceptedCurrentMenu: origin.acceptCurrentMenu }), origin.privateEventId, id));
    }
    await db.batch(statements);
    return context.json(receipt, 201);
  } catch (error) {
    const raced = await db.prepare(`SELECT id, request_hash AS requestHash, total_satang AS totalSatang,
        (SELECT count(*) FROM order_items item WHERE item.order_id = orders.id
          AND item.is_synthetic = orders.is_synthetic) AS lineCount
      FROM orders WHERE session_id = ? AND idempotency_key = ? AND is_synthetic = ? LIMIT 1`)
      .bind(sessionId, idempotencyKey, Number(synthetic)).first<OrderRow>();
    if (raced) return replay(context, raced, requestHash, synthetic);
    if (String(error).includes("preparation_station_unavailable")) {
      return apiFailure(context, "INVALID_REQUEST", "One or more items are no longer available for ordering.", 422);
    }
    if (executionScope === "protected_actual" && String(error).includes("actual_service_day_required")) {
      const message = origin.entrySource === "staff"
        ? "Open the actual service day before taking staff orders."
        : "Open the actual service day before accepting table orders.";
      return apiFailure(context, "CONFLICT", message, 409);
    }
    return apiFailure(context, "CONFLICT", "The table session or menu changed. Reload and try again.", 409);
  }
}

guestOrdersApi.get("/public/dining/current", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  const scope = guestOrderingScope(context);
  const guest = scope ? await activeGuestSession(context, scope) : null;
  if (!guest || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The occupied table session is no longer available.", 404);
  const synthetic = scope === "synthetic";
  try {
    const result = await context.env.DB.prepare(`SELECT orders.id AS orderId, orders.created_at AS createdAt,
        orders.revision, CASE WHEN orders.status IN ('submitted', 'accepted')
          AND EXISTS (SELECT 1 FROM order_items active_item WHERE active_item.order_id = orders.id
            AND active_item.is_synthetic = orders.is_synthetic AND active_item.status IN ('submitted', 'accepted'))
          AND NOT EXISTS (SELECT 1 FROM order_items started_item WHERE started_item.order_id = orders.id
            AND started_item.is_synthetic = orders.is_synthetic AND started_item.status IN ('preparing', 'ready', 'delivered'))
          THEN 1 ELSE 0 END AS canChange,
        item.menu_item_id AS menuItemId, item.item_name_snapshot AS name, item.quantity, item.line_total_satang AS lineTotalSatang,
        item.special_instructions AS specialInstructions, item.takeaway,
        item.option_snapshot_json AS optionSnapshotJson, item.locale AS locale
      FROM orders JOIN order_items item ON item.order_id = orders.id
      WHERE orders.session_id = ? AND orders.entry_source = 'guest' AND orders.is_synthetic = ? AND orders.status NOT IN ('rejected', 'cancelled')
        AND item.is_synthetic = orders.is_synthetic AND item.status NOT IN ('rejected', 'cancelled', 'corrected')
      ORDER BY orders.created_at, item.created_at, item.id LIMIT 300`)
      .bind(guest.sessionId, Number(synthetic)).all<OrderLineRow>();
    const grouped = new Map<string, { orderId: string; revision: number; canChange: boolean; createdAt: string;
      items: Array<{ menuItemId: string; name: string; quantity: number; lineTotalSatang: number; specialInstructions: string; takeaway: boolean; optionChoices: Array<{ id: string; name: string; addPriceSatang: number }> }>;
      totalSatang: number }>();
    for (const row of result.results) {
      const order = grouped.get(row.orderId) ?? { orderId: row.orderId, revision: row.revision,
        canChange: Boolean(row.canChange), createdAt: row.createdAt, items: [], totalSatang: 0 };
      const lineTotalSatang = Number(row.lineTotalSatang);
      order.items.push({ menuItemId: row.menuItemId, name: row.name, quantity: row.quantity, lineTotalSatang,
        specialInstructions: row.specialInstructions, takeaway: Boolean(row.takeaway),
        optionChoices: localizedOptions(row.optionSnapshotJson, row.locale) });
      order.totalSatang += lineTotalSatang;
      grouped.set(row.orderId, order);
    }
    const orders = [...grouped.values()];
    return context.json(GuestCurrentOrdersSchema.parse({
      orders, totalSatang: orders.reduce((total, order) => total + order.totalSatang, 0), currency: "THB", synthetic,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The current order summary is unavailable.", 503);
  }
});

guestOrdersApi.post("/public/orders/:orderId/edit", async (context) => {
  const access = await customerOrderAccess(context);
  if (access instanceof Response) return access;
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, GUEST_ORDER_BODY_MAX_BYTES);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the order changes and try again.", body.kind === "too-large" ? 413 : 400);
  const parsed = GuestOrderEditInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the order changes and try again.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "order", [issue.message]])));
  return changeCustomerOrder(context, access.db, context.req.param("orderId"), access.sessionId,
    parsed.data.expectedRevision, parsed.data.items, "customer_edit", key, access.scope);
});

guestOrdersApi.post("/public/orders/:orderId/cancel", async (context) => {
  const access = await customerOrderAccess(context);
  if (access instanceof Response) return access;
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the cancellation request and try again.", body.kind === "too-large" ? 413 : 400);
  const parsed = GuestOrderCancelInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Reload the shared order before cancelling it.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "order", [issue.message]])));
  return cancelCustomerOrder(context, access.db, context.req.param("orderId"), access.sessionId,
    parsed.data.expectedRevision, key, access.scope);
});

guestOrdersApi.get("/staff/orders/:orderId/correction-context", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The local order correction workspace is unavailable.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (actor.user.role !== "manager" || !hasCapability(actor, "kitchen:write")) {
    return apiFailure(context, "FORBIDDEN", "Only a manager can review an order correction.", 403);
  }

  const orderId = context.req.param("orderId");
  const source = await getOrderForChange(context.env.DB, orderId, null);
  if (!source) return apiFailure(context, "NOT_FOUND", "The order is not available.", 404);
  const eligibility = await checkOrderChange(context.env.DB, source, source.revision, "manager_correction");
  if (eligibility) return apiFailure(context, "CONFLICT", eligibility, 409);
  const lines = await context.env.DB.prepare(`SELECT menu_item_id AS itemId, item_name_snapshot AS name, locale,
      quantity, unit_price_satang AS unitPriceSatang, line_total_satang AS lineTotalSatang,
      special_instructions AS specialInstructions, takeaway, status, option_snapshot_json AS optionSnapshotJson
    FROM order_items WHERE order_id = ? AND is_synthetic = 1
      AND status IN ('submitted', 'accepted', 'preparing', 'ready', 'delivered')
    ORDER BY created_at, id LIMIT 30`).bind(source.id).all<CorrectionLineRow>();
  const items = lines.results.map(({ optionSnapshotJson, locale, ...line }) => ({ ...line, takeaway: Boolean(line.takeaway),
    optionChoices: localizedOptions(optionSnapshotJson, locale) }));
  const totalSatang = items.reduce((total, line) => total + line.lineTotalSatang, 0);
  if (!Number.isSafeInteger(totalSatang)) return apiFailure(context, "SERVICE_UNAVAILABLE", "The order total could not be verified.", 503);
  try {
    context.header("Cache-Control", "no-store");
    return context.json(ManagerOrderCorrectionContextSchema.parse({
      orderId: source.id, revision: source.revision, status: source.status, locale: source.locale,
      items, totalSatang, currency: "THB", synthetic: true,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The order correction context could not be verified.", 503);
  }
});

guestOrdersApi.post("/staff/orders/:orderId/correction", async (context) => {
  context.header("Cache-Control", "no-store");
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The local order correction workspace is unavailable.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (actor.user.role !== "manager" || !hasCapability(actor, "kitchen:write")) {
    return apiFailure(context, "FORBIDDEN", "Only a manager can approve an order correction.", 403);
  }
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, GUEST_ORDER_BODY_MAX_BYTES);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the manager correction and try again.", body.kind === "too-large" ? 413 : 400);
  const parsed = ManagerOrderCorrectionInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the manager correction and reason.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "order", [issue.message]])));
  return replaceOrder(context, context.env.DB, context.req.param("orderId"), null,
    parsed.data.expectedRevision, parsed.data.items, "manager_correction", key, parsed.data.reason, actor.user.id);
});

async function customerOrderAccess(context: RequestContext) {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  const scope = guestOrderingScope(context);
  if (!scope || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The ordering endpoint is unavailable.", 404);
  if (context.req.header("origin") !== new URL(context.req.url).origin) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the order change as JSON.", 415);
  }
  const guest = await activeGuestSession(context, scope);
  if (!guest) return apiFailure(context, "NOT_FOUND", "The occupied table session is no longer available.", 404);
  return { db: context.env.DB, sessionId: guest.sessionId, guestDeviceSessionId: guest.guestDeviceSessionId, scope };
}

async function changeCustomerOrder(
  context: RequestContext, db: D1Database, orderId: string, sessionId: string, expectedRevision: number,
  items: Array<{ itemId: string; quantity: number; specialInstructions: string; takeaway: boolean; optionChoiceIds: string[] }>, action: "customer_edit", key: string,
  scope: GuestOrderingScope,
) {
  const requestHash = await digest(JSON.stringify({ action, expectedRevision, items }));
  const synthetic = scope === "synthetic";
  const source = await getOrderForChange(db, orderId, sessionId, synthetic);
  if (!source) return apiFailure(context, "NOT_FOUND", "The shared order is not available in this table session.", 404);
  const replay = await replayOrderChange(context, db, source, key, requestHash);
  if (replay) return replay;
  const eligibility = await checkOrderChange(db, source, expectedRevision, "customer_edit");
  if (eligibility) return apiFailure(context, "CONFLICT", eligibility, 409);
  return replaceOrder(context, db, orderId, sessionId, expectedRevision, items, action, key, null, null, requestHash, synthetic);
}

async function cancelCustomerOrder(
  context: RequestContext, db: D1Database, orderId: string, sessionId: string, expectedRevision: number, key: string, scope: GuestOrderingScope,
) {
  const synthetic = scope === "synthetic";
  const requestHash = await digest(JSON.stringify({ action: "customer_cancel", expectedRevision }));
  const source = await getOrderForChange(db, orderId, sessionId, synthetic);
  if (!source) return apiFailure(context, "NOT_FOUND", "The shared order is not available in this table session.", 404);
  const replay = await replayOrderChange(context, db, source, key, requestHash);
  if (replay) return replay;
  const eligibility = await checkOrderChange(db, source, expectedRevision, "customer_cancel");
  if (eligibility) return apiFailure(context, "CONFLICT", eligibility, 409);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO order_change_history
        (id, source_order_id, replacement_order_id, session_id, action, result_status,
         expected_revision, result_revision, previous_total_satang, result_total_satang,
         idempotency_key, request_hash, reason, actor_id, request_id, created_at)
        SELECT ?, order_row.id, NULL, order_row.session_id, 'customer_cancel', 'cancelled',
          ?, ?, order_row.total_satang, 0, ?, ?, NULL, NULL, ?, ?
        FROM orders order_row
        WHERE order_row.id = ? AND order_row.session_id = ? AND order_row.is_synthetic = ?
          AND order_row.revision = ? AND order_row.status IN ('submitted', 'accepted')
          AND NOT EXISTS (SELECT 1 FROM bills WHERE session_id = order_row.session_id AND is_synthetic = order_row.is_synthetic)
          AND EXISTS (SELECT 1 FROM order_items WHERE order_id = order_row.id AND is_synthetic = order_row.is_synthetic AND status IN ('submitted', 'accepted'))
          AND NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = order_row.id AND is_synthetic = order_row.is_synthetic AND status IN ('preparing', 'ready', 'delivered'))`)
        .bind(id, expectedRevision, expectedRevision + 1, key, requestHash, context.get("requestId"), now,
          source.id, source.sessionId, Number(synthetic), expectedRevision),
      db.prepare(`UPDATE order_items SET status = 'cancelled', revision = revision + 1
        WHERE order_id = ? AND is_synthetic = ? AND status IN ('submitted', 'accepted')
          AND EXISTS (SELECT 1 FROM order_change_history WHERE id = ?)`)
        .bind(source.id, Number(synthetic), id),
      db.prepare(`UPDATE orders SET status = 'cancelled', revision = revision + 1
        WHERE id = ? AND is_synthetic = ? AND revision = ? AND status IN ('submitted', 'accepted')
          AND EXISTS (SELECT 1 FROM order_change_history WHERE id = ?)`)
        .bind(source.id, Number(synthetic), expectedRevision, id),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, NULL, 'guest.order.cancelled', 'order', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM order_change_history WHERE id = ?)`)
        .bind(crypto.randomUUID(), source.id, context.get("requestId"), now,
          JSON.stringify({ revision: expectedRevision + 1, previousTotalSatang: source.totalSatang }), id),
    ]);
    if (result[0]?.meta.changes !== 1) {
      const raced = await replayOrderChange(context, db, source, key, requestHash);
      return raced ?? apiFailure(context, "CONFLICT", "The order changed. Refresh the shared summary before cancelling.", 409);
    }
  } catch {
    const raced = await replayOrderChange(context, db, source, key, requestHash);
    return raced ?? apiFailure(context, "CONFLICT", "The order changed. Refresh the shared summary before cancelling.", 409);
  }
  return context.json(OrderChangeResultSchema.parse({
    id, orderId: source.id, replacementOrderId: null, operation: "cancelled", status: "cancelled",
    revision: expectedRevision + 1, totalSatang: 0, currency: "THB", synthetic, created: true,
  }), 201);
}

async function replaceOrder(
  context: RequestContext, db: D1Database, orderId: string, sessionId: string | null, expectedRevision: number,
  items: Array<{ itemId: string; quantity: number; specialInstructions: string; takeaway: boolean; optionChoiceIds: string[] }>,
  action: "customer_edit" | "manager_correction", key: string, reason: string | null, actorId: string | null,
  suppliedHash?: string, synthetic = true,
) {
  const requestHash = suppliedHash ?? await digest(JSON.stringify({ action, expectedRevision, items, reason }));
  const source = await getOrderForChange(db, orderId, sessionId, synthetic);
  if (!source) return apiFailure(context, "NOT_FOUND", "The shared order is not available.", 404);
  const replay = await replayOrderChange(context, db, source, key, requestHash);
  if (replay) return replay;
  const eligibility = await checkOrderChange(db, source, expectedRevision, action);
  if (eligibility) return apiFailure(context, "CONFLICT", eligibility, 409);
  const privateEventId = source.entrySource === "event_preorder"
    ? (await db.prepare("SELECT private_event_id AS privateEventId FROM orders WHERE id = ?")
      .bind(source.id).first<{ privateEventId: string | null }>())?.privateEventId ?? null
    : null;
  if (source.entrySource === "event_preorder" && !privateEventId) {
    return apiFailure(context, "CONFLICT", "The event order link is unavailable; ask an owner to review it.", 409);
  }

  const previousLocales = await db.prepare(`SELECT menu_item_id AS itemId, locale FROM order_items
    WHERE order_id = ? AND is_synthetic = ?`).bind(source.id, Number(synthetic)).all<{ itemId: string; locale: "th-TH" | "en" }>();
  const localeByItemId = new Map(previousLocales.results.map((line) => [line.itemId, line.locale]));
  const ids = items.map(({ itemId }) => itemId);
  const menuLocalePairs = items.map(() => "(item.id = ? AND translation.locale = ?)").join(" OR ");
  const menu = await db.prepare(`SELECT item.id, revision.revision, revision.price_satang AS priceSatang,
      revision.option_choices_json AS optionChoicesJson,
      revision.preparation_station AS preparationStation, translation.name
    FROM menu_items item
    JOIN menu_item_revisions revision ON revision.item_id = item.id
      AND revision.revision = item.published_revision AND revision.state = 'published'
    JOIN menu_translations translation ON translation.item_id = item.id
      AND translation.revision = revision.revision AND translation.state = 'published'
    JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = ?
      AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
    WHERE (${menuLocalePairs}) AND item.is_synthetic = ? AND item.archived_at IS NULL
      AND item.published_revision = revision.revision AND revision.available = 1 AND revision.sold_out = 0
      AND revision.preparation_station IN ('food', 'beverage')
      AND NOT EXISTS (SELECT 1 FROM preparation_station_controls control
        WHERE control.station = revision.preparation_station AND control.is_synthetic = ? AND control.is_paused = 1)
      AND NOT EXISTS (SELECT 1 FROM preparation_item_availability availability
        WHERE availability.menu_item_id = item.id AND availability.station = revision.preparation_station
          AND availability.is_synthetic = ? AND availability.is_sold_out = 1)`)
    .bind(Number(synthetic), ...items.flatMap((line) => [line.itemId, localeByItemId.get(line.itemId) ?? source.locale]),
      Number(synthetic), Number(synthetic), Number(synthetic)).all<MenuRowRecord>();
  const rows = decodeMenuRows(menu.results);
  if (rows.size !== ids.length) return apiFailure(context, "INVALID_REQUEST", "One or more replacement items are unavailable.", 422);
  const pricedLines = priceOrderItems(items, rows);
  if (!pricedLines) return apiFailure(context, "INVALID_REQUEST", "One or more menu options are no longer available.", 422);
  const totalSatang = pricedLines.reduce((total, line) => total + line.unitPriceSatang * line.input.quantity, 0);
  if (!Number.isSafeInteger(totalSatang)) return apiFailure(context, "INVALID_REQUEST", "The replacement total is outside the supported range.", 422);

  const replacementId = crypto.randomUUID();
  const changeId = crypto.randomUUID();
  const now = new Date().toISOString();
  const resultStatus = action === "manager_correction" ? "corrected" : "cancelled";
  const sourceStatuses = action === "manager_correction"
    ? "'submitted', 'accepted', 'preparing', 'partially_ready', 'ready', 'delivered'"
    : "'submitted', 'accepted'";
  const itemEligibility = action === "manager_correction"
    ? "EXISTS (SELECT 1 FROM order_items WHERE order_id = source.id AND is_synthetic = source.is_synthetic AND status IN ('preparing', 'ready', 'delivered'))"
    : `EXISTS (SELECT 1 FROM order_items WHERE order_id = source.id AND is_synthetic = source.is_synthetic AND status IN ('submitted', 'accepted'))
       AND NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = source.id AND is_synthetic = source.is_synthetic AND status IN ('preparing', 'ready', 'delivered'))`;
  const eventColumns = source.entrySource === "event_preorder" ? ", private_event_id" : "";
  const eventSelection = source.entrySource === "event_preorder" ? ", source.private_event_id" : "";
  const statements = [db.prepare(`INSERT INTO orders
      (id, session_id, guest_device_session_id, entry_source, entered_by${eventColumns}, idempotency_key, request_hash, status, revision,
       total_satang, currency, locale, is_synthetic, created_at)
      SELECT ?, source.session_id, source.guest_device_session_id, source.entry_source, source.entered_by${eventSelection}, ?, ?, 'building', 0, ?, 'THB', ?, source.is_synthetic, ?
      FROM orders source
      WHERE source.id = ? AND source.session_id = ? AND source.is_synthetic = ?
        AND source.revision = ? AND source.status IN (${sourceStatuses})
        AND NOT EXISTS (SELECT 1 FROM bills WHERE session_id = source.session_id AND is_synthetic = source.is_synthetic)
        AND ${itemEligibility}
      RETURNING id`)
    .bind(replacementId, key, requestHash, totalSatang, source.locale, now,
      source.id, source.sessionId, Number(synthetic), expectedRevision)];
  for (const { input: line, menuItem: row, optionChoices, unitPriceSatang } of pricedLines) {
    statements.push(db.prepare(`INSERT INTO order_items
      (id, order_id, menu_item_id, menu_revision, item_name_snapshot, locale, preparation_station,
       unit_price_satang, quantity, line_total_satang, special_instructions, takeaway, option_snapshot_json, is_synthetic, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM orders WHERE id = ? AND request_hash = ?)`)
      .bind(crypto.randomUUID(), replacementId, row.id, row.revision, row.name, localeByItemId.get(line.itemId) ?? source.locale, row.preparationStation,
        unitPriceSatang, line.quantity, unitPriceSatang * line.quantity, line.specialInstructions, Number(line.takeaway),
        JSON.stringify(optionChoices), Number(synthetic), now, replacementId, requestHash));
  }
  statements.push(
    db.prepare("UPDATE orders SET status = 'submitted', revision = 1 WHERE id = ? AND is_synthetic = ? AND status = 'building' AND revision = 0 AND request_hash = ?")
      .bind(replacementId, Number(synthetic), requestHash),
    db.prepare(`INSERT INTO order_change_history
      (id, source_order_id, replacement_order_id, session_id, action, result_status,
       expected_revision, result_revision, previous_total_satang, result_total_satang,
       idempotency_key, request_hash, reason, actor_id, request_id, created_at)
      SELECT ?, source.id, replacement.id, source.session_id, ?, ?, ?, ?, source.total_satang, ?, ?, ?, ?, ?, ?, ?
      FROM orders source JOIN orders replacement ON replacement.id = ? AND replacement.session_id = source.session_id
        AND replacement.is_synthetic = source.is_synthetic
      WHERE source.id = ? AND source.session_id = ? AND source.is_synthetic = ?
        AND source.revision = ? AND source.status IN (${sourceStatuses})
        AND NOT EXISTS (SELECT 1 FROM bills WHERE session_id = source.session_id AND is_synthetic = source.is_synthetic)
        AND ${itemEligibility}`)
      .bind(changeId, action, resultStatus, expectedRevision, expectedRevision + 1, totalSatang,
        key, requestHash, reason, actorId, context.get("requestId"), now,
        replacementId, source.id, source.sessionId, Number(synthetic), expectedRevision),
    db.prepare(`UPDATE order_items SET status = ?, revision = revision + 1
      WHERE order_id = ? AND is_synthetic = ? AND status IN (${action === "manager_correction"
        ? "'submitted', 'accepted', 'preparing', 'ready', 'delivered'" : "'submitted', 'accepted'"})
        AND EXISTS (SELECT 1 FROM order_change_history WHERE id = ?)`)
      .bind(resultStatus, source.id, Number(synthetic), changeId),
    db.prepare(`UPDATE orders SET status = ?, revision = revision + 1
      WHERE id = ? AND is_synthetic = ? AND revision = ? AND status IN (${action === "manager_correction"
        ? "'submitted', 'accepted', 'preparing', 'partially_ready', 'ready', 'delivered'" : "'submitted', 'accepted'"})
        AND EXISTS (SELECT 1 FROM order_change_history WHERE id = ?)`)
      .bind(resultStatus, source.id, Number(synthetic), expectedRevision, changeId),
    db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, ?, 'order', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM order_change_history WHERE id = ?)`)
      .bind(crypto.randomUUID(), actorId, action === "manager_correction" ? "manager.order.corrected" : "guest.order.edited",
        source.id, context.get("requestId"), now,
        JSON.stringify({ replacementOrderId: replacementId, revision: expectedRevision + 1, totalSatang, reason }), changeId),
  );
  try {
    const result = await db.batch<{ id: string }>(statements);
    if (result[0]?.results[0]?.id !== replacementId) {
      const raced = await replayOrderChange(context, db, source, key, requestHash);
      return raced ?? apiFailure(context, "CONFLICT", "The order changed or a replacement item became unavailable. Refresh and try again.", 409);
    }
  }
  catch {
    const raced = await replayOrderChange(context, db, source, key, requestHash);
    return raced ?? apiFailure(context, "CONFLICT", "The order changed or a replacement item became unavailable. Refresh and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(OrderChangeResultSchema.parse({
    id: changeId, orderId: source.id, replacementOrderId: replacementId,
    operation: action === "manager_correction" ? "corrected" : "edited", status: resultStatus,
    revision: expectedRevision + 1, totalSatang, currency: "THB", synthetic, created: true,
  }), 201);
}

async function getOrderForChange(db: D1Database, orderId: string, sessionId: string | null, synthetic = true) {
  const whereSession = sessionId !== null ? "AND session_id = ? AND entry_source = 'guest'" : "";
  return db.prepare(`SELECT id, session_id AS sessionId, guest_device_session_id AS guestDeviceSessionId,
      entry_source AS entrySource, entered_by AS enteredBy, status, revision, total_satang AS totalSatang, locale,
      is_synthetic AS isSynthetic
    FROM orders WHERE id = ? AND is_synthetic = ? ${whereSession} LIMIT 1`)
    .bind(...(sessionId !== null ? [orderId, Number(synthetic), sessionId] : [orderId, Number(synthetic)]))
    .first<OrderChangeSourceRow>();
}

async function checkOrderChange(
  db: D1Database, source: OrderChangeSourceRow, expectedRevision: number, action: "customer_edit" | "customer_cancel" | "manager_correction",
) {
  if (action !== "manager_correction" && source.entrySource !== "guest") return "Only guest-entered orders can be changed from the table QR.";
  if (source.revision !== expectedRevision) return "The order changed. Refresh the shared summary and try again.";
  const bill = await db.prepare("SELECT 1 AS present FROM bills WHERE session_id = ? AND is_synthetic = ? LIMIT 1")
    .bind(source.sessionId, source.isSynthetic).first();
  if (bill) return "This order is part of a requested bill and cannot be changed.";
  const items = await db.prepare("SELECT status FROM order_items WHERE order_id = ? AND is_synthetic = ?")
    .bind(source.id, source.isSynthetic).all<{ status: string }>();
  const statuses = items.results.map(({ status }) => status);
  if (action === "manager_correction") {
    if (!statuses.some((status) => ["preparing", "ready", "delivered"].includes(status))) {
      return "A manager correction is available only after preparation has started.";
    }
    if (!["submitted", "accepted", "preparing", "partially_ready", "ready", "delivered"].includes(source.status)) {
      return "The order is no longer eligible for correction.";
    }
    return null;
  }
  if (!["submitted", "accepted"].includes(source.status)
    || !statuses.some((status) => ["submitted", "accepted"].includes(status))
    || statuses.some((status) => ["preparing", "ready", "delivered"].includes(status))) {
    return "Preparation has started. Ask a manager to correct this order.";
  }
  return null;
}

async function replayOrderChange(context: RequestContext, db: D1Database, source: OrderChangeSourceRow, key: string, requestHash: string) {
  const prior = await db.prepare(`SELECT id, replacement_order_id AS replacementOrderId, action,
      result_status AS resultStatus, result_revision AS revision, result_total_satang AS totalSatang,
      request_hash AS requestHash FROM order_change_history WHERE source_order_id = ? AND idempotency_key = ? LIMIT 1`)
    .bind(source.id, key).first<OrderChangeRow>();
  if (!prior) return null;
  if (prior.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was used for a different order change.", 409);
  return context.json(orderChangeResult(source.id, prior, false, Boolean(source.isSynthetic)));
}

function orderChangeResult(orderId: string, row: OrderChangeRow, created: boolean, synthetic: boolean) {
  return OrderChangeResultSchema.parse({
    id: row.id, orderId, replacementOrderId: row.replacementOrderId,
    operation: row.action === "customer_edit" ? "edited" : row.action === "customer_cancel" ? "cancelled" : "corrected",
    status: row.resultStatus, revision: row.revision, totalSatang: row.totalSatang,
    currency: "THB", synthetic, created,
  });
}

type MenuRow = { id: string; revision: number; priceSatang: number; preparationStation: "food" | "beverage"; name: string; optionChoices: MenuOptionChoice[] };
type MenuRowRecord = Omit<MenuRow, "optionChoices"> & { optionChoicesJson: string };
type OrderItemInput = GuestOrderInput["items"][number] & { locale?: "th-TH" | "en" };
type PricedOrderItem = { input: OrderItemInput; menuItem: MenuRow; optionChoices: MenuOptionChoice[]; unitPriceSatang: number };
type OrderRow = { id: string; requestHash: string; totalSatang: number; lineCount: number };
type OrderLineRow = {
  orderId: string; createdAt: string; revision: number; status: string; canChange: number; menuItemId: string;
  name: string; quantity: number; lineTotalSatang: number; specialInstructions: string; takeaway: number;
  optionSnapshotJson: string; locale: "th-TH" | "en";
};
type CorrectionLineRow = {
  itemId: string; name: string; quantity: number; unitPriceSatang: number; lineTotalSatang: number;
  locale: "th-TH" | "en";
  specialInstructions: string; takeaway: number; status: "submitted" | "accepted" | "preparing" | "ready" | "delivered";
  optionSnapshotJson: string;
};
type OrderChangeSourceRow = {
  id: string; sessionId: string; guestDeviceSessionId: string | null; entrySource: "guest" | "staff" | "event_preorder";
  enteredBy: string | null; status: string; revision: number; totalSatang: number; locale: "th-TH" | "en"; isSynthetic: number;
};
type OrderChangeRow = {
  id: string; replacementOrderId: string | null; action: "customer_edit" | "customer_cancel" | "manager_correction";
  resultStatus: "cancelled" | "corrected"; revision: number; totalSatang: number; requestHash: string;
};

function decodeMenuRows(records: MenuRowRecord[]) {
  return new Map(records.map(({ optionChoicesJson, ...row }) => [row.id, {
    ...row, optionChoices: MenuOptionChoicesSchema.parse(JSON.parse(optionChoicesJson)),
  }]));
}

function priceOrderItems(items: OrderItemInput[], rows: Map<string, MenuRow>): PricedOrderItem[] | null {
  const priced: PricedOrderItem[] = [];
  for (const input of items) {
    const menuItem = rows.get(input.itemId);
    if (!menuItem) return null;
    const available = new Map(menuItem.optionChoices.map((choice) => [choice.id, choice]));
    const optionChoices = input.optionChoiceIds.map((id) => available.get(id));
    if (optionChoices.some((choice) => !choice)) return null;
    const selected = optionChoices as MenuOptionChoice[];
    const unitPriceSatang = menuItem.priceSatang + selected.reduce((sum, choice) => sum + choice.addPriceSatang, 0);
    if (!Number.isSafeInteger(unitPriceSatang)) return null;
    priced.push({ input, menuItem, optionChoices: selected, unitPriceSatang });
  }
  return priced;
}

function localizedOptions(snapshot: string, locale: "th-TH" | "en") {
  return MenuOptionChoicesSchema.parse(JSON.parse(snapshot)).map(({ id, nameTh, nameEn, addPriceSatang }) => ({
    id, name: locale === "th-TH" ? nameTh : nameEn, addPriceSatang,
  }));
}

function replay(context: Parameters<typeof apiFailure>[0], order: OrderRow, requestHash: string, synthetic = true) {
  if (order.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was already used for a different order.", 409);
  const receipt = { id: order.id, status: "submitted" as const, lineCount: order.lineCount,
    totalSatang: order.totalSatang, currency: "THB" as const, synthetic };
  return context.json(synthetic ? GuestOrderReceiptSchema.parse(receipt) : protectedActualOrderReceiptSchema.parse(receipt));
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
