import { Hono } from "hono";
import {
  AdminConfigurationReadinessSchema,
  AdminPreparationStationsSchema,
  AdminRestaurantSettingsSchema,
  AdminSettingsPatchInputSchema,
  QrOrderingSuspensionInputSchema,
  QrOrderingSuspensionSchema,
  PrivateEventDepositPolicySchema,
  AdminSettingsPatchResultSchema,
  PublicRestaurantSettingsSchema,
  PreparationStationsDraftInputSchema,
  PreparationStationsVerificationResultSchema,
  PreparationStationsSettingsSchema,
  ReservationPolicySchema,
  RestaurantSettingsDraftInputSchema,
  RestaurantSettingsVerificationResultSchema,
  RestaurantSettingsSchema,
  RestaurantSettingsWorkflowInputSchema,
  type AdminConfigurationReadiness,
  type PreparationStationsSettings,
  type RestaurantSettings,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readQrOrderingSuspension } from "./guest-ordering";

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
    icePolicy: settings.icePolicy,
    takeawayPackagingPolicy: settings.takeawayPackagingPolicy,
    synthetic: true,
  }));
});

businessSettingsApi.get("/admin/restaurant-settings", async (context) => adminSettings(context, true));

businessSettingsApi.get("/admin/settings", async (context) => adminSettings(context));

businessSettingsApi.get("/admin/qr-ordering-suspension", async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await settingsActor(context, "settings:read");
  if (actor instanceof Response) return actor;
  const suspension = await readQrOrderingSuspension(context.env.DB!);
  if (!suspension) return apiFailure(context, "SERVICE_UNAVAILABLE", "QR ordering safety status is unavailable.", 503);
  return context.json(QrOrderingSuspensionSchema.parse(suspension));
});

businessSettingsApi.patch("/admin/qr-ordering-suspension", async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await settingsActor(context, "settings:write", true);
  if (actor instanceof Response) return actor;
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the QR ordering safety update.", body.kind === "large" ? 413 : 400);
  const parsed = QrOrderingSuspensionInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the QR ordering safety update.", 422);
  const db = context.env.DB!;
  const current = await readQrOrderingSuspension(db);
  if (!current) return apiFailure(context, "SERVICE_UNAVAILABLE", "QR ordering safety status is unavailable.", 503);
  if (parsed.data.expectedRevision !== current.revision) return apiFailure(context, "CONFLICT", "QR ordering safety status changed. Reload it before continuing.", 409);
  if (parsed.data.suspended === current.suspended) return context.json(QrOrderingSuspensionSchema.parse(current));

  const id = crypto.randomUUID();
  const revision = current.revision + 1;
  const now = new Date().toISOString();
  try {
    const results = await db.batch<{ id: string; revision: number }>([
      db.prepare(`INSERT INTO settings_revisions
        (id, setting_key, revision, value_json, state, author_id, created_at, published_at)
        SELECT ?, 'qr_ordering_emergency', ?, ?, 'published', ?, ?, ?
        WHERE COALESCE((SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'qr_ordering_emergency'), 0) = ?
        RETURNING id, revision`)
        .bind(id, revision, JSON.stringify({ suspended: parsed.data.suspended }), actor.user.id, now, now, current.revision),
      db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'setting', 'qr_ordering_emergency', ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM settings_revisions WHERE id = ? AND setting_key = 'qr_ordering_emergency'
          AND revision = ? AND state = 'published') RETURNING id`)
        .bind(crypto.randomUUID(), actor.user.id, parsed.data.suspended ? "settings.qr_ordering.suspended" : "settings.qr_ordering.resumed",
          context.get("requestId"), now, JSON.stringify({ suspended: parsed.data.suspended, revision }), id, revision),
    ]);
    if (results[0]?.results[0]?.id !== id || results[1]?.results[0]?.id === undefined) {
      return apiFailure(context, "CONFLICT", "QR ordering safety status changed. Reload it before continuing.", 409);
    }
  } catch { return apiFailure(context, "CONFLICT", "QR ordering safety status could not be saved.", 409); }
  return context.json(QrOrderingSuspensionSchema.parse({ suspended: parsed.data.suspended, revision }));
});

businessSettingsApi.patch("/admin/settings", async (context) => {
  const actor = await settingsActor(context, "settings:write", true);
  if (actor instanceof Response) return actor;
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the settings update.", body.kind === "large" ? 413 : 400);
  const parsed = AdminSettingsPatchInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the settings fields.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "settings", [issue.message]])));
  const updates = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => key !== "expectedRevision"));
  const managerFields = new Set(["displayNameTh", "displayNameEn", "phone", "email", "addressTh", "addressEn", "directionsUrl", "openingHours", "enabledLanguages", "orderingDeviceLimit", "reservationRequestsEnabled"]);
  if (actor.user.role !== "owner" && Object.keys(updates).some((key) => !managerFields.has(key))) {
    return apiFailure(context, "FORBIDDEN", "This setting requires owner authorization.", 403);
  }
  const [latest, published] = await Promise.all([
    context.env.DB!.prepare("SELECT revision, value_json AS valueJson FROM settings_revisions WHERE setting_key = 'restaurant_profile' ORDER BY revision DESC LIMIT 1").first<{ revision: number; valueJson: string }>(),
    context.env.DB!.prepare("SELECT revision, value_json AS valueJson FROM settings_revisions WHERE setting_key = 'restaurant_profile' AND state = 'published' ORDER BY revision DESC LIMIT 1").first<{ revision: number; valueJson: string }>(),
  ]);
  const currentRevision = latest?.revision ?? 0;
  if (currentRevision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "Settings changed. Reload them before saving.", 409);
  const base = latest ? parseSettings(latest.valueJson) : emptySettings();
  const validated = base && RestaurantSettingsSchema.safeParse({ ...base, ...updates });
  if (!validated?.success) return apiFailure(context, "INVALID_REQUEST", "The settings update is invalid.", 422);
  if (validated.data.paymentPolicy.officialQrMediaAssetId
    && !await isApprovedPaymentQrAsset(context.env.DB!, validated.data.paymentPolicy.officialQrMediaAssetId, context.env.APP_ENV === "development")) {
    return apiFailure(context, "INVALID_REQUEST", "Select an approved, available payment QR image asset.", 422);
  }
  const currentSettings = published ? parseSettings(published.valueJson) : null;
  if (published && !currentSettings) return apiFailure(context, "SERVICE_UNAVAILABLE", "Published settings are unavailable.", 503);
  const revision = currentRevision + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
        SELECT ?, 'restaurant_profile', ?, ?, 'draft', ?, ? WHERE COALESCE((SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'restaurant_profile'), 0) = ?`)
        .bind(id, revision, JSON.stringify(validated.data), actor.user.id, now, parsed.data.expectedRevision),
      context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'settings.configuration.drafted', 'setting', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM settings_revisions WHERE id = ? AND state = 'draft')`)
        .bind(crypto.randomUUID(), actor.user.id, String(revision), context.get("requestId"), now, JSON.stringify({ revision, changedFields: Object.keys(updates).sort() }), id),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Settings changed. Reload them before saving.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Settings changed. Reload them before saving.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json(AdminSettingsPatchResultSchema.parse({
    revision, state: "draft", effectiveRevision: published?.revision ?? null,
    effectiveFlags: { reservationRequestsEnabled: context.env.APP_ENV === "development" && context.env.RESERVATIONS_ENABLED === "true" && currentSettings?.reservationRequestsEnabled === true },
  }));
});

async function adminSettings(context: RequestContext, ownerOnly = false) {
  const actor = ownerOnly ? await owner(context) : await settingsActor(context, "settings:read");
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
  const redact = actor.user.role !== "owner";
  return context.json(AdminRestaurantSettingsSchema.parse({
    current: currentSettings && current ? { revision: current.revision, settings: redactSettings(currentSettings, redact) } : null,
    latest: latestSettings && latest ? { revision: latest.revision, state: latest.state, settings: redactSettings(latestSettings, redact) } : null,
    latestRevision: max?.revision ?? 0,
    ...(redact ? { redacted: true } : {}),
  }));
}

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
  if (parsed.data.settings.paymentPolicy.officialQrMediaAssetId
    && !await isApprovedPaymentQrAsset(context.env.DB!, parsed.data.settings.paymentPolicy.officialQrMediaAssetId, context.env.APP_ENV === "development")) {
    return apiFailure(context, "INVALID_REQUEST", "Select an approved, available payment QR image asset.", 422);
  }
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

businessSettingsApi.post("/admin/restaurant-settings/:revision/verify", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const revision = Number(context.req.param("revision"));
  if (!Number.isSafeInteger(revision) || revision < 1) return apiFailure(context, "INVALID_REQUEST", "Choose a valid restaurant settings revision.", 400);
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the restaurant verification request.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the restaurant revision.", 422);
  if (parsed.data.expectedRevision !== revision) return apiFailure(context, "CONFLICT", "Restaurant revision changed. Reload before verifying.", 409);
  const row = await context.env.DB!.prepare(`SELECT id, value_json AS valueJson, state FROM settings_revisions
    WHERE setting_key = 'restaurant_profile' AND revision = ? LIMIT 1`).bind(revision)
    .first<{ id: string; valueJson: string; state: "draft" | "approved" | "published" | "archived" }>();
  const latest = await context.env.DB!.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'restaurant_profile'")
    .first<{ revision: number | null }>();
  if (!row || row.state !== "draft" || latest?.revision !== revision) {
    return apiFailure(context, "CONFLICT", "Only the latest draft restaurant settings revision can be verified.", 409);
  }
  const settings = parseSettings(row.valueJson);
  if (!settings) return apiFailure(context, "SERVICE_UNAVAILABLE", "The restaurant revision is invalid and cannot be verified.", 503);
  if (!isRestaurantProfileConfigured(settings)) return apiFailure(context, "INVALID_REQUEST", "Set the restaurant name and an open or closed status for all seven weekdays before verification.", 422);
  if (settings.paymentPolicy.officialQrMediaAssetId
    && !await isApprovedPaymentQrAsset(context.env.DB!, settings.paymentPolicy.officialQrMediaAssetId, context.env.APP_ENV === "development")) {
    return apiFailure(context, "INVALID_REQUEST", "The referenced payment QR image is no longer approved or available.", 422);
  }
  for (const [label, policy] of [["ice", settings.icePolicy], ["takeaway packaging", settings.takeawayPackagingPolicy]] as const) {
    if (policy.mode === "menu_item" && !await isPublishedOrderableMenuItem(context.env.DB!, policy.menuItemId)) {
      return apiFailure(context, "INVALID_REQUEST", `The ${label} policy must reference a currently published, orderable menu item.`, 422);
    }
  }
  const previous = await context.env.DB!.prepare(`SELECT occurred_at AS verifiedAt FROM audit_events
    WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.restaurant_profile.verified'
    ORDER BY occurred_at DESC LIMIT 1`).bind(row.id).first<{ verifiedAt: string }>();
  if (previous) {
    context.header("Cache-Control", "no-store");
    return context.json(RestaurantSettingsVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: previous.verifiedAt }));
  }
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'settings.restaurant_profile.verified', 'setting', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM settings_revisions WHERE id = ? AND setting_key = 'restaurant_profile'
        AND revision = ? AND state = 'draft'
        AND revision = (SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'restaurant_profile'))
        AND NOT EXISTS (SELECT 1 FROM audit_events WHERE entity_type = 'setting' AND entity_id = ?
          AND action = 'settings.restaurant_profile.verified')`)
      .bind(crypto.randomUUID(), actor.user.id, row.id, context.get("requestId"), now,
        JSON.stringify({ revision, basis: "owner_review", environment: "synthetic" }), row.id, revision, row.id)
      .run();
    if (result.meta.changes !== 1) {
      const recorded = await context.env.DB!.prepare(`SELECT occurred_at AS verifiedAt FROM audit_events
        WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.restaurant_profile.verified'
        ORDER BY occurred_at DESC LIMIT 1`).bind(row.id).first<{ verifiedAt: string }>();
      if (!recorded) return apiFailure(context, "CONFLICT", "Restaurant revision changed. Reload before verifying.", 409);
      context.header("Cache-Control", "no-store");
      return context.json(RestaurantSettingsVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: recorded.verifiedAt }));
    }
  } catch { return apiFailure(context, "CONFLICT", "Restaurant verification could not be recorded.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json(RestaurantSettingsVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: now }));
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
    if (settings.paymentPolicy.officialQrMediaAssetId
      && !await isApprovedPaymentQrAsset(context.env.DB!, settings.paymentPolicy.officialQrMediaAssetId, context.env.APP_ENV === "development")) {
      return apiFailure(context, "CONFLICT", "The referenced payment QR image is no longer approved or available.", 409);
    }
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

businessSettingsApi.get("/admin/preparation-stations", async (context) => {
  const actor = await settingsActor(context, "settings:read");
  if (actor instanceof Response) return actor;
  const [current, latest, max] = await Promise.all([
    context.env.DB!.prepare(`SELECT revision, value_json AS valueJson FROM settings_revisions
      WHERE setting_key = 'preparation_stations' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
      .first<{ revision: number; valueJson: string }>(),
    context.env.DB!.prepare(`SELECT revision, state, value_json AS valueJson FROM settings_revisions
      WHERE setting_key = 'preparation_stations' ORDER BY revision DESC LIMIT 1`)
      .first<{ revision: number; state: "draft" | "approved" | "published" | "archived"; valueJson: string }>(),
    context.env.DB!.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'preparation_stations'")
      .first<{ revision: number | null }>(),
  ]);
  const currentSettings = current && parsePreparationStations(current.valueJson);
  const latestSettings = latest && parsePreparationStations(latest.valueJson);
  if ((current && !currentSettings) || (latest && !latestSettings)) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Preparation station settings are unavailable.", 503);
  }
  context.header("Cache-Control", "no-store");
  return context.json(AdminPreparationStationsSchema.parse({
    current: currentSettings && current ? { revision: current.revision, settings: currentSettings } : null,
    latest: latestSettings && latest ? { revision: latest.revision, state: latest.state, settings: latestSettings } : null,
    latestRevision: max?.revision ?? 0,
  }));
});

businessSettingsApi.post("/admin/preparation-stations/drafts", async (context) => {
  const actor = await settingsActor(context, "settings:write", true);
  if (actor instanceof Response) return actor;
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the preparation station draft.", body.kind === "large" ? 413 : 400);
  const parsed = PreparationStationsDraftInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the food and beverage station names.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "settings", [issue.message]])));
  const latest = await context.env.DB!.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'preparation_stations'")
    .first<{ revision: number | null }>();
  const currentRevision = latest?.revision ?? 0;
  if (currentRevision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "Preparation settings changed. Reload before saving.", 409);
  const revision = currentRevision + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
        SELECT ?, 'preparation_stations', ?, ?, 'draft', ?, ? WHERE COALESCE((SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'preparation_stations'), 0) = ?`)
        .bind(id, revision, JSON.stringify(parsed.data.settings), actor.user.id, now, parsed.data.expectedRevision),
      configurationAudit(context, actor.user.id, "settings.preparation_stations.drafted", revision, "draft", now, id),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Preparation settings changed. Reload before saving.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Preparation settings changed. Reload before saving.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ revision, state: "draft" as const });
});

businessSettingsApi.post("/admin/preparation-stations/:revision/verify", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const revision = Number(context.req.param("revision"));
  if (!Number.isSafeInteger(revision) || revision < 1) return apiFailure(context, "INVALID_REQUEST", "Choose a valid station revision.", 400);
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the station verification request.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the station revision.", 422);
  if (parsed.data.expectedRevision !== revision) return apiFailure(context, "CONFLICT", "Station revision changed. Reload before verifying.", 409);
  const row = await context.env.DB!.prepare(`SELECT id, value_json AS valueJson, state FROM settings_revisions
    WHERE setting_key = 'preparation_stations' AND revision = ? LIMIT 1`).bind(revision)
    .first<{ id: string; valueJson: string; state: "draft" | "approved" | "published" | "archived" }>();
  const latest = await context.env.DB!.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'preparation_stations'")
    .first<{ revision: number | null }>();
  if (!row || row.state !== "draft" || latest?.revision !== revision) {
    return apiFailure(context, "CONFLICT", "Only the latest draft station revision can be verified.", 409);
  }
  const settings = parsePreparationStations(row.valueJson);
  if (!settings) return apiFailure(context, "SERVICE_UNAVAILABLE", "The station revision is invalid and cannot be verified.", 503);
  if (!isPreparationStationsConfigured(settings)) return apiFailure(context, "INVALID_REQUEST", "Add a Thai or English name for both stations before verification.", 422);
  const previous = await context.env.DB!.prepare(`SELECT occurred_at AS verifiedAt FROM audit_events
    WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.preparation_stations.verified'
    ORDER BY occurred_at DESC LIMIT 1`).bind(row.id).first<{ verifiedAt: string }>();
  if (previous) {
    context.header("Cache-Control", "no-store");
    return context.json(PreparationStationsVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: previous.verifiedAt }));
  }
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'settings.preparation_stations.verified', 'setting', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM settings_revisions WHERE id = ? AND setting_key = 'preparation_stations'
        AND revision = ? AND state = 'draft'
        AND revision = (SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'preparation_stations'))
        AND NOT EXISTS (SELECT 1 FROM audit_events WHERE entity_type = 'setting' AND entity_id = ?
          AND action = 'settings.preparation_stations.verified')`)
      .bind(crypto.randomUUID(), actor.user.id, row.id, context.get("requestId"), now,
        JSON.stringify({ revision, basis: "owner_review", environment: "synthetic" }), row.id, revision, row.id)
      .run();
    if (result.meta.changes !== 1) {
      const recorded = await context.env.DB!.prepare(`SELECT occurred_at AS verifiedAt FROM audit_events
        WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.preparation_stations.verified'
        ORDER BY occurred_at DESC LIMIT 1`).bind(row.id).first<{ verifiedAt: string }>();
      if (!recorded) return apiFailure(context, "CONFLICT", "Station revision changed. Reload before verifying.", 409);
      context.header("Cache-Control", "no-store");
      return context.json(PreparationStationsVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: recorded.verifiedAt }));
    }
  } catch { return apiFailure(context, "CONFLICT", "Station verification could not be recorded.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json(PreparationStationsVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: now }));
});

businessSettingsApi.post("/admin/preparation-stations/:revision/:action", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const revision = Number(context.req.param("revision"));
  const action = context.req.param("action");
  if (!Number.isSafeInteger(revision) || revision < 1 || (action !== "approve" && action !== "publish")) {
    return apiFailure(context, "INVALID_REQUEST", "Choose a valid station revision and workflow action.", 400);
  }
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the station workflow request.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the station revision.", 422);
  if (parsed.data.expectedRevision !== revision) return apiFailure(context, "CONFLICT", "Station revision changed. Reload before continuing.", 409);
  const row = await context.env.DB!.prepare(`SELECT id, value_json AS valueJson, state FROM settings_revisions
    WHERE setting_key = 'preparation_stations' AND revision = ? LIMIT 1`).bind(revision)
    .first<{ id: string; valueJson: string; state: "draft" | "approved" | "published" | "archived" }>();
  const settings = row && parsePreparationStations(row.valueJson);
  if (!row || !settings || (action === "approve" && row.state !== "draft") || (action === "publish" && row.state !== "approved")) {
    return apiFailure(context, "CONFLICT", "Only the matching draft or approved station revision can be changed.", 409);
  }
  if (!isPreparationStationsConfigured(settings)) return apiFailure(context, "INVALID_REQUEST", "Add a Thai or English name for both stations before approval.", 422);
  const state = action === "approve" ? "approved" : "published";
  const previousState = action === "approve" ? "draft" : "approved";
  const now = new Date().toISOString();
  const statements = [context.env.DB!.prepare(`UPDATE settings_revisions SET state = ?, published_at = ?
    WHERE setting_key = 'preparation_stations' AND revision = ? AND state = ? AND revision = ?
      AND revision = (SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'preparation_stations')`)
    .bind(state, action === "publish" ? now : null, revision, previousState, parsed.data.expectedRevision)];
  if (action === "publish") statements.push(context.env.DB!.prepare(`UPDATE settings_revisions SET state = 'archived'
    WHERE setting_key = 'preparation_stations' AND state = 'published' AND revision <> ? AND EXISTS
      (SELECT 1 FROM settings_revisions WHERE setting_key = 'preparation_stations' AND revision = ? AND state = 'published')`)
    .bind(revision, revision));
  statements.push(configurationAudit(context, actor.user.id, `settings.preparation_stations.${state}`, revision, state, now, row.id));
  try {
    const result = await context.env.DB!.batch(statements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Station settings changed or cannot make that transition.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Station settings changed or cannot make that transition.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ revision, state });
});

businessSettingsApi.get("/admin/configuration/readiness", async (context) => {
  const actor = await settingsActor(context, "settings:read");
  if (actor instanceof Response) return actor;
  const now = new Date().toISOString();
  const [rows, verifications, rmsLayout, employeeConfiguration, qrOrderSources, privacyLifecycle, brandWebsite, governanceEvidence, marketingBi] = await Promise.all([
    context.env.DB!.prepare(`SELECT id, setting_key AS settingKey, revision, state, value_json AS valueJson
    FROM settings_revisions WHERE setting_key IN ('restaurant_profile', 'preparation_stations', 'reservation_policy', 'private_event_policy') ORDER BY revision DESC`)
      .all<ReadinessRevisionRow>(),
    context.env.DB!.prepare(`SELECT entity_id AS revisionId, MAX(occurred_at) AS verifiedAt FROM audit_events
      WHERE entity_type = 'setting' AND action IN ('settings.preparation_stations.verified', 'settings.restaurant_profile.verified', 'settings.private_event_policy.verified') GROUP BY entity_id`)
      .all<{ revisionId: string; verifiedAt: string }>(),
    context.env.DB!.prepare(`SELECT 1 AS configured FROM zones
      JOIN dining_tables ON dining_tables.zone_id = zones.id
      WHERE zones.is_synthetic = 1 AND zones.active = 1 AND dining_tables.is_synthetic = 1 LIMIT 1`)
      .first<{ configured: number }>(),
    context.env.DB!.prepare(`SELECT 1 AS configured FROM employee_records
      WHERE employment_status NOT IN ('resigned', 'suspended')
      AND (SELECT COUNT(DISTINCT role) FROM role_permissions WHERE role IN ('owner', 'manager', 'marketing', 'staff')) = 4
      LIMIT 1`).first<{ configured: number }>(),
    context.env.DB!.prepare(`SELECT
      (SELECT COUNT(DISTINCT item_revision.preparation_station) FROM menu_items item
        JOIN menu_item_revisions item_revision ON item_revision.item_id = item.id
          AND item_revision.revision = item.published_revision AND item_revision.state = 'published'
        JOIN menu_categories category ON category.id = item_revision.category_id
          AND category.is_synthetic = 1 AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
        JOIN menu_category_revisions category_revision ON category_revision.category_id = category.id
          AND category_revision.revision = category.published_revision AND category_revision.state = 'published' AND category_revision.active = 1
        WHERE item.is_synthetic = 1 AND item.archived_at IS NULL
          AND item_revision.available = 1 AND item_revision.sold_out = 0
          AND item_revision.preparation_station IN ('food', 'beverage')
          AND EXISTS (SELECT 1 FROM menu_translations t WHERE t.item_id = item.id AND t.revision = item_revision.revision AND t.locale = 'th-TH' AND t.state = 'published')
          AND EXISTS (SELECT 1 FROM menu_translations t WHERE t.item_id = item.id AND t.revision = item_revision.revision AND t.locale = 'en' AND t.state = 'published')
          AND EXISTS (SELECT 1 FROM menu_category_translations t WHERE t.category_id = category.id AND t.revision = category_revision.revision AND t.locale = 'th-TH' AND t.state = 'published')
          AND EXISTS (SELECT 1 FROM menu_category_translations t WHERE t.category_id = category.id AND t.revision = category_revision.revision AND t.locale = 'en' AND t.state = 'published')
      ) AS routedStations,
      EXISTS (SELECT 1 FROM zones zone JOIN dining_tables table_row ON table_row.zone_id = zone.id
        WHERE zone.is_synthetic = 1 AND zone.active = 1 AND table_row.is_synthetic = 1
          AND length(table_row.qr_locator) = 48) AS hasQrTable`)
      .first<{ routedStations: number; hasQrTable: number }>(),
    context.env.DB!.prepare(`SELECT
      EXISTS (SELECT 1 FROM privacy_data_inventory WHERE contains_personal_data = 1)
      AND NOT EXISTS (
        SELECT 1 FROM privacy_data_inventory inventory
        WHERE inventory.contains_personal_data = 1 AND NOT EXISTS (
          SELECT 1 FROM retention_policies policy
          WHERE policy.record_type = inventory.record_type AND policy.is_synthetic = 1
            AND policy.state = 'active' AND policy.retention_days IS NOT NULL
        )
      ) AS configured`)
      .first<{ configured: number }>(),
    context.env.DB!.prepare(`SELECT 1 AS configured FROM pages page
      JOIN page_publications publication ON publication.page_id = page.id AND publication.locale = 'th'
      JOIN content_page_revisions revision ON revision.id = publication.revision_id AND revision.page_id = page.id
      WHERE page.kind = 'page' AND page.archived_at IS NULL AND revision.state = 'published'
      LIMIT 1`).first<{ configured: number }>(),
    context.env.DB!.prepare(`SELECT 1 AS configured FROM settings_revisions revision
      WHERE revision.setting_key = 'restaurant_profile' AND revision.state = 'published'
        AND EXISTS (SELECT 1 FROM audit_events event
          JOIN users owner ON owner.id = event.actor_id AND owner.role = 'owner'
          WHERE event.entity_type = 'setting' AND event.entity_id = CAST(revision.revision AS TEXT)
            AND event.action = 'settings.restaurant.published')
      LIMIT 1`).first<{ configured: number }>(),
    context.env.DB!.prepare(`SELECT
      EXISTS (SELECT 1 FROM campaigns campaign JOIN campaign_revisions revision
        ON revision.campaign_id = campaign.id AND revision.revision = campaign.revision AND revision.state = 'active'
        WHERE campaign.is_synthetic = 1 AND campaign.status = 'active' AND campaign.start_at <= ? AND campaign.end_at > ?)
      AND EXISTS (SELECT 1 FROM analytics_events WHERE is_synthetic = 1)
      AND EXISTS (SELECT 1 FROM daily_metrics metric JOIN daily_metric_revisions revision
        ON revision.daily_metric_id = metric.id AND revision.revision = metric.current_revision
        JOIN users approving_owner ON approving_owner.id = revision.approved_by AND approving_owner.role = 'owner'
        WHERE metric.approved_revision = metric.current_revision AND revision.value_basis = 'synthetic'
          AND revision.approval_state = 'approved')
      AS configured`).bind(now, now).first<{ configured: number }>(),
  ]);
  const verificationTimes = new Map((verifications.results ?? []).map((row) => [row.revisionId, row.verifiedAt]));
  const latest = new Map<string, ReadinessRevisionRow>();
  const effective = new Map<string, ReadinessRevisionRow>();
  for (const row of rows.results ?? []) {
    if (!latest.has(row.settingKey)) latest.set(row.settingKey, row);
    if (row.state === "published" && !effective.has(row.settingKey)) effective.set(row.settingKey, row);
  }
  const categories = emptyReadinessCategories();
  if (context.env.MEDIA && context.env.PRIVATE_MEDIA) {
    categories["infrastructure-integrations"] = { status: "configured", revision: null, lastVerifiedAt: null };
  }
  if (governanceEvidence) categories.governance = { status: "configured", revision: null, lastVerifiedAt: null };
  if (marketingBi?.configured) categories["marketing-bi"] = { status: "configured", revision: null, lastVerifiedAt: null };
  if (brandWebsite) categories["brand-media-website"] = { status: "configured", revision: null, lastVerifiedAt: null };
  if (privacyLifecycle?.configured) categories["privacy-lifecycle"] = { status: "configured", revision: null, lastVerifiedAt: null };
  if (rmsLayout) categories["zones-tables-dining"] = { status: "configured", revision: null, lastVerifiedAt: null };
  if (employeeConfiguration) categories["employees-permissions"] = { status: "configured", revision: null, lastVerifiedAt: null };
  const cmsSettings = [latest.get("restaurant_profile"), latest.get("preparation_stations")].filter((row): row is ReadinessRevisionRow => Boolean(row));
  if (cmsSettings.length) {
    const valid = cmsSettings.every((row) => row.state !== "archived" && (row.settingKey === "restaurant_profile"
      ? parseSettings(row.valueJson) !== null : parsePreparationStations(row.valueJson) !== null));
    categories["dashboards-ipad-cms"] = { status: valid ? "configured" : "invalid", revision: null, lastVerifiedAt: null };
  }
  const effectiveProfile = effective.get("restaurant_profile");
  if (effectiveProfile && !parseSettings(effectiveProfile.valueJson)) {
    categories["qr-orders-service"] = { status: "invalid", revision: null, lastVerifiedAt: null };
  } else if (qrOrderSources?.routedStations === 2 && qrOrderSources.hasQrTable) {
    categories["qr-orders-service"] = { status: "configured", revision: null, lastVerifiedAt: null };
  }
  const profile = effectiveProfile ?? latest.get("restaurant_profile");
  if (profile) {
    const settings = parseSettings(profile.valueJson);
    categories["business-identity"] = readinessCategory(
      profile, settings !== null, settings !== null && isRestaurantProfileConfigured(settings), verificationTimes.get(profile.id) ?? null,
    );
    categories["billing-settlement-evidence"] = readinessCategory(
      profile, settings !== null, settings !== null && settings.paymentPolicy.acceptedMethods.length > 0,
      verificationTimes.get(profile.id) ?? null,
    );
  }
  const preparationReadiness: ReadinessCategory[] = [];
  const stations = effective.get("preparation_stations") ?? latest.get("preparation_stations");
  if (stations) {
    const settings = parsePreparationStations(stations.valueJson);
    preparationReadiness.push(readinessCategory(
      stations, settings !== null, settings !== null && isPreparationStationsConfigured(settings), verificationTimes.get(stations.id) ?? null,
    ));
  } else preparationReadiness.push({ status: "missing", revision: null, lastVerifiedAt: null });
  const serviceProfile = effectiveProfile ?? latest.get("restaurant_profile");
  if (serviceProfile) {
    const settings = parseSettings(serviceProfile.valueJson);
    if (!settings) preparationReadiness.push(readinessCategory(serviceProfile, false, false));
    else {
      const [iceValid, packagingValid] = await Promise.all([
        settings.icePolicy.mode !== "menu_item" || isPublishedOrderableMenuItem(context.env.DB!, settings.icePolicy.menuItemId),
        settings.takeawayPackagingPolicy.mode !== "menu_item" || isPublishedOrderableMenuItem(context.env.DB!, settings.takeawayPackagingPolicy.menuItemId),
      ]);
      preparationReadiness.push(readinessCategory(
        serviceProfile, iceValid && packagingValid,
        settings.icePolicy.mode !== "unconfigured" && settings.takeawayPackagingPolicy.mode !== "unconfigured",
        verificationTimes.get(serviceProfile.id) ?? null,
      ));
    }
  } else preparationReadiness.push({ status: "missing", revision: null, lastVerifiedAt: null });
  categories["preparation-delivery-cleaning"] = combineReadiness(...preparationReadiness);
  const reservationPolicy = effective.get("reservation_policy") ?? latest.get("reservation_policy");
  const privateEventPolicy = effective.get("private_event_policy") ?? latest.get("private_event_policy");
  if (reservationPolicy && privateEventPolicy) {
    const reservation = parseReservationPolicy(reservationPolicy.valueJson);
    const event = parsePrivateEventDepositPolicy(privateEventPolicy.valueJson);
    categories["reservations-events"] = combineReadiness(
      readinessCategory(reservationPolicy, reservation !== null, reservation !== null),
      readinessCategory(privateEventPolicy, event !== null, event !== null && event.mode !== "unconfigured", verificationTimes.get(privateEventPolicy.id) ?? null),
    );
  } else if (reservationPolicy || privateEventPolicy) {
    const source = reservationPolicy ?? privateEventPolicy!;
    const policy = reservationPolicy ? parseReservationPolicy(source.valueJson) : parsePrivateEventDepositPolicy(source.valueJson);
    if (!policy) categories["reservations-events"] = { status: "invalid", revision: null, lastVerifiedAt: null };
  }
  context.header("Cache-Control", "no-store");
  return context.json(AdminConfigurationReadinessSchema.parse({
    configuration: { schemaVersion: "0.2.0", environment: "synthetic", categories },
    providers: [
      { provider: "resend", status: "not_integrated", setupUrl: "https://resend.com/docs/dashboard/api-keys/introduction" },
      { provider: "line", status: "not_integrated", setupUrl: "https://developers.line.biz/console/" },
    ],
  }));
});

async function owner(context: RequestContext, mutation = false) {
  if (context.env.APP_ENV !== "development" || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local administration workspace.", 401);
  if (actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner role can manage restaurant settings.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

async function settingsActor(context: RequestContext, capability: "settings:read" | "settings:write", mutation = false) {
  if (context.env.APP_ENV !== "development" || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local administration workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot manage these settings.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

function emptySettings(): RestaurantSettings {
  return RestaurantSettingsSchema.parse({
    displayNameTh: null, displayNameEn: null, phone: null, email: null, addressTh: null, addressEn: null,
    directionsUrl: null, openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown", opensAt: null, closesAt: null })),
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null }, enabledLanguages: ["th", "en"], orderingDeviceLimit: 20,
    reservationRequestsEnabled: false, paymentPolicy: { acceptedMethods: [], officialQrMediaAssetId: null, vatRatePercent: null }, emailNotificationsEnabled: false, lineNotificationsEnabled: false,
    privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  });
}

async function isPublishedOrderableMenuItem(db: D1Database, itemId: string): Promise<boolean> {
  const item = await db.prepare(`SELECT item.id FROM menu_items item
    JOIN menu_item_revisions revision ON revision.item_id = item.id
      AND revision.revision = item.published_revision AND revision.state = 'published'
    JOIN menu_categories category ON category.id = revision.category_id
      AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
    JOIN menu_category_revisions category_revision ON category_revision.category_id = category.id
      AND category_revision.revision = category.published_revision AND category_revision.state = 'published' AND category_revision.active = 1
    WHERE item.id = ? AND item.archived_at IS NULL AND revision.preparation_station IN ('food', 'beverage')
      AND EXISTS (SELECT 1 FROM menu_translations translation WHERE translation.item_id = item.id
        AND translation.revision = revision.revision AND translation.state = 'published' AND translation.locale = 'th-TH')
    LIMIT 1`).bind(itemId).first<{ id: string }>();
  return item !== null;
}

function redactSettings(settings: RestaurantSettings, redact: boolean): RestaurantSettings {
  return redact ? {
    ...settings,
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null },
    emailNotificationsEnabled: false,
    lineNotificationsEnabled: false,
    privacyContact: null,
    privacyNoticeUrl: null,
    paymentPolicy: { acceptedMethods: [], officialQrMediaAssetId: null, vatRatePercent: null },
  } : settings;
}

async function isApprovedPaymentQrAsset(db: D1Database, assetId: string, localDevelopment: boolean) {
  const asset = await db.prepare(`SELECT 1 AS approved FROM media_asset_records asset
    WHERE asset.asset_id = ? AND asset.archived_at IS NULL AND asset.rights_state = 'approved'
      AND ((? = 1 AND asset.local_development_approved = 1) OR asset.owner_publication_status = 'approved')
      AND EXISTS (SELECT 1 FROM media_derivatives derivative WHERE derivative.media_id = asset.asset_id)
    LIMIT 1`).bind(assetId, Number(localDevelopment)).first<{ approved: number }>();
  return Boolean(asset);
}

function parseSettings(json: string): RestaurantSettings | null {
  try { return RestaurantSettingsSchema.parse(JSON.parse(json)); }
  catch { return null; }
}

function parsePreparationStations(json: string): PreparationStationsSettings | null {
  try { return PreparationStationsSettingsSchema.parse(JSON.parse(json)); }
  catch { return null; }
}

function parseReservationPolicy(json: string) {
  try { return ReservationPolicySchema.parse(JSON.parse(json)); }
  catch { return null; }
}

function parsePrivateEventDepositPolicy(json: string) {
  try { return PrivateEventDepositPolicySchema.parse(JSON.parse(json)); }
  catch { return null; }
}

type ReadinessCategory = AdminConfigurationReadiness["configuration"]["categories"]["governance"];

function combineReadiness(...categories: ReadinessCategory[]) {
  if (categories.some((category) => category.status === "invalid")) {
    return { status: "invalid" as const, revision: null, lastVerifiedAt: null };
  }
  type Status = AdminConfigurationReadiness["configuration"]["categories"]["governance"]["status"];
  const order: Record<Status, number> = { invalid: -1, missing: 0, configured: 1, verified: 2, approved: 3 };
  const status = categories.reduce<Status>((leastReady, category) =>
    order[category.status] < order[leastReady] ? category.status : leastReady, "approved");
  const lastVerifiedAt = categories.map((category) => category.lastVerifiedAt).filter((value): value is string => value !== null).sort().at(-1) ?? null;
  return { status, revision: null, lastVerifiedAt };
}

function isPreparationStationsConfigured(settings: PreparationStationsSettings) {
  return settings.stations.every((station) => station.displayNameTh !== null || station.displayNameEn !== null);
}

function isRestaurantProfileConfigured(settings: RestaurantSettings) {
  return Boolean(settings.displayNameTh || settings.displayNameEn)
    && settings.openingHours.every((day) => day.status !== "unknown");
}

type ReadinessRevisionRow = {
  id: string;
  settingKey: string;
  revision: number;
  state: "draft" | "approved" | "published" | "archived";
  valueJson: string;
};

type ReadinessCategories = AdminConfigurationReadiness["configuration"]["categories"];

function emptyReadinessCategories(): ReadinessCategories {
  const missing = () => ({ status: "missing" as const, revision: null, lastVerifiedAt: null });
  return {
    governance: missing(),
    "business-identity": missing(),
    "privacy-lifecycle": missing(),
    "brand-media-website": missing(),
    "identity-security-access": missing(),
    "employees-permissions": missing(),
    "reservations-events": missing(),
    "zones-tables-dining": missing(),
    "qr-orders-service": missing(),
    "preparation-delivery-cleaning": missing(),
    "billing-settlement-evidence": missing(),
    "dashboards-ipad-cms": missing(),
    "marketing-bi": missing(),
    "infrastructure-integrations": missing(),
    "backup-continuity-handover": missing(),
  };
}

function readinessCategory(row: ReadinessRevisionRow, valid: boolean, configured: boolean, verifiedAt: string | null = null) {
  const status = !valid ? "invalid" as const
    : !configured || row.state === "archived" ? "missing" as const
      : row.state === "approved" || row.state === "published" ? "approved" as const
        : verifiedAt ? "verified" as const : "configured" as const;
  return { status, revision: row.revision, lastVerifiedAt: verifiedAt };
}

function audit(context: RequestContext, actorId: string, action: string, revision: number, state: string, now: string) {
  return context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'setting', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM settings_revisions WHERE setting_key = 'restaurant_profile' AND revision = ? AND state = ?)`)
    .bind(crypto.randomUUID(), actorId, action, String(revision), context.get("requestId"), now, JSON.stringify({ revision }), revision, state);
}

function configurationAudit(context: RequestContext, actorId: string, action: string, revision: number, state: string, now: string, rowId: string) {
  return context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'setting', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM settings_revisions WHERE id = ? AND setting_key = 'preparation_stations' AND revision = ? AND state = ?)`)
    .bind(crypto.randomUUID(), actorId, action, String(revision), context.get("requestId"), now, JSON.stringify({ revision }), rowId, revision, state);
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
