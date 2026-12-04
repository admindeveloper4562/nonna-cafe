import { GuestTableResolutionSchema, QrOrderingSuspensionValueSchema, RestaurantSettingsSchema, type QrOrderingSuspension } from "../../packages/contracts/src";
import { apiFailure, isLocalDevelopment, type RequestContext } from "./auth";
import { isolatedTestOperationAuthorized, productionOperationAuthorized, protectedAuthRuntimeEnabled } from "../runtime/environment-policy";

export type GuestOrderingScope = "synthetic" | "actual";

export function guestOrderingScope(context: RequestContext): GuestOrderingScope | null {
  const env = context.env as Env & { PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED?: string };
  const appEnvironment = String(env.APP_ENV);
  const actualEnabled = appEnvironment === "production"
    ? productionOperationAuthorized(env)
    : appEnvironment === "test" ? isolatedTestOperationAuthorized(env)
      : appEnvironment === "staging" && protectedAuthRuntimeEnabled(env);
  if (actualEnabled && String(env.PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED) === "true") {
    return "actual";
  }
  if (isLocalDevelopment(context)) return "synthetic";
  return null;
}

export async function resolveGuestTable(context: RequestContext) {
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  const scope = guestOrderingScope(context);
  if (!scope || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The table QR is unavailable.", 404);
  if (context.req.header("origin") !== new URL(context.req.url).origin) {
    return apiFailure(context, "CSRF_REJECTED", "The table request could not be verified.", 403);
  }
  const synthetic = scope === "synthetic";
  const suspension = await readQrOrderingSuspension(context.env.DB, synthetic);
  if (!suspension) return apiFailure(context, "SERVICE_UNAVAILABLE", "Table ordering configuration is unavailable.", 503);
  if (suspension.suspended) return unavailable(context);

  const locator = context.req.param("locator");
  if (typeof locator !== "string" || !/^[a-f0-9]{48}$/.test(locator)) return unavailable(context);
  const db = context.env.DB;
  const table = await resolveCurrentTable(db, locator, synthetic);
  if (!table) return unavailable(context);

  const existing = await activeGuestSession(context, scope);
  if (existing?.sessionId === table.sessionId) {
    await db.prepare("UPDATE guest_device_sessions SET last_seen_at = ? WHERE id = ? AND revoked_at IS NULL")
      .bind(new Date().toISOString(), existing.guestDeviceSessionId).run();
    return context.json(resolution(table));
  }

  const deviceLimit = await readDeviceLimit(db, synthetic);
  if (deviceLimit === null) return apiFailure(context, "SERVICE_UNAVAILABLE", "Table ordering configuration is unavailable.", 503);
  const now = new Date().toISOString();
  const token = randomToken();
  try {
    const result = await db.prepare(`INSERT INTO guest_device_sessions
      (id, session_id, table_id, token_hash, device_limit, created_at, last_seen_at, is_synthetic)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(
      crypto.randomUUID(), table.sessionId, table.tableId, await hash(token), deviceLimit, now, now, Number(synthetic),
    ).run();
    if (result.meta.changes !== 1) return unavailable(context);
  } catch {
    const activeDevices = await db.prepare(`SELECT count(*) AS count FROM guest_device_sessions
      WHERE session_id = ? AND revoked_at IS NULL AND is_synthetic = ?`).bind(table.sessionId, Number(synthetic)).first<{ count: number }>();
    if ((activeDevices?.count ?? 0) >= deviceLimit) return apiFailure(context, "RATE_LIMITED", "This dining session has reached its device limit. Ask a staff member for help.", 429);
    if (!await resolveCurrentTable(db, locator, synthetic)) return unavailable(context);
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Table ordering is temporarily unavailable.", 503);
  }

  context.header("Set-Cookie", guestCookie(token, context.req.url));
  return context.json(resolution(table));
}

export async function activeGuestSession(context: RequestContext, requestedScope: GuestOrderingScope = "synthetic") {
  if (guestOrderingScope(context) !== requestedScope || !context.env.DB) return null;
  if (requestedScope === "actual" && !sameOriginRead(context)) return null;
  const token = readGuestCookie(context.req.header("cookie"));
  if (!token) return null;
  const synthetic = requestedScope === "synthetic";
  const suspension = await readQrOrderingSuspension(context.env.DB, synthetic);
  if (!suspension || suspension.suspended) return null;
  const actualDayGuard = synthetic ? "" : "AND EXISTS (SELECT 1 FROM actual_service_days WHERE status = 'open')";
  return context.env.DB.prepare(`SELECT guest.id AS guestDeviceSessionId, guest.session_id AS sessionId,
      guest.is_synthetic AS synthetic
    FROM guest_device_sessions guest
    JOIN dining_sessions session ON session.id = guest.session_id AND session.status = 'active'
      AND session.is_synthetic = ?
    WHERE guest.token_hash = ? AND guest.revoked_at IS NULL AND guest.is_synthetic = ?
      AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND allocation.is_synthetic = ?
          AND table_row.is_synthetic = ? AND table_row.operational_status = 'occupied')
      AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND allocation.is_synthetic = ?
          AND table_row.is_synthetic = ? AND table_row.operational_status <> 'occupied')
      ${actualDayGuard}
    LIMIT 1`).bind(Number(synthetic), await hash(token), Number(synthetic), Number(synthetic), Number(synthetic), Number(synthetic), Number(synthetic))
    .first<{ guestDeviceSessionId: string; sessionId: string; synthetic: number }>();
}

export async function readQrOrderingSuspension(db: D1Database, synthetic = true): Promise<QrOrderingSuspension | null> {
  const row = synthetic
    ? await db.prepare(`SELECT revision, value_json AS valueJson FROM settings_revisions
        WHERE setting_key = 'qr_ordering_emergency' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
      .first<{ revision: number; valueJson: string }>()
    : await db.prepare(`SELECT revision.revision, revision.value_json AS valueJson FROM settings_revisions revision
        JOIN users author ON author.id = revision.author_id AND author.is_synthetic = 0
        WHERE revision.setting_key = 'qr_ordering_emergency' AND revision.state = 'published'
        ORDER BY revision.revision DESC LIMIT 1`).first<{ revision: number; valueJson: string }>();
  if (!row) return synthetic ? { suspended: false, revision: 0 } : null;
  try {
    const value = QrOrderingSuspensionValueSchema.parse(JSON.parse(row.valueJson));
    return { suspended: value.suspended, revision: row.revision };
  } catch { return null; }
}

async function resolveCurrentTable(db: D1Database, locator: string, synthetic = true) {
  const actualDayGuard = synthetic ? "" : "AND EXISTS (SELECT 1 FROM actual_service_days WHERE status = 'open')";
  return db.prepare(`SELECT table_row.id AS tableId, session.id AS sessionId,
      table_row.display_id AS displayId, zones.name_th AS zoneName, table_row.is_synthetic AS synthetic
    FROM dining_tables table_row
    JOIN zones ON zones.id = table_row.zone_id AND zones.active = 1 AND zones.is_synthetic = ?
    JOIN table_allocations allocation ON allocation.table_id = table_row.id AND allocation.released_at IS NULL
      AND allocation.is_synthetic = ?
    JOIN dining_sessions session ON session.id = allocation.session_id AND session.status = 'active'
      AND session.is_synthetic = ? AND session.last_operation_id = allocation.operation_id
    WHERE table_row.qr_locator = ? AND table_row.is_synthetic = ? AND table_row.operational_status = 'occupied'
      ${actualDayGuard}
      AND NOT EXISTS (SELECT 1 FROM table_allocations mixed WHERE mixed.session_id = session.id
        AND mixed.released_at IS NULL AND mixed.is_synthetic = ?
        AND EXISTS (SELECT 1 FROM dining_tables other_table WHERE other_table.id = mixed.table_id
          AND other_table.is_synthetic = ? AND other_table.operational_status <> 'occupied'))
    LIMIT 1`).bind(Number(synthetic), Number(synthetic), Number(synthetic), locator,
      Number(synthetic), Number(synthetic), Number(synthetic))
    .first<{ tableId: string; sessionId: string; displayId: string; zoneName: string; synthetic: number }>();
}

async function readDeviceLimit(db: D1Database, synthetic = true): Promise<number | null> {
  const row = synthetic
    ? await db.prepare(`SELECT value_json AS valueJson FROM settings_revisions
        WHERE setting_key = 'restaurant_profile' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
      .first<{ valueJson: string }>()
    : await db.prepare(`SELECT revision.value_json AS valueJson FROM settings_revisions revision
        JOIN users author ON author.id = revision.author_id AND author.is_synthetic = 0
        WHERE revision.setting_key = 'restaurant_profile' AND revision.state = 'published'
        ORDER BY revision.revision DESC LIMIT 1`).first<{ valueJson: string }>();
  if (!row) return synthetic ? 20 : null;
  try {
    const value: unknown = JSON.parse(row.valueJson);
    if (!synthetic && (!value || typeof value !== "object" || !("orderingDeviceLimit" in value)
      || !Number.isInteger(value.orderingDeviceLimit))) return null;
    const settings = RestaurantSettingsSchema.safeParse(value);
    return settings.success ? settings.data.orderingDeviceLimit : null;
  } catch { return null; }
}

function resolution(table: { displayId: string; zoneName: string; synthetic: number }) {
  return GuestTableResolutionSchema.parse({ table: { displayId: table.displayId, zoneName: table.zoneName }, orderingAvailable: true, synthetic: Boolean(table.synthetic) });
}

function sameOriginRead(context: RequestContext) {
  const requestOrigin = new URL(context.req.url).origin;
  const origin = context.req.header("origin");
  if (origin) return origin === requestOrigin;
  if (context.req.header("x-nonna-guest-request") === "same-origin") return true;
  if (context.req.header("sec-fetch-site") === "same-origin") return true;
  const referer = context.req.header("referer");
  if (!referer) return false;
  try { return new URL(referer).origin === requestOrigin; }
  catch { return false; }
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
