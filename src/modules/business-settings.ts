import { Hono } from "hono";
import {
  AdminRestaurantSettingsSchema,
  PublicRestaurantSettingsSchema,
  RestaurantSettingsDraftInputSchema,
  RestaurantSettingsSchema,
  RestaurantSettingsWorkflowInputSchema,
  type RestaurantSettings,
} from "../../packages/contracts/src";
import { apiFailure, getActor, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";

export const businessSettingsApi = new Hono<RequestEnvironment>();

businessSettingsApi.get("/public/restaurant-settings", async (context) => {
  if (context.env.APP_ENV !== "development" || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const locale = context.req.query("locale") ?? "th";
  if (locale !== "th" && locale !== "en") return apiFailure(context, "INVALID_REQUEST", "Choose Thai or English.", 400);
  const row = await context.env.DB.prepare(`SELECT revision, value_json AS valueJson FROM settings_revisions
    WHERE setting_key = 'restaurant_profile' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
    .first<{ revision: number; valueJson: string }>();
  if (!row) return apiFailure(context, "NOT_FOUND", "Restaurant details have not been published.", 404);
  const settings = parseSettings(row.valueJson);
  if (!settings) return apiFailure(context, "SERVICE_UNAVAILABLE", "Published restaurant details are unavailable.", 503);
  context.header("Cache-Control", "no-store");
  context.header("X-Robots-Tag", "noindex, nofollow");
  return context.json(PublicRestaurantSettingsSchema.parse({
    revision: row.revision,
    locale,
    displayName: locale === "th" ? settings.displayNameTh : settings.displayNameEn,
    phone: settings.phone, email: settings.email,
    address: locale === "th" ? settings.addressTh : settings.addressEn,
    directionsUrl: settings.directionsUrl,
    openingHours: settings.openingHours,
    socialLinks: settings.socialLinks,
    synthetic: true,
  }));
});

businessSettingsApi.get("/admin/restaurant-settings", async (context) => {
  const actor = await owner(context);
  if (actor instanceof Response) return actor;
  const [current, latest] = await Promise.all([
    context.env.DB!.prepare(`SELECT revision, value_json AS valueJson FROM settings_revisions
      WHERE setting_key = 'restaurant_profile' AND state = 'published' ORDER BY revision DESC LIMIT 1`).first<{ revision: number; valueJson: string }>(),
    context.env.DB!.prepare(`SELECT revision, state, value_json AS valueJson FROM settings_revisions
      WHERE setting_key = 'restaurant_profile' ORDER BY revision DESC LIMIT 1`).first<{ revision: number; state: "draft" | "approved" | "published" | "archived"; valueJson: string }>(),
  ]);
  const currentSettings = current ? parseSettings(current.valueJson) : null;
  const latestSettings = latest ? parseSettings(latest.valueJson) : null;
  if ((current && !currentSettings) || (latest && !latestSettings)) return apiFailure(context, "SERVICE_UNAVAILABLE", "Restaurant settings are unavailable.", 503);
  const max = await context.env.DB!.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'restaurant_profile'").first<{ revision: number | null }>();
  context.header("Cache-Control", "no-store");
  return context.json(AdminRestaurantSettingsSchema.parse({
    current: currentSettings && current ? { revision: current.revision, settings: currentSettings } : null,
    latest: latestSettings && latest ? { revision: latest.revision, state: latest.state, settings: latestSettings } : null,
    latestRevision: max?.revision ?? 0,
  }));
});

businessSettingsApi.post("/admin/restaurant-settings/drafts", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the settings draft.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsDraftInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the restaurant settings and opening hours.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "settings", [issue.message]])));
  const latest = await context.env.DB!.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'restaurant_profile'").first<{ revision: number | null }>();
  const currentRevision = latest?.revision ?? 0;
  if (currentRevision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "Settings changed. Reload them before saving.", 409);
  const revision = currentRevision + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
        VALUES (?, 'restaurant_profile', ?, ?, 'draft', ?, ?)`)
        .bind(id, revision, JSON.stringify(parsed.data.settings), actor.user.id, now),
      audit(context, actor.user.id, "settings.restaurant.drafted", revision, "draft", now),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Settings changed. Reload them before saving.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Settings changed. Reload them before saving.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision, state: "draft" }, 201);
});

businessSettingsApi.post("/admin/restaurant-settings/:revision/:action", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const revision = Number(context.req.param("revision"));
  const action = context.req.param("action");
  if (!Number.isSafeInteger(revision) || revision < 1 || !["approve", "publish"].includes(action)) return apiFailure(context, "INVALID_REQUEST", "The settings action is invalid.", 400);
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the settings workflow request.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "The settings revision is invalid.", 422);
  const state = action === "approve" ? "approved" : "published";
  const previousState = action === "approve" ? "draft" : "approved";
  const now = new Date().toISOString();
  if (action === "publish") {
    const row = await context.env.DB!.prepare(`SELECT value_json AS valueJson FROM settings_revisions
      WHERE setting_key = 'restaurant_profile' AND revision = ? AND state = 'approved'`).bind(revision).first<{ valueJson: string }>();
    const settings = row && parseSettings(row.valueJson);
    if (!settings) return apiFailure(context, "CONFLICT", "Only a valid approved settings revision can be published.", 409);
    if (settings.emailNotificationsEnabled || settings.lineNotificationsEnabled) return apiFailure(context, "FORBIDDEN", "Email and LINE delivery are not authorized in this development milestone.", 403);
  }
  const statements = [context.env.DB!.prepare(`UPDATE settings_revisions SET state = ?, published_at = ?
    WHERE setting_key = 'restaurant_profile' AND revision = ? AND state = ? AND revision = ?`)
    .bind(state, action === "publish" ? now : null, revision, previousState, parsed.data.expectedRevision)];
  if (action === "publish") statements.push(context.env.DB!.prepare(`UPDATE settings_revisions SET state = 'archived'
    WHERE setting_key = 'restaurant_profile' AND state = 'published' AND revision <> ? AND EXISTS
      (SELECT 1 FROM settings_revisions WHERE setting_key = 'restaurant_profile' AND revision = ? AND state = 'published')`)
    .bind(revision, revision));
  statements.push(audit(context, actor.user.id, `settings.restaurant.${state}`, revision, state, now));
  try {
    const result = await context.env.DB!.batch(statements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Settings changed or cannot make that transition.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Settings changed or cannot make that transition.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ revision, state });
});

async function owner(context: RequestContext, mutation = false) {
  if (context.env.APP_ENV !== "development" || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local administration workspace.", 401);
  if (actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner role can manage restaurant settings.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

function parseSettings(json: string): RestaurantSettings | null {
  try { return RestaurantSettingsSchema.parse(JSON.parse(json)); }
  catch { return null; }
}

function audit(context: RequestContext, actorId: string, action: string, revision: number, state: string, now: string) {
  return context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'setting', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM settings_revisions WHERE setting_key = 'restaurant_profile' AND revision = ? AND state = ?)`)
    .bind(crypto.randomUUID(), actorId, action, String(revision), context.get("requestId"), now, JSON.stringify({ revision }), revision, state);
}

async function readJson(request: Request): Promise<{ kind: "valid"; value: unknown } | { kind: "invalid" } | { kind: "large" }> {
  const reader = request.body?.getReader();
  if (!reader) return { kind: "invalid" };
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16_384) { await reader.cancel(); return { kind: "large" }; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return { kind: "valid", value: JSON.parse(new TextDecoder().decode(bytes)) as unknown }; }
  catch { return { kind: "invalid" }; }
}
