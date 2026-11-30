import { Hono } from "hono";
import {
  GuestCurrentOrdersSchema,
  GuestOrderInputSchema,
  GuestOrderReceiptSchema,
} from "../../packages/contracts/src";
import { activeGuestSession } from "./guest-ordering";
import { apiFailure, isLocalDevelopment, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const guestOrdersApi = new Hono<RequestEnvironment>();
const idempotencyKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

guestOrdersApi.post("/public/orders", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The ordering endpoint is unavailable.", 404);
  if (context.req.header("origin") !== new URL(context.req.url).origin) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the order as JSON.", 415);
  const db = context.env.DB;
  if (!db) return apiFailure(context, "SERVICE_UNAVAILABLE", "Local ordering is unavailable.", 503);
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(idempotencyKey)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);

  const body = await readBoundedJsonBody(context.req.raw, 16_384);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The order is too large.", 413);
  if (body.kind !== "valid") return apiFailure(context, "INVALID_REQUEST", "The order is not valid JSON.", 400);
  const parsed = GuestOrderInputSchema.safeParse(body.value);
  if (!parsed.success) {
    const errors = Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "order", [issue.message]]));
    return apiFailure(context, "INVALID_REQUEST", "Check the order details and try again.", 422, errors);
  }
  const input = parsed.data;
  const guest = await activeGuestSession(context);
  if (!guest) return apiFailure(context, "NOT_FOUND", "The occupied table session is no longer available.", 404);
  const requestHash = await digest(JSON.stringify(input));
  const previous = await db.prepare(`SELECT id, request_hash AS requestHash, total_satang AS totalSatang,
      (SELECT count(*) FROM order_items item WHERE item.order_id = orders.id) AS lineCount
    FROM orders WHERE session_id = ? AND idempotency_key = ? LIMIT 1`)
    .bind(guest.sessionId, idempotencyKey).first<OrderRow>();
  if (previous) return replay(context, previous, requestHash);

  const ids = input.items.map(({ itemId }) => itemId);
  const placeholders = ids.map(() => "?").join(",");
  try {
    const menu = await db.prepare(`SELECT item.id, revision.revision, revision.price_satang AS priceSatang,
        revision.preparation_station AS preparationStation, translation.name
      FROM menu_items item
      JOIN menu_item_revisions revision ON revision.item_id = item.id
        AND revision.revision = item.published_revision AND revision.state = 'published'
      JOIN menu_translations translation ON translation.item_id = item.id
        AND translation.revision = revision.revision AND translation.locale = ? AND translation.state = 'published'
      JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = 1
        AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
      WHERE item.id IN (${placeholders}) AND item.is_synthetic = 1 AND item.archived_at IS NULL
        AND item.published_revision = revision.revision AND revision.available = 1 AND revision.sold_out = 0
        AND revision.preparation_station IN ('food', 'beverage')
        AND NOT EXISTS (SELECT 1 FROM preparation_station_controls control
          WHERE control.station = revision.preparation_station AND control.is_synthetic = 1 AND control.is_paused = 1)
        AND NOT EXISTS (SELECT 1 FROM preparation_item_availability availability
          WHERE availability.menu_item_id = item.id AND availability.station = revision.preparation_station
            AND availability.is_synthetic = 1 AND availability.is_sold_out = 1)`)
      .bind(input.locale, ...ids).all<MenuRow>();
    const rows = new Map(menu.results.map((row) => [row.id, row]));
    if (rows.size !== ids.length) return apiFailure(context, "INVALID_REQUEST", "One or more items are unavailable for ordering.", 422);
    const totalSatang = input.items.reduce((total, line) => total + rows.get(line.itemId)!.priceSatang * line.quantity, 0);
    if (!Number.isSafeInteger(totalSatang)) return apiFailure(context, "INVALID_REQUEST", "The order total is outside the supported range.", 422);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const receipt = GuestOrderReceiptSchema.parse({ id, status: "submitted", lineCount: ids.length, totalSatang, currency: "THB", synthetic: true });
    await db.batch([
      db.prepare(`INSERT INTO orders
        (id, session_id, guest_device_session_id, idempotency_key, request_hash, status, revision, total_satang, currency, locale, is_synthetic, created_at)
        VALUES (?, ?, ?, ?, ?, 'building', 0, ?, 'THB', ?, 1, ?)`)
        .bind(id, guest.sessionId, guest.guestDeviceSessionId, idempotencyKey, requestHash, totalSatang, input.locale, now),
      ...input.items.map((line) => {
        const item = rows.get(line.itemId)!;
        return db.prepare(`INSERT INTO order_items
          (id, order_id, menu_item_id, menu_revision, item_name_snapshot, locale, preparation_station,
           unit_price_satang, quantity, line_total_satang, special_instructions, takeaway, is_synthetic, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`)
          .bind(crypto.randomUUID(), id, line.itemId, item.revision, item.name, input.locale, item.preparationStation,
            item.priceSatang, line.quantity, item.priceSatang * line.quantity, line.specialInstructions, Number(line.takeaway), now);
      }),
      db.prepare("UPDATE orders SET status = 'submitted', revision = 1 WHERE id = ? AND status = 'building' AND revision = 0").bind(id),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, NULL, 'guest.order.submitted', 'order', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), id, context.get("requestId"), now, JSON.stringify({ lineCount: ids.length, totalSatang })),
    ]);
    return context.json(receipt, 201);
  } catch (error) {
    const raced = await db.prepare(`SELECT id, request_hash AS requestHash, total_satang AS totalSatang,
        (SELECT count(*) FROM order_items item WHERE item.order_id = orders.id) AS lineCount
      FROM orders WHERE session_id = ? AND idempotency_key = ? LIMIT 1`)
      .bind(guest.sessionId, idempotencyKey).first<OrderRow>();
    if (raced) return replay(context, raced, requestHash);
    if (String(error).includes("preparation_station_unavailable")) {
      return apiFailure(context, "INVALID_REQUEST", "One or more items are no longer available for ordering.", 422);
    }
    return apiFailure(context, "CONFLICT", "The table session or menu changed. Reload and try again.", 409);
  }
});

guestOrdersApi.get("/public/dining/current", async (context) => {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  const guest = await activeGuestSession(context);
  if (!guest || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The occupied table session is no longer available.", 404);
  try {
    const result = await context.env.DB.prepare(`SELECT orders.id AS orderId, orders.created_at AS createdAt,
        item.item_name_snapshot AS name, item.quantity, item.line_total_satang AS lineTotalSatang,
        item.special_instructions AS specialInstructions, item.takeaway
      FROM orders JOIN order_items item ON item.order_id = orders.id
      WHERE orders.session_id = ? AND orders.is_synthetic = 1 AND orders.status NOT IN ('rejected', 'cancelled')
        AND item.status NOT IN ('rejected', 'cancelled', 'corrected')
      ORDER BY orders.created_at, item.created_at, item.id LIMIT 300`)
      .bind(guest.sessionId).all<OrderLineRow>();
    const grouped = new Map<string, { createdAt: string; items: Array<{ name: string; quantity: number; lineTotalSatang: number; specialInstructions: string; takeaway: boolean }>; totalSatang: number }>();
    for (const row of result.results) {
      const order = grouped.get(row.orderId) ?? { createdAt: row.createdAt, items: [], totalSatang: 0 };
      const lineTotalSatang = Number(row.lineTotalSatang);
      order.items.push({ name: row.name, quantity: row.quantity, lineTotalSatang, specialInstructions: row.specialInstructions, takeaway: Boolean(row.takeaway) });
      order.totalSatang += lineTotalSatang;
      grouped.set(row.orderId, order);
    }
    const orders = [...grouped.values()];
    return context.json(GuestCurrentOrdersSchema.parse({
      orders, totalSatang: orders.reduce((total, order) => total + order.totalSatang, 0), currency: "THB", synthetic: true,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The current order summary is unavailable.", 503);
  }
});

type MenuRow = { id: string; revision: number; priceSatang: number; preparationStation: "food" | "beverage"; name: string };
type OrderRow = { id: string; requestHash: string; totalSatang: number; lineCount: number };
type OrderLineRow = { orderId: string; createdAt: string; name: string; quantity: number; lineTotalSatang: number; specialInstructions: string; takeaway: number };

function replay(context: Parameters<typeof apiFailure>[0], order: OrderRow, requestHash: string) {
  if (order.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was already used for a different order.", 409);
  return context.json(GuestOrderReceiptSchema.parse({
    id: order.id, status: "submitted", lineCount: order.lineCount, totalSatang: order.totalSatang, currency: "THB", synthetic: true,
  }));
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
