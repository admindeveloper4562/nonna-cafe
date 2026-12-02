import { GuestTableResolutionSchema, QrOrderingSuspensionValueSchema, RestaurantSettingsSchema, type QrOrderingSuspension } from "../../packages/contracts/src";
import { apiFailure, isLocalDevelopment, type RequestContext } from "./auth";

export async function resolveGuestTable(context: RequestContext) {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The table QR is unavailable.", 404);
  if (context.req.header("origin") !== new URL(context.req.url).origin) {
    return apiFailure(context, "CSRF_REJECTED", "The table request could not be verified.", 403);
  }
  const suspension = await readQrOrderingSuspension(context.env.DB);
  if (!suspension) return apiFailure(context, "SERVICE_UNAVAILABLE", "Table ordering configuration is unavailable.", 503);
  if (suspension.suspended) return unavailable(context);

  const locator = context.req.param("locator");
  if (typeof locator !== "string" || !/^[a-f0-9]{48}$/.test(locator)) return unavailable(context);
  const db = context.env.DB;
  const table = await resolveCurrentTable(db, locator);
  if (!table) return unavailable(context);

  const existing = await activeGuestSession(context);
  if (existing?.sessionId === table.sessionId) {
    await db.prepare("UPDATE guest_device_sessions SET last_seen_at = ? WHERE id = ? AND revoked_at IS NULL")
      .bind(new Date().toISOString(), existing.guestDeviceSessionId).run();
    return context.json(resolution(table));
  }

  const deviceLimit = await readDeviceLimit(db);
  if (deviceLimit === null) return apiFailure(context, "SERVICE_UNAVAILABLE", "Table ordering configuration is unavailable.", 503);
  const now = new Date().toISOString();
  const token = randomToken();
  try {
    const result = await db.prepare(`INSERT INTO guest_device_sessions
      (id, session_id, table_id, token_hash, device_limit, created_at, last_seen_at, is_synthetic)
      SELECT ?, ?, ?, ?, ?, ?, ?, 1`).bind(
      crypto.randomUUID(), table.sessionId, table.tableId, await hash(token), deviceLimit, now, now,
    ).run();
    if (result.meta.changes !== 1) return unavailable(context);
  } catch {
    const activeDevices = await db.prepare(`SELECT count(*) AS count FROM guest_device_sessions
      WHERE session_id = ? AND revoked_at IS NULL`).bind(table.sessionId).first<{ count: number }>();
    if ((activeDevices?.count ?? 0) >= deviceLimit) return apiFailure(context, "RATE_LIMITED", "This dining session has reached its device limit. Ask a staff member for help.", 429);
    if (!await resolveCurrentTable(db, locator)) return unavailable(context);
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Table ordering is temporarily unavailable.", 503);
  }

  context.header("Set-Cookie", guestCookie(token, context.req.url));
  return context.json(resolution(table));
}

export async function activeGuestSession(context: RequestContext) {
  if (!isLocalDevelopment(context) || !context.env.DB) return null;
  const token = readGuestCookie(context.req.header("cookie"));
  if (!token) return null;
  const suspension = await readQrOrderingSuspension(context.env.DB);
  if (!suspension || suspension.suspended) return null;
  return context.env.DB.prepare(`SELECT guest.id AS guestDeviceSessionId, guest.session_id AS sessionId,
      guest.is_synthetic AS synthetic
    FROM guest_device_sessions guest
    JOIN dining_sessions session ON session.id = guest.session_id AND session.status = 'active'
      AND session.is_synthetic = 1
    WHERE guest.token_hash = ? AND guest.revoked_at IS NULL AND guest.is_synthetic = 1
      AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND table_row.operational_status = 'occupied')
      AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND table_row.operational_status <> 'occupied')
    LIMIT 1`).bind(await hash(token)).first<{ guestDeviceSessionId: string; sessionId: string; synthetic: number }>();
}

export async function readQrOrderingSuspension(db: D1Database): Promise<QrOrderingSuspension | null> {
  const row = await db.prepare(`SELECT revision, value_json AS valueJson FROM settings_revisions
    WHERE setting_key = 'qr_ordering_emergency' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
    .first<{ revision: number; valueJson: string }>();
  if (!row) return { suspended: false, revision: 0 };
  try {
    const value = QrOrderingSuspensionValueSchema.parse(JSON.parse(row.valueJson));
    return { suspended: value.suspended, revision: row.revision };
  } catch { return null; }
}

async function resolveCurrentTable(db: D1Database, locator: string) {
  return db.prepare(`SELECT table_row.id AS tableId, session.id AS sessionId,
      table_row.display_id AS displayId, zones.name_th AS zoneName
    FROM dining_tables table_row
    JOIN zones ON zones.id = table_row.zone_id AND zones.active = 1 AND zones.is_synthetic = 1
    JOIN table_allocations allocation ON allocation.table_id = table_row.id AND allocation.released_at IS NULL
    JOIN dining_sessions session ON session.id = allocation.session_id AND session.status = 'active'
      AND session.is_synthetic = 1 AND session.last_operation_id = allocation.operation_id
    WHERE table_row.qr_locator = ? AND table_row.is_synthetic = 1 AND table_row.operational_status = 'occupied'
    LIMIT 1`).bind(locator).first<{ tableId: string; sessionId: string; displayId: string; zoneName: string }>();
}

async function readDeviceLimit(db: D1Database): Promise<number | null> {
  const row = await db.prepare(`SELECT value_json AS valueJson FROM settings_revisions
    WHERE setting_key = 'restaurant_profile' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
    .first<{ valueJson: string }>();
  if (!row) return 20;
  try {
    const settings = RestaurantSettingsSchema.safeParse(JSON.parse(row.valueJson));
    return settings.success ? settings.data.orderingDeviceLimit : null;
  } catch { return null; }
}

function resolution(table: { displayId: string; zoneName: string }) {
  return GuestTableResolutionSchema.parse({ table: { displayId: table.displayId, zoneName: table.zoneName }, orderingAvailable: true, synthetic: true });
}

function readGuestCookie(cookie: string | undefined) {
  const prefix = "nonna_guest=";
  const value = cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix))?.slice(prefix.length);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
}

function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hash(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function guestCookie(value: string, requestUrl: string) {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `nonna_guest=${value}; Path=/api/v1/public; HttpOnly; SameSite=Strict${secure}`;
}

function unavailable(context: RequestContext) {
  return apiFailure(context, "NOT_FOUND", "No active table session is available for this QR code.", 404);
}
