import { Hono } from "hono";
import { stagingWebsiteReadAuthorized } from "../runtime/staging-website-preview";
import {
  AdminConfigurationReadinessSchema,
  AdminPreparationStationsSchema,
  AdminRestaurantSettingsSchema,
  AdminWebsiteNavigationSchema,
  AdminSettingsPatchInputSchema,
  QrOrderingSuspensionInputSchema,
  QrOrderingSuspensionSchema,
  OperationalEmergencyStateSchema,
  OperationalEmergencyInputSchema,
  PrivateEventDepositPolicySchema,
  AdminSettingsPatchResultSchema,
  PublicRestaurantSettingsSchema,
  PaymentPolicySchema,
  PaymentDestinationVerificationInputSchema,
  PaymentDestinationVerificationResultSchema,
  ProtectedQrOrderingSuspensionSchema,
  PreparationStationsDraftInputSchema,
  PreparationStationsVerificationResultSchema,
  PreparationStationsSettingsSchema,
  ReservationPolicySchema,
  RestaurantSettingsDraftInputSchema,
  RestaurantSettingsVerificationResultSchema,
  RestaurantSettingsSchema,
  RestaurantSettingsWorkflowInputSchema,
  WebsiteNavigationDraftInputSchema,
  WebsiteNavigationSettingsSchema,
  type AdminConfigurationReadiness,
  type PreparationStationsSettings,
  type RestaurantSettings,
} from "../../packages/contracts/src";
import { apiFailure, digest, getActor, getProtectedActor, hasCapability, isLocalDevelopment, validCsrf, type Actor, type RequestContext, type RequestEnvironment } from "./auth";
import { readQrOrderingSuspension } from "./guest-ordering";
import { evaluateRuntimePolicy, type RuntimeEnvironment } from "../runtime/environment-policy";
import { OPERATIONAL_EMERGENCY_SETTING_KEY, readOperationalEmergency } from "../runtime/operational-emergency";

export const businessSettingsApi = new Hono<RequestEnvironment>();

export async function effectiveBillingPaymentMethods(db: D1Database, localDevelopment: boolean): Promise<Array<"cash" | "bank_transfer">> {
  const row = await db.prepare(`SELECT id, revision, value_json AS valueJson FROM settings_revisions
    WHERE setting_key = 'restaurant_profile' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
    .first<{ id: string; revision: number; valueJson: string }>();
  // Preserve the existing cash-only local workflow until the owner publishes an explicit policy.
  if (!row) return ["cash"];
  const settings = parseSettings(row.valueJson);
  if (!settings) return [];
  const ownerApprovals = await db.prepare(`SELECT
      EXISTS (SELECT 1 FROM audit_events event JOIN users actor ON actor.id = event.actor_id AND actor.role = 'owner'
        WHERE event.entity_type = 'setting' AND event.entity_id = ? AND event.action = 'settings.restaurant_profile.verified') AS verified,
      EXISTS (SELECT 1 FROM audit_events event JOIN users actor ON actor.id = event.actor_id AND actor.role = 'owner'
        WHERE event.entity_type = 'setting' AND event.entity_id = ? AND event.action = 'settings.restaurant.published') AS published`)
    .bind(row.id, String(row.revision)).first<{ verified: number; published: number }>();
  if (!ownerApprovals?.verified || !ownerApprovals.published) return [];

  const methods: Array<"cash" | "bank_transfer"> = [];
  if (settings.paymentPolicy.acceptedMethods.includes("cash")) methods.push("cash");
  const transferMethods = settings.paymentPolicy.acceptedMethods
    .filter((method): method is "bank_transfer" | "promptpay" => method === "bank_transfer" || method === "promptpay").sort();
  if (!transferMethods.length || !isPaymentPolicyConfigured(settings.paymentPolicy)) return methods;
  if (settings.paymentPolicy.officialQrMediaAssetId
    && !await isApprovedPaymentQrAsset(db, settings.paymentPolicy.officialQrMediaAssetId, localDevelopment)) return methods;

  const destination = await db.prepare(`SELECT event.details_json AS detailsJson FROM audit_events event
    JOIN users actor ON actor.id = event.actor_id AND actor.role = 'owner'
    WHERE event.entity_type = 'setting' AND event.entity_id = ?
      AND event.action = 'settings.restaurant_profile.payment_destination.verified'
    ORDER BY event.occurred_at DESC LIMIT 1`).bind(row.id).first<{ detailsJson: string }>();
  if (transferMethods.join(",") === verifiedDestinationMethods(destination?.detailsJson ?? null, row.revision).sort().join(",")) {
    methods.push("bank_transfer");
  }
  return methods;
}

businessSettingsApi.get("/public/restaurant-settings", async (context) => {
  const preview = stagingWebsiteReadAuthorized(context.env);
  const protectedActual = preview || ((String(context.env.APP_ENV) === "production" || String(context.env.APP_ENV) === "test")
    && evaluateRuntimePolicy(context.env).publicContentAuthorized);
  if ((!protectedActual && context.env.APP_ENV !== "development") || !context.env.DB) {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  const synthetic = !protectedActual;
  const locale = context.req.query("locale") ?? "th";
  if (locale !== "th" && locale !== "en") return apiFailure(context, "INVALID_REQUEST", "Choose Thai or English.", 400);
  const row = await context.env.DB.prepare(`SELECT revision.id, revision.revision, revision.value_json AS valueJson,
      COALESCE(author.is_synthetic, 1) AS synthetic
    FROM settings_revisions revision LEFT JOIN users author ON author.id = revision.author_id
    WHERE revision.setting_key = 'restaurant_profile' AND revision.state = 'published'
      AND COALESCE(author.is_synthetic, 1) = ?
    ORDER BY revision.revision DESC LIMIT 1`).bind(Number(synthetic))
    .first<{ id: string; revision: number; valueJson: string; synthetic: number }>();
  if (!row) return apiFailure(context, "NOT_FOUND", "Restaurant details have not been published.", 404);
  const settings = parseSettings(row.valueJson);
  if (!settings) return apiFailure(context, "SERVICE_UNAVAILABLE", "Published restaurant details are unavailable.", 503);
  const ownerVerified = await context.env.DB.prepare(`SELECT 1 AS verified FROM audit_events event
    JOIN users actor ON actor.id = event.actor_id AND actor.role = 'owner' AND actor.is_synthetic = ?
    WHERE event.entity_type = 'setting' AND event.entity_id = ? AND event.action = 'settings.restaurant_profile.verified'
    LIMIT 1`).bind(Number(synthetic), row.id).first<{ verified: number }>();
  if (protectedActual && (!ownerVerified || !settings.enabledLanguages.includes(locale))) {
    return apiFailure(context, "NOT_FOUND", "Restaurant details have not been published.", 404);
  }
  const destinationCheck = await context.env.DB.prepare(`SELECT details_json AS detailsJson FROM audit_events event
    JOIN users actor ON actor.id = event.actor_id AND actor.role = 'owner' AND actor.is_synthetic = ?
    WHERE event.entity_type = 'setting' AND event.entity_id = ?
      AND event.action = 'settings.restaurant_profile.payment_destination.verified'
    ORDER BY event.occurred_at DESC LIMIT 1`).bind(Number(synthetic), row.id).first<{ detailsJson: string }>();
  const verifiedMethods = verifiedDestinationMethods(destinationCheck?.detailsJson ?? null, row.revision);
  const qrAvailable = !settings.paymentPolicy.officialQrMediaAssetId
    || (Boolean(context.env.MEDIA) && context.env.MEDIA_PUBLISHING_ENABLED === "true"
      && await isApprovedPaymentQrAsset(context.env.DB, settings.paymentPolicy.officialQrMediaAssetId,
        context.env.APP_ENV === "development" && synthetic));
  const transferReady = isPaymentPolicyConfigured(settings.paymentPolicy) && qrAvailable;
  const publicMethods = settings.paymentPolicy.acceptedMethods.filter((method) =>
    method === "cash" || (transferReady && verifiedMethods.includes(method)));
  const configuredTransfers = settings.paymentPolicy.acceptedMethods.filter((method) => method !== "cash");
  const showSharedDestination = !protectedActual || (configuredTransfers.length > 0
    && configuredTransfers.every((method) => publicMethods.includes(method)));
  const payment = !preview && ownerVerified && publicMethods.length > 0
    ? {
      acceptedMethods: publicMethods,
      bankName: publicMethods.includes("bank_transfer") ? settings.paymentPolicy.destination.bankName : null,
      accountHolderName: publicMethods.some((method) => method === "bank_transfer" || method === "promptpay")
        ? settings.paymentPolicy.destination.accountHolderName : null,
      bankAccountNumber: publicMethods.includes("bank_transfer") ? settings.paymentPolicy.destination.accountNumber : null,
      promptPayIdentifier: publicMethods.includes("promptpay") ? settings.paymentPolicy.destination.promptPayIdentifier : null,
      instructions: showSharedDestination
        ? (locale === "th" ? settings.paymentPolicy.destination.instructionsTh : settings.paymentPolicy.destination.instructionsEn)
        : null,
      approvedQrUrl: showSharedDestination && transferReady && settings.paymentPolicy.officialQrMediaAssetId
        ? `/media/assets/${encodeURIComponent(settings.paymentPolicy.officialQrMediaAssetId)}` : null,
      promptPayLedgerMethod: publicMethods.includes("promptpay") ? "bank_transfer" as const : null,
    } : undefined;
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
    ...(ownerVerified ? {
      dateOverrides: settings.dateOverrides,
      parkingInstructions: locale === "th" ? settings.parkingInstructionsTh : settings.parkingInstructionsEn,
    } : {}),
    socialLinks: settings.socialLinks,
    icePolicy: settings.icePolicy,
    takeawayPackagingPolicy: settings.takeawayPackagingPolicy,
    ...(payment ? { payment } : {}),
    synthetic: row.synthetic === 1,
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
  return updateOperationalEmergency(context, true);
});

businessSettingsApi.get("/admin/protected/qr-ordering-suspension", async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await getProtectedActor(context, String(context.env.PROTECTED_CMS_ENABLED) === "true", "settings:read", false, "configuration");
  if (actor instanceof Response) return actor;
  const state = await readProtectedQrOrderingSuspension(context.env.DB!);
  if (!state) return apiFailure(context, "SERVICE_UNAVAILABLE", "QR ordering safety status is unavailable.", 503);
  return context.json(ProtectedQrOrderingSuspensionSchema.parse(state));
});

businessSettingsApi.patch("/admin/protected/qr-ordering-suspension", async (context) => {
  context.header("Cache-Control", "no-store");
  return updateOperationalEmergency(context, true);
});

businessSettingsApi.get("/admin/operational-emergency", async (context) => {
  context.header("Cache-Control", "no-store, private");
  const access = await operationalEmergencyActor(context, false);
  if (access instanceof Response) return access;
  const state = await readOperationalEmergency(context.env.DB!, access.synthetic);
  if (!state) return apiFailure(context, "SERVICE_UNAVAILABLE", "Operational safety status is unavailable.", 503);
  return context.json(OperationalEmergencyStateSchema.parse(state));
});

businessSettingsApi.patch("/admin/operational-emergency", async (context) => {
  context.header("Cache-Control", "no-store, private");
  return updateOperationalEmergency(context);
});

businessSettingsApi.get("/admin/protected/operational-emergency", async (context) => {
  context.header("Cache-Control", "no-store, private");
  const access = await operationalEmergencyActor(context, false);
  if (access instanceof Response) return access;
  const state = await readOperationalEmergency(context.env.DB!, access.synthetic);
  if (!state) return apiFailure(context, "SERVICE_UNAVAILABLE", "Operational safety status is unavailable.", 503);
  return context.json(OperationalEmergencyStateSchema.parse(state));
});

businessSettingsApi.patch("/admin/protected/operational-emergency", async (context) => {
  context.header("Cache-Control", "no-store, private");
  return updateOperationalEmergency(context);
});

businessSettingsApi.patch("/admin/settings", async (context) => {
  const access = await restaurantProfileActor(context, "settings:write", true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the settings update.", body.kind === "large" ? 413 : 400);
  const parsed = AdminSettingsPatchInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the settings fields.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "settings", [issue.message]])));
  const updates = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => key !== "expectedRevision"));
  const managerFields = new Set(["displayNameTh", "displayNameEn", "phone", "email", "addressTh", "addressEn", "directionsUrl", "parkingInstructionsTh", "parkingInstructionsEn", "openingHours", "dateOverrides", "enabledLanguages", "orderingDeviceLimit", "reservationRequestsEnabled"]);
  if (actor.user.role !== "owner" && Object.keys(updates).some((key) => !managerFields.has(key))) {
    return apiFailure(context, "FORBIDDEN", "This setting requires owner authorization.", 403);
  }
  const [latest, published, globalLatest] = await Promise.all([
    context.env.DB!.prepare(`SELECT revision, value_json AS valueJson FROM settings_revisions revision
      WHERE setting_key = 'restaurant_profile' AND ${settingRevisionScope("revision", synthetic)} ORDER BY revision DESC LIMIT 1`).first<{ revision: number; valueJson: string }>(),
    context.env.DB!.prepare(`SELECT revision, value_json AS valueJson FROM settings_revisions revision
      WHERE setting_key = 'restaurant_profile' AND state = 'published' AND ${settingRevisionScope("revision", synthetic)} ORDER BY revision DESC LIMIT 1`).first<{ revision: number; valueJson: string }>(),
    context.env.DB!.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'restaurant_profile'").first<{ revision: number | null }>(),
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
  const revision = (globalLatest?.revision ?? 0) + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
        SELECT ?, 'restaurant_profile', ?, ?, 'draft', ?, ? WHERE
          COALESCE((SELECT MAX(revision) FROM settings_revisions current WHERE current.setting_key = 'restaurant_profile'
            AND ${settingRevisionScope("current", synthetic)}), 0) = ?
          AND COALESCE((SELECT MAX(revision) FROM settings_revisions current WHERE current.setting_key = 'restaurant_profile'), 0) = ?`)
        .bind(id, revision, JSON.stringify(validated.data), actor.user.id, now, parsed.data.expectedRevision, revision - 1),
      context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'settings.configuration.drafted', 'setting', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM settings_revisions current WHERE current.id = ? AND current.setting_key = 'restaurant_profile'
            AND current.state = 'draft' AND ${settingRevisionScope("current", synthetic)})`)
        .bind(crypto.randomUUID(), actor.user.id, String(revision), context.get("requestId"), now,
          JSON.stringify({ revision, environment: synthetic ? "synthetic" : "protected_actual", changedFields: Object.keys(updates).sort() }), id),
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
  const access = ownerOnly ? await restaurantProfileOwner(context) : await restaurantProfileActor(context, "settings:read");
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const [current, latest] = await Promise.all([
    context.env.DB!.prepare(`SELECT revision, value_json AS valueJson FROM settings_revisions revision
      WHERE setting_key = 'restaurant_profile' AND state = 'published' AND ${settingRevisionScope("revision", synthetic)} ORDER BY revision DESC LIMIT 1`).first<{ revision: number; valueJson: string }>(),
    context.env.DB!.prepare(`SELECT revision, state, value_json AS valueJson FROM settings_revisions revision
      WHERE setting_key = 'restaurant_profile' AND ${settingRevisionScope("revision", synthetic)} ORDER BY revision DESC LIMIT 1`).first<{ revision: number; state: "draft" | "approved" | "published" | "archived"; valueJson: string }>(),
  ]);
  const currentSettings = current ? parseSettings(current.valueJson) : null;
  const latestSettings = latest ? parseSettings(latest.valueJson) : null;
  if ((current && !currentSettings) || (latest && !latestSettings)) return apiFailure(context, "SERVICE_UNAVAILABLE", "Restaurant settings are unavailable.", 503);
  const max = await context.env.DB!.prepare(`SELECT MAX(revision) AS revision FROM settings_revisions revision
    WHERE setting_key = 'restaurant_profile' AND ${settingRevisionScope("revision", synthetic)}`).first<{ revision: number | null }>();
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
  const access = await restaurantProfileOwner(context, true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the settings draft.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsDraftInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the restaurant settings and opening hours.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "settings", [issue.message]])));
  const [latest, globalLatest] = await Promise.all([
    context.env.DB!.prepare(`SELECT MAX(revision.revision) AS revision FROM settings_revisions revision
      WHERE revision.setting_key = 'restaurant_profile' AND ${settingRevisionScope("revision", synthetic)}`).first<{ revision: number | null }>(),
    context.env.DB!.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'restaurant_profile'").first<{ revision: number | null }>(),
  ]);
  const currentRevision = latest?.revision ?? 0;
  if (currentRevision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "Settings changed. Reload them before saving.", 409);
  if (parsed.data.settings.paymentPolicy.officialQrMediaAssetId
    && !await isApprovedPaymentQrAsset(context.env.DB!, parsed.data.settings.paymentPolicy.officialQrMediaAssetId, context.env.APP_ENV === "development")) {
    return apiFailure(context, "INVALID_REQUEST", "Select an approved, available payment QR image asset.", 422);
  }
  const revision = (globalLatest?.revision ?? 0) + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
        SELECT ?, 'restaurant_profile', ?, ?, 'draft', ?, ? WHERE
          COALESCE((SELECT MAX(current.revision) FROM settings_revisions current WHERE current.setting_key = 'restaurant_profile'
            AND ${settingRevisionScope("current", synthetic)}), 0) = ?
          AND COALESCE((SELECT MAX(current.revision) FROM settings_revisions current WHERE current.setting_key = 'restaurant_profile'), 0) = ?`)
        .bind(id, revision, JSON.stringify(parsed.data.settings), actor.user.id, now, parsed.data.expectedRevision, revision - 1),
      audit(context, actor.user.id, "settings.restaurant.drafted", revision, "draft", now, synthetic),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Settings changed. Reload them before saving.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Settings changed. Reload them before saving.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision, state: "draft" }, 201);
});

businessSettingsApi.post("/admin/restaurant-settings/:revision/verify", async (context) => {
  const access = await restaurantProfileOwner(context, true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const revision = Number(context.req.param("revision"));
  if (!Number.isSafeInteger(revision) || revision < 1) return apiFailure(context, "INVALID_REQUEST", "Choose a valid restaurant settings revision.", 400);
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the restaurant verification request.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the restaurant revision.", 422);
  if (parsed.data.expectedRevision !== revision) return apiFailure(context, "CONFLICT", "Restaurant revision changed. Reload before verifying.", 409);
  const row = await context.env.DB!.prepare(`SELECT row.id, row.value_json AS valueJson, row.state FROM settings_revisions row
    WHERE row.setting_key = 'restaurant_profile' AND row.revision = ? AND ${settingRevisionScope("row", synthetic)} LIMIT 1`).bind(revision)
    .first<{ id: string; valueJson: string; state: "draft" | "approved" | "published" | "archived" }>();
  const latest = await context.env.DB!.prepare(`SELECT MAX(row.revision) AS revision FROM settings_revisions row
    WHERE row.setting_key = 'restaurant_profile' AND ${settingRevisionScope("row", synthetic)}`)
    .first<{ revision: number | null }>();
  if (!row || row.state !== "draft" || latest?.revision !== revision) {
    return apiFailure(context, "CONFLICT", "Only the latest draft restaurant settings revision can be verified.", 409);
  }
  const settings = parseSettings(row.valueJson);
  if (!settings) return apiFailure(context, "SERVICE_UNAVAILABLE", "The restaurant revision is invalid and cannot be verified.", 503);
  if (!isRestaurantProfileConfigured(settings)) return apiFailure(context, "INVALID_REQUEST", "Set the restaurant name and an open or closed status for all seven weekdays before verification.", 422);
  if (!isPaymentPolicyConfigured(settings.paymentPolicy)) return apiFailure(context, "INVALID_REQUEST", "Complete the selected bank or PromptPay destination before verification.", 422);
  if (settings.paymentPolicy.officialQrMediaAssetId
    && !await isApprovedPaymentQrAsset(context.env.DB!, settings.paymentPolicy.officialQrMediaAssetId, context.env.APP_ENV === "development")) {
    return apiFailure(context, "INVALID_REQUEST", "The referenced payment QR image is no longer approved or available.", 422);
  }
  for (const [label, policy] of [["ice", settings.icePolicy], ["takeaway packaging", settings.takeawayPackagingPolicy]] as const) {
    if (policy.mode === "menu_item" && !await isPublishedOrderableMenuItem(context.env.DB!, policy.menuItemId, synthetic)) {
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
      WHERE EXISTS (SELECT 1 FROM settings_revisions row WHERE row.id = ? AND row.setting_key = 'restaurant_profile'
        AND revision = ? AND state = 'draft'
        AND ${settingRevisionScope("row", synthetic)}
        AND revision = (SELECT MAX(current.revision) FROM settings_revisions current WHERE current.setting_key = 'restaurant_profile'
          AND ${settingRevisionScope("current", synthetic)}))
        AND NOT EXISTS (SELECT 1 FROM audit_events WHERE entity_type = 'setting' AND entity_id = ?
          AND action = 'settings.restaurant_profile.verified')`)
      .bind(crypto.randomUUID(), actor.user.id, row.id, context.get("requestId"), now,
        JSON.stringify({ revision, basis: "owner_review", environment: synthetic ? "synthetic" : "protected_actual" }), row.id, revision, row.id)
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

businessSettingsApi.post("/admin/restaurant-settings/:revision/verify-payment-destination", async (context) => {
  context.header("Cache-Control", "no-store");
  const access = await restaurantProfileOwner(context, true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const revision = Number(context.req.param("revision"));
  if (!Number.isSafeInteger(revision) || revision < 1) return apiFailure(context, "INVALID_REQUEST", "Choose a valid restaurant settings revision.", 400);
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the payment destination verification request.", body.kind === "large" ? 413 : 400);
  const parsed = PaymentDestinationVerificationInputSchema.safeParse(body.value);
  if (!parsed.success || parsed.data.expectedRevision !== revision) {
    return apiFailure(context, "INVALID_REQUEST", "Confirm the exact restaurant revision and selected transfer methods.", 422);
  }
  const [row, latest] = await Promise.all([
    context.env.DB!.prepare(`SELECT row.id, row.value_json AS valueJson, row.state FROM settings_revisions row
      WHERE row.setting_key = 'restaurant_profile' AND row.revision = ? AND ${settingRevisionScope("row", synthetic)} LIMIT 1`).bind(revision)
      .first<{ id: string; valueJson: string; state: "draft" | "approved" | "published" | "archived" }>(),
    context.env.DB!.prepare(`SELECT MAX(row.revision) AS revision FROM settings_revisions row
      WHERE row.setting_key = 'restaurant_profile' AND ${settingRevisionScope("row", synthetic)}`)
      .first<{ revision: number | null }>(),
  ]);
  if (!row || row.state !== "draft" || latest?.revision !== revision) {
    return apiFailure(context, "CONFLICT", "Only the latest draft can record a destination check. Save a new draft if its destination changed.", 409);
  }
  const settings = parseSettings(row.valueJson);
  if (!settings) return apiFailure(context, "SERVICE_UNAVAILABLE", "The restaurant revision is invalid and cannot be verified.", 503);
  const requiredMethods = settings.paymentPolicy.acceptedMethods.filter((method): method is "bank_transfer" | "promptpay" => method === "bank_transfer" || method === "promptpay").sort();
  const verifiedMethods = [...parsed.data.verifiedMethods].sort();
  if (!requiredMethods.length || requiredMethods.join(",") !== verifiedMethods.join(",") || !isPaymentPolicyConfigured(settings.paymentPolicy)) {
    return apiFailure(context, "INVALID_REQUEST", "Verify every selected transfer destination after its details are complete.", 422);
  }
  const previous = await context.env.DB!.prepare(`SELECT occurred_at AS verifiedAt, details_json AS detailsJson FROM audit_events
    WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.restaurant_profile.payment_destination.verified'
    ORDER BY occurred_at DESC LIMIT 1`).bind(row.id).first<{ verifiedAt: string; detailsJson: string }>();
  if (previous) {
    const previousMethods = verifiedDestinationMethods(previous.detailsJson, revision);
    if (previousMethods.sort().join(",") !== requiredMethods.join(",")) {
      return apiFailure(context, "CONFLICT", "The recorded destination check does not match this revision.", 409);
    }
    return context.json(PaymentDestinationVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: previous.verifiedAt, verifiedMethods }));
  }
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'settings.restaurant_profile.payment_destination.verified', 'setting', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM settings_revisions row WHERE row.id = ? AND row.setting_key = 'restaurant_profile'
        AND revision = ? AND state = 'draft'
        AND ${settingRevisionScope("row", synthetic)}
        AND revision = (SELECT MAX(current.revision) FROM settings_revisions current WHERE current.setting_key = 'restaurant_profile'
          AND ${settingRevisionScope("current", synthetic)}))
        AND NOT EXISTS (SELECT 1 FROM audit_events WHERE entity_type = 'setting' AND entity_id = ?
          AND action = 'settings.restaurant_profile.payment_destination.verified')`)
      .bind(crypto.randomUUID(), actor.user.id, row.id, context.get("requestId"), now,
        JSON.stringify({ revision, verifiedMethods, verification: "owner_attested_external_check" }), row.id, revision, row.id).run();
    if (result.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The destination or settings revision changed. Reload before confirming.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The destination check could not be recorded.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json(PaymentDestinationVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: now, verifiedMethods }));
});

businessSettingsApi.post("/admin/restaurant-settings/:revision/:action", async (context) => {
  const access = await restaurantProfileOwner(context, true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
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
  const workflowRow = await context.env.DB!.prepare(`SELECT id FROM settings_revisions
    WHERE setting_key = 'restaurant_profile' AND revision = ? AND state = ?
      AND ${settingRevisionScope("settings_revisions", synthetic)} LIMIT 1`)
    .bind(revision, previousState).first<{ id: string }>();
  const ownerVerified = workflowRow && await context.env.DB!.prepare(`SELECT 1 AS verified FROM audit_events
    WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.restaurant_profile.verified' LIMIT 1`)
    .bind(workflowRow.id).first<{ verified: number }>();
  if (!ownerVerified) return apiFailure(context, "CONFLICT", "Verify this exact owner settings revision before approval or publication.", 409);
  if (action === "publish") {
    const row = await context.env.DB!.prepare(`SELECT value_json AS valueJson FROM settings_revisions
      WHERE setting_key = 'restaurant_profile' AND revision = ? AND state = 'approved'
        AND ${settingRevisionScope("settings_revisions", synthetic)}`).bind(revision).first<{ valueJson: string }>();
    const settings = row && parseSettings(row.valueJson);
    if (!settings) return apiFailure(context, "CONFLICT", "Only a valid approved settings revision can be published.", 409);
    if (settings.paymentPolicy.officialQrMediaAssetId
      && !await isApprovedPaymentQrAsset(context.env.DB!, settings.paymentPolicy.officialQrMediaAssetId, context.env.APP_ENV === "development")) {
      return apiFailure(context, "CONFLICT", "The referenced payment QR image is no longer approved or available.", 409);
    }
    if (settings.emailNotificationsEnabled || settings.lineNotificationsEnabled) return apiFailure(context, "FORBIDDEN", "Email and LINE delivery are not authorized in this development milestone.", 403);
  }
  const statements = [context.env.DB!.prepare(`UPDATE settings_revisions SET state = ?, published_at = ?
    WHERE setting_key = 'restaurant_profile' AND revision = ? AND state = ? AND revision = ?
      AND ${settingRevisionScope("settings_revisions", synthetic)}`)
    .bind(state, action === "publish" ? now : null, revision, previousState, parsed.data.expectedRevision)];
  if (action === "publish") statements.push(context.env.DB!.prepare(`UPDATE settings_revisions SET state = 'archived'
    WHERE setting_key = 'restaurant_profile' AND state = 'published' AND revision <> ?
      AND ${settingRevisionScope("settings_revisions", synthetic)} AND EXISTS
      (SELECT 1 FROM settings_revisions current WHERE current.setting_key = 'restaurant_profile' AND current.revision = ? AND current.state = 'published'
        AND ${settingRevisionScope("current", synthetic)})`)
    .bind(revision, revision));
  statements.push(audit(context, actor.user.id, `settings.restaurant.${state}`, revision, state, now, synthetic));
  try {
    const result = await context.env.DB!.batch(statements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Settings changed or cannot make that transition.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Settings changed or cannot make that transition.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ revision, state });
});

businessSettingsApi.get("/admin/site-navigation", async (context) => {
  const access = await websiteNavigationActor(context, "content:read");
  if (access instanceof Response) return access;
  const synthetic = Number(access.synthetic);
  const [current, latest] = await Promise.all([
    context.env.DB!.prepare(`SELECT revision.revision, revision.value_json AS valueJson FROM settings_revisions revision
      JOIN users author ON author.id = revision.author_id AND author.is_synthetic = ?
      WHERE revision.setting_key = 'website_navigation' AND revision.state = 'published' ORDER BY revision.revision DESC LIMIT 1`)
      .bind(synthetic).first<{ revision: number; valueJson: string }>(),
    context.env.DB!.prepare(`SELECT revision.id, revision.revision, revision.state, revision.value_json AS valueJson FROM settings_revisions revision
      JOIN users author ON author.id = revision.author_id AND author.is_synthetic = ?
      WHERE revision.setting_key = 'website_navigation' ORDER BY revision.revision DESC LIMIT 1`)
      .bind(synthetic).first<{ id: string; revision: number; state: "draft" | "approved" | "published" | "archived"; valueJson: string }>(),
  ]);
  const parse = (row: { revision: number; valueJson: string } | null) => {
    if (!row) return null;
    try { return { revision: row.revision, settings: WebsiteNavigationSettingsSchema.parse(JSON.parse(row.valueJson)) }; }
    catch { return undefined; }
  };
  const parsedCurrent = parse(current);
  const parsedLatest = parse(latest);
  if (parsedCurrent === undefined || parsedLatest === undefined) return apiFailure(context, "SERVICE_UNAVAILABLE", "The saved website navigation is invalid.", 503);
  const verified = latest && await context.env.DB!.prepare("SELECT 1 AS verified FROM audit_events WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.website_navigation.verified' LIMIT 1")
    .bind(latest.id).first<{ verified: number }>();
  context.header("Cache-Control", "no-store");
  return context.json(AdminWebsiteNavigationSchema.parse({
    current: parsedCurrent,
    latest: latest && parsedLatest ? { ...parsedLatest, state: latest.state, verified: Boolean(verified?.verified) } : null,
    latestRevision: latest?.revision ?? 0,
  }));
});

businessSettingsApi.post("/admin/site-navigation/drafts", async (context) => {
  const access = await websiteNavigationActor(context, "content:write", true);
  if (access instanceof Response) return access;
  const synthetic = Number(access.synthetic);
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the website navigation draft.", body.kind === "large" ? 413 : 400);
  const parsed = WebsiteNavigationDraftInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Review the page links and bilingual labels.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "settings", [issue.message]])));
  const [latest, globalLatest] = await Promise.all([
    context.env.DB!.prepare(`SELECT COALESCE(MAX(revision.revision), 0) AS revision FROM settings_revisions revision
      JOIN users author ON author.id = revision.author_id AND author.is_synthetic = ?
      WHERE revision.setting_key = 'website_navigation'`).bind(synthetic).first<{ revision: number }>(),
    context.env.DB!.prepare("SELECT COALESCE(MAX(revision), 0) AS revision FROM settings_revisions WHERE setting_key = 'website_navigation'").first<{ revision: number }>(),
  ]);
  const currentRevision = latest?.revision ?? 0;
  if (currentRevision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "Navigation changed. Reload before saving.", 409);
  const revision = (globalLatest?.revision ?? 0) + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
        SELECT ?, 'website_navigation', ?, ?, 'draft', ?, ? WHERE
          COALESCE((SELECT MAX(revision.revision) FROM settings_revisions revision JOIN users author ON author.id = revision.author_id
            WHERE revision.setting_key = 'website_navigation' AND author.is_synthetic = ?), 0) = ?
          AND COALESCE((SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'website_navigation'), 0) = ?`)
        .bind(id, revision, JSON.stringify(parsed.data.settings), access.actor.user.id, now, synthetic, currentRevision, revision - 1),
      websiteNavigationAudit(context, access.actor.user.id, "settings.website_navigation.drafted", id, revision, "draft", now, access.synthetic),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Navigation changed. Reload before saving.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Navigation changed. Reload before saving.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ revision, state: "draft" }, 201);
});

businessSettingsApi.post("/admin/site-navigation/:revision/verify", async (context) => {
  const access = await websiteNavigationActor(context, "content:write", true, true);
  if (access instanceof Response) return access;
  const synthetic = Number(access.synthetic);
  const revision = Number(context.req.param("revision"));
  if (!Number.isSafeInteger(revision) || revision < 1) return apiFailure(context, "INVALID_REQUEST", "Choose a valid navigation revision.", 400);
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Confirm the navigation revision.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success || parsed.data.expectedRevision !== revision) return apiFailure(context, "INVALID_REQUEST", "Confirm the exact navigation revision.", 422);
  const row = await context.env.DB!.prepare(`SELECT revision.id FROM settings_revisions revision JOIN users author ON author.id = revision.author_id
    WHERE revision.setting_key = 'website_navigation' AND revision.revision = ? AND revision.state = 'draft' AND author.is_synthetic = ?`)
    .bind(revision, synthetic).first<{ id: string }>();
  const latest = await context.env.DB!.prepare(`SELECT MAX(revision.revision) AS revision FROM settings_revisions revision JOIN users author ON author.id = revision.author_id
    WHERE revision.setting_key = 'website_navigation' AND author.is_synthetic = ?`).bind(synthetic).first<{ revision: number | null }>();
  if (!row || latest?.revision !== revision) return apiFailure(context, "CONFLICT", "Only the latest navigation draft can be verified.", 409);
  const existing = await context.env.DB!.prepare("SELECT occurred_at AS verifiedAt FROM audit_events WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.website_navigation.verified' ORDER BY occurred_at LIMIT 1")
    .bind(row.id).first<{ verifiedAt: string }>();
  if (existing) return context.json({ revision, status: "verified", verifiedAt: existing.verifiedAt });
  const now = new Date().toISOString();
  try {
    const result = await websiteNavigationAudit(context, access.actor.user.id, "settings.website_navigation.verified", row.id, revision, "draft", now, access.synthetic).run();
    if (result.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Navigation changed before verification.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Navigation changed before verification.", 409); }
  return context.json({ revision, status: "verified", verifiedAt: now });
});

businessSettingsApi.post("/admin/site-navigation/:revision/:action", async (context) => {
  const access = await websiteNavigationActor(context, "content:write", true, true);
  if (access instanceof Response) return access;
  const synthetic = Number(access.synthetic);
  const revision = Number(context.req.param("revision"));
  const action = context.req.param("action");
  if (!Number.isSafeInteger(revision) || revision < 1 || !["approve", "publish"].includes(action)) return apiFailure(context, "INVALID_REQUEST", "The navigation action is invalid.", 400);
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Confirm the navigation revision.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success || parsed.data.expectedRevision !== revision) return apiFailure(context, "INVALID_REQUEST", "Confirm the exact navigation revision.", 422);
  const state = action === "approve" ? "approved" : "published";
  const previousState = action === "approve" ? "draft" : "approved";
  const row = await context.env.DB!.prepare(`SELECT revision.id, revision.value_json AS valueJson FROM settings_revisions revision
    JOIN users author ON author.id = revision.author_id
    WHERE revision.setting_key = 'website_navigation' AND revision.revision = ? AND revision.state = ? AND author.is_synthetic = ?`)
    .bind(revision, previousState, synthetic).first<{ id: string; valueJson: string }>();
  const verified = row && await context.env.DB!.prepare("SELECT 1 AS verified FROM audit_events WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.website_navigation.verified'")
    .bind(row.id).first<{ verified: number }>();
  if (!row || !verified) return apiFailure(context, "CONFLICT", "Verify this exact owner-reviewed navigation revision before approval or publication.", 409);
  if (action === "publish") {
    try { WebsiteNavigationSettingsSchema.parse(JSON.parse(row.valueJson)); }
    catch { return apiFailure(context, "CONFLICT", "Only a valid approved navigation revision can be published.", 409); }
  }
  const now = new Date().toISOString();
  const statements = [context.env.DB!.prepare(`UPDATE settings_revisions SET state = ?, published_at = ? WHERE setting_key = 'website_navigation' AND revision = ? AND state = ?
    AND revision = (SELECT MAX(candidate.revision) FROM settings_revisions candidate JOIN users author ON author.id = candidate.author_id
      WHERE candidate.setting_key = 'website_navigation' AND author.is_synthetic = ?)`)
    .bind(state, action === "publish" ? now : null, revision, previousState, synthetic)];
  if (action === "publish") statements.push(context.env.DB!.prepare(`UPDATE settings_revisions SET state = 'archived' WHERE setting_key = 'website_navigation' AND state = 'published' AND revision <> ?
    AND author_id IN (SELECT id FROM users WHERE is_synthetic = ?)
    AND EXISTS (SELECT 1 FROM settings_revisions WHERE setting_key = 'website_navigation' AND revision = ? AND state = 'published')`).bind(revision, synthetic, revision));
  statements.push(websiteNavigationAudit(context, access.actor.user.id, `settings.website_navigation.${state}`, row.id, revision, state, now, access.synthetic));
  try {
    const result = await context.env.DB!.batch(statements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Navigation changed before this action.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Navigation changed before this action.", 409); }
  return context.json({ revision, state });
});

businessSettingsApi.get("/admin/preparation-stations", async (context) => {
  const access = await restaurantProfileActor(context, "settings:read");
  if (access instanceof Response) return access;
  const { synthetic } = access;
  const [current, latest, max] = await Promise.all([
    context.env.DB!.prepare(`SELECT revision.revision, revision.value_json AS valueJson FROM settings_revisions revision
      WHERE revision.setting_key = 'preparation_stations' AND revision.state = 'published'
        AND ${settingRevisionScope("revision", synthetic)} ORDER BY revision.revision DESC LIMIT 1`)
      .first<{ revision: number; valueJson: string }>(),
    context.env.DB!.prepare(`SELECT revision.revision, revision.state, revision.value_json AS valueJson FROM settings_revisions revision
      WHERE revision.setting_key = 'preparation_stations' AND ${settingRevisionScope("revision", synthetic)}
      ORDER BY revision.revision DESC LIMIT 1`)
      .first<{ revision: number; state: "draft" | "approved" | "published" | "archived"; valueJson: string }>(),
    context.env.DB!.prepare(`SELECT MAX(revision.revision) AS revision FROM settings_revisions revision
      WHERE revision.setting_key = 'preparation_stations' AND ${settingRevisionScope("revision", synthetic)}`)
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
  const access = await restaurantProfileActor(context, "settings:write", true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the preparation station draft.", body.kind === "large" ? 413 : 400);
  const parsed = PreparationStationsDraftInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the food and beverage station names.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "settings", [issue.message]])));
  const [latest, globalLatest] = await Promise.all([
    context.env.DB!.prepare(`SELECT MAX(revision.revision) AS revision FROM settings_revisions revision
      WHERE revision.setting_key = 'preparation_stations' AND ${settingRevisionScope("revision", synthetic)}`)
      .first<{ revision: number | null }>(),
    context.env.DB!.prepare("SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = 'preparation_stations'")
      .first<{ revision: number | null }>(),
  ]);
  const currentRevision = latest?.revision ?? 0;
  if (currentRevision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "Preparation settings changed. Reload before saving.", 409);
  const revision = (globalLatest?.revision ?? 0) + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
        SELECT ?, 'preparation_stations', ?, ?, 'draft', ?, ? WHERE
          COALESCE((SELECT MAX(current.revision) FROM settings_revisions current WHERE current.setting_key = 'preparation_stations'
            AND ${settingRevisionScope("current", synthetic)}), 0) = ?
          AND COALESCE((SELECT MAX(current.revision) FROM settings_revisions current WHERE current.setting_key = 'preparation_stations'), 0) = ?`)
        .bind(id, revision, JSON.stringify(parsed.data.settings), actor.user.id, now, parsed.data.expectedRevision, revision - 1),
      configurationAudit(context, actor.user.id, "settings.preparation_stations.drafted", revision, "draft", now, id, synthetic),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Preparation settings changed. Reload before saving.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Preparation settings changed. Reload before saving.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ revision, state: "draft" as const });
});

businessSettingsApi.post("/admin/preparation-stations/:revision/verify", async (context) => {
  const access = await restaurantProfileOwner(context, true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const revision = Number(context.req.param("revision"));
  if (!Number.isSafeInteger(revision) || revision < 1) return apiFailure(context, "INVALID_REQUEST", "Choose a valid station revision.", 400);
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the station verification request.", body.kind === "large" ? 413 : 400);
  const parsed = RestaurantSettingsWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the station revision.", 422);
  if (parsed.data.expectedRevision !== revision) return apiFailure(context, "CONFLICT", "Station revision changed. Reload before verifying.", 409);
  const row = await context.env.DB!.prepare(`SELECT id, value_json AS valueJson, state FROM settings_revisions row
    WHERE row.setting_key = 'preparation_stations' AND row.revision = ?
      AND ${settingRevisionScope("row", synthetic)} LIMIT 1`).bind(revision)
    .first<{ id: string; valueJson: string; state: "draft" | "approved" | "published" | "archived" }>();
  const latest = await context.env.DB!.prepare(`SELECT MAX(row.revision) AS revision FROM settings_revisions row
    WHERE row.setting_key = 'preparation_stations' AND ${settingRevisionScope("row", synthetic)}`)
    .first<{ revision: number | null }>();
  if (!row || row.state !== "draft" || latest?.revision !== revision) {
    return apiFailure(context, "CONFLICT", "Only the latest draft station revision can be verified.", 409);
  }
  const settings = parsePreparationStations(row.valueJson);
  if (!settings) return apiFailure(context, "SERVICE_UNAVAILABLE", "The station revision is invalid and cannot be verified.", 503);
  if (!isPreparationStationsConfigured(settings)) return apiFailure(context, "INVALID_REQUEST", "Add a Thai or English name for both stations before verification.", 422);
  const previous = await context.env.DB!.prepare(`SELECT occurred_at AS verifiedAt FROM audit_events
    WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.preparation_stations.verified'
      AND actor_id IN (SELECT id FROM users WHERE is_synthetic = ?) ORDER BY occurred_at DESC LIMIT 1`)
    .bind(row.id, Number(synthetic)).first<{ verifiedAt: string }>();
  if (previous) {
    context.header("Cache-Control", "no-store");
    return context.json(PreparationStationsVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: previous.verifiedAt }));
  }
  const now = new Date().toISOString();
  try {
  const result = await context.env.DB!.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'settings.preparation_stations.verified', 'setting', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM settings_revisions row WHERE row.id = ? AND row.setting_key = 'preparation_stations'
        AND row.revision = ? AND row.state = 'draft' AND ${settingRevisionScope("row", synthetic)}
        AND row.revision = (SELECT MAX(current.revision) FROM settings_revisions current
          WHERE current.setting_key = 'preparation_stations' AND ${settingRevisionScope("current", synthetic)}))
        AND NOT EXISTS (SELECT 1 FROM audit_events event JOIN users verifier ON verifier.id = event.actor_id
          WHERE event.entity_type = 'setting' AND event.entity_id = ?
            AND event.action = 'settings.preparation_stations.verified' AND verifier.is_synthetic = ?)`)
      .bind(crypto.randomUUID(), actor.user.id, row.id, context.get("requestId"), now,
        JSON.stringify({ revision, basis: "owner_review", environment: synthetic ? "synthetic" : "protected_actual" }), row.id, revision, row.id, Number(synthetic))
      .run();
    if (result.meta.changes !== 1) {
      const recorded = await context.env.DB!.prepare(`SELECT event.occurred_at AS verifiedAt FROM audit_events event
        JOIN users verifier ON verifier.id = event.actor_id WHERE event.entity_type = 'setting' AND event.entity_id = ?
          AND event.action = 'settings.preparation_stations.verified' AND verifier.is_synthetic = ?
        ORDER BY event.occurred_at DESC LIMIT 1`).bind(row.id, Number(synthetic)).first<{ verifiedAt: string }>();
      if (!recorded) return apiFailure(context, "CONFLICT", "Station revision changed. Reload before verifying.", 409);
      context.header("Cache-Control", "no-store");
      return context.json(PreparationStationsVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: recorded.verifiedAt }));
    }
  } catch { return apiFailure(context, "CONFLICT", "Station verification could not be recorded.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json(PreparationStationsVerificationResultSchema.parse({ revision, status: "verified", verifiedAt: now }));
});

businessSettingsApi.post("/admin/preparation-stations/:revision/:action", async (context) => {
  const access = await restaurantProfileOwner(context, true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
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
  const row = await context.env.DB!.prepare(`SELECT id, value_json AS valueJson, state FROM settings_revisions row
    WHERE row.setting_key = 'preparation_stations' AND row.revision = ? AND ${settingRevisionScope("row", synthetic)} LIMIT 1`).bind(revision)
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
      AND ${settingRevisionScope("settings_revisions", synthetic)}
      AND revision = (SELECT MAX(current.revision) FROM settings_revisions current WHERE current.setting_key = 'preparation_stations'
        AND ${settingRevisionScope("current", synthetic)})`)
    .bind(state, action === "publish" ? now : null, revision, previousState, parsed.data.expectedRevision)];
  if (action === "publish") statements.push(context.env.DB!.prepare(`UPDATE settings_revisions SET state = 'archived'
    WHERE setting_key = 'preparation_stations' AND state = 'published' AND revision <> ?
      AND ${settingRevisionScope("settings_revisions", synthetic)} AND EXISTS
      (SELECT 1 FROM settings_revisions current WHERE current.setting_key = 'preparation_stations'
        AND current.revision = ? AND current.state = 'published' AND ${settingRevisionScope("current", synthetic)})`)
    .bind(revision, revision));
  statements.push(configurationAudit(context, actor.user.id, `settings.preparation_stations.${state}`, revision, state, now, row.id, synthetic));
  try {
    const result = await context.env.DB!.batch(statements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Station settings changed or cannot make that transition.", 409);
  } catch { return apiFailure(context, "CONFLICT", "Station settings changed or cannot make that transition.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ revision, state });
});

export async function protectedConfigurationReadiness(context: RequestContext) {
  const db = context.env.DB!;
  const runtimeEnv = context.env as unknown as RuntimeEnvironment;
  const now = new Date().toISOString();
  const ownerEmail = runtimeEnv.PROTECTED_OWNER_EMAIL?.trim().toLowerCase() ?? "";
  const ownerEmailHash = ownerEmail ? await digest(ownerEmail) : "";
  try {
    const [rows, actualOwnerIdentity, rmsLayout, employeeConfiguration, qrOrderSources,
      privacyLifecycle, brandWebsite, governanceEvidence, marketingBi] = await Promise.all([
      db.prepare(`SELECT revision.id, revision.setting_key AS settingKey, revision.revision,
        revision.state, revision.value_json AS valueJson
      FROM settings_revisions revision JOIN users author ON author.id = revision.author_id AND author.is_synthetic = 0
      WHERE revision.setting_key IN ('restaurant_profile', 'preparation_stations', 'reservation_policy', 'private_event_policy')
      ORDER BY revision.revision DESC`).all<ReadinessRevisionRow>(),
      db.prepare(`SELECT 1 AS ready FROM users owner
        JOIN protected_auth_identities identity ON identity.user_id = owner.id
        JOIN account_auth_credentials credential ON credential.user_id = owner.id
        WHERE owner.role = 'owner' AND owner.status = 'active' AND owner.is_synthetic = 0
          AND lower(owner.email) = lower(?) AND identity.auth_method = 'email_password'
          AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL
          AND credential.password_hash IS NOT NULL AND credential.email_verified_at IS NOT NULL
          AND credential.verified_email_hash = ?
          AND EXISTS (SELECT 1 FROM role_permissions permission WHERE permission.role = 'owner' AND permission.capability = '*')
        LIMIT 1`)
        .bind(ownerEmail, ownerEmailHash).first<{ ready: number }>(),
      db.prepare(`SELECT EXISTS (SELECT 1 FROM zones zone JOIN dining_tables table_row
          ON table_row.zone_id = zone.id AND table_row.is_synthetic = 0
          WHERE zone.is_synthetic = 0 AND zone.active = 1) AS configured,
        EXISTS (SELECT 1 FROM table_compatibility pair
          JOIN dining_tables first_table ON first_table.id = pair.first_table_id AND first_table.is_synthetic = 0
          JOIN dining_tables second_table ON second_table.id = pair.second_table_id AND second_table.is_synthetic = 0
          JOIN zones first_zone ON first_zone.id = first_table.zone_id AND first_zone.is_synthetic = 0 AND first_zone.active = 1
          JOIN zones second_zone ON second_zone.id = second_table.zone_id AND second_zone.is_synthetic = 0 AND second_zone.active = 1
          WHERE pair.is_synthetic = 0 AND pair.active = 1 AND first_table.zone_id = second_table.zone_id) AS hasCombination`)
        .first<{ configured: number; hasCombination: number }>(),
      db.prepare(`SELECT
        EXISTS (SELECT 1 FROM employee_records employee WHERE employee.is_synthetic = 0
          AND employee.employment_status NOT IN ('resigned', 'suspended')) AS roster,
        EXISTS (SELECT 1 FROM role_permissions WHERE role = 'owner' AND capability = '*')
          AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'employees:read')
          AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'employees:write')
          AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'dining:write')
          AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'service-days:manage')
          AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'privacy:read')
          AND NOT EXISTS (SELECT 1 FROM role_permissions WHERE role IN ('manager', 'marketing', 'staff')
            AND capability IN ('*', 'users:write', 'roles:write', 'identity:manage')) AS roleCapabilities,
        EXISTS (SELECT 1 FROM employee_records WHERE is_synthetic = 0 AND classification = 'S' AND employment_status NOT IN ('resigned', 'suspended'))
          AND EXISTS (SELECT 1 FROM employee_records WHERE is_synthetic = 0 AND classification = 'R' AND employment_status NOT IN ('resigned', 'suspended'))
          AND EXISTS (SELECT 1 FROM employee_records WHERE is_synthetic = 0 AND classification = 'C' AND employment_status NOT IN ('resigned', 'suspended')) AS fulfillmentRoles,
        EXISTS (SELECT 1 FROM employee_records employee JOIN users staff ON staff.id = employee.user_id
          JOIN employee_auth_credentials pin ON pin.employee_record_id = employee.id
            AND pin.activated_at IS NOT NULL AND pin.pin_salt IS NOT NULL AND pin.pin_hash IS NOT NULL
            AND pin.pin_iterations IS NOT NULL
          JOIN protected_auth_identities identity ON identity.user_id = staff.id AND identity.is_synthetic = 0
            AND identity.auth_method = 'employee_pin' AND identity.activated_at IS NOT NULL
          WHERE employee.is_synthetic = 0 AND employee.classification = 'R' AND employee.employment_status = 'active'
            AND staff.is_synthetic = 0 AND staff.role = 'staff' AND staff.status = 'active'
            AND staff.auth_provider = 'development') AS staffOrderingRoles`)
        .first<{ roster: number; roleCapabilities: number; fulfillmentRoles: number; staffOrderingRoles: number }>(),
      db.prepare(`SELECT
        (SELECT COUNT(DISTINCT item_revision.preparation_station) FROM menu_items item
          JOIN menu_item_revisions item_revision ON item_revision.item_id = item.id
            AND item_revision.revision = item.published_revision AND item_revision.state = 'published'
          JOIN menu_categories category ON category.id = item_revision.category_id
            AND category.is_synthetic = 0 AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
          JOIN menu_category_revisions category_revision ON category_revision.category_id = category.id
            AND category_revision.revision = category.published_revision AND category_revision.state = 'published' AND category_revision.active = 1
          WHERE item.is_synthetic = 0 AND item.archived_at IS NULL
            AND item_revision.available = 1 AND item_revision.sold_out = 0
            AND item_revision.preparation_station IN ('food', 'beverage')
            AND EXISTS (SELECT 1 FROM menu_translations t WHERE t.item_id = item.id AND t.revision = item_revision.revision AND t.locale = 'th-TH' AND t.state = 'published')
            AND EXISTS (SELECT 1 FROM menu_translations t WHERE t.item_id = item.id AND t.revision = item_revision.revision AND t.locale = 'en' AND t.state = 'published')
            AND EXISTS (SELECT 1 FROM menu_category_translations t WHERE t.category_id = category.id AND t.revision = category_revision.revision AND t.locale = 'th-TH' AND t.state = 'published')
            AND EXISTS (SELECT 1 FROM menu_category_translations t WHERE t.category_id = category.id AND t.revision = category_revision.revision AND t.locale = 'en' AND t.state = 'published')
        ) AS routedStations,
        EXISTS (SELECT 1 FROM zones zone JOIN dining_tables table_row ON table_row.zone_id = zone.id
          WHERE zone.is_synthetic = 0 AND zone.active = 1 AND table_row.is_synthetic = 0
            AND length(table_row.qr_locator) = 48) AS hasQrTable`)
        .first<{ routedStations: number; hasQrTable: number }>(),
      db.prepare(`SELECT
        EXISTS (SELECT 1 FROM privacy_data_inventory WHERE contains_personal_data = 1)
        AND NOT EXISTS (SELECT 1 FROM privacy_data_inventory inventory
          WHERE inventory.contains_personal_data = 1 AND NOT EXISTS (
            SELECT 1 FROM retention_policies policy JOIN users approving_owner ON approving_owner.id = policy.approved_by
            WHERE policy.record_type = inventory.record_type AND policy.is_synthetic = 0
              AND policy.state = 'active' AND policy.retention_days IS NOT NULL
              AND approving_owner.role = 'owner' AND approving_owner.is_synthetic = 0
          )) AS configured`)
        .first<{ configured: number }>(),
      db.prepare(`SELECT 1 AS configured FROM pages page
        JOIN page_publications publication ON publication.page_id = page.id AND publication.locale = 'th'
        JOIN content_page_revisions revision ON revision.id = publication.revision_id AND revision.page_id = page.id
        WHERE page.is_synthetic = 0 AND page.kind = 'page' AND page.archived_at IS NULL
          AND revision.is_synthetic = 0 AND revision.state = 'published' AND revision.approval_state = 'approved'
          AND EXISTS (SELECT 1 FROM placements placement
            JOIN media_asset_records asset ON asset.asset_id = placement.media_id
            JOIN users media_owner ON media_owner.id = asset.approval_actor AND media_owner.role = 'owner' AND media_owner.is_synthetic = 0
            JOIN media_derivatives derivative ON derivative.media_id = asset.asset_id
            WHERE placement.page_revision_id = revision.id AND asset.archived_at IS NULL
              AND asset.rights_state = 'approved' AND asset.owner_publication_status = 'approved')
        LIMIT 1`).first<{ configured: number }>(),
      db.prepare(`SELECT 1 AS configured FROM settings_revisions revision
        JOIN users author ON author.id = revision.author_id AND author.is_synthetic = 0
        WHERE revision.setting_key = 'restaurant_profile' AND revision.state = 'published'
          AND EXISTS (SELECT 1 FROM audit_events event JOIN users owner ON owner.id = event.actor_id
            AND owner.role = 'owner' AND owner.is_synthetic = 0
            WHERE event.entity_type = 'setting' AND event.entity_id = CAST(revision.revision AS TEXT)
              AND event.action = 'settings.restaurant.published') LIMIT 1`)
        .first<{ configured: number }>(),
      db.prepare(`SELECT
        EXISTS (SELECT 1 FROM campaigns campaign JOIN campaign_revisions revision
          ON revision.campaign_id = campaign.id AND revision.revision = campaign.revision AND revision.state = 'active'
          JOIN users approving_owner ON approving_owner.id = campaign.approved_by
          WHERE campaign.is_synthetic = 0 AND campaign.status = 'active' AND campaign.start_at <= ? AND campaign.end_at > ?
            AND approving_owner.role = 'owner' AND approving_owner.is_synthetic = 0)
        AND EXISTS (SELECT 1 FROM analytics_events WHERE is_synthetic = 0)
        AND EXISTS (SELECT 1 FROM daily_metrics metric JOIN daily_metric_revisions revision
          ON revision.daily_metric_id = metric.id AND revision.revision = metric.current_revision
          JOIN users approving_owner ON approving_owner.id = revision.approved_by AND approving_owner.role = 'owner' AND approving_owner.is_synthetic = 0
          WHERE metric.approved_revision = metric.current_revision AND revision.value_basis = 'actual'
            AND revision.approval_state = 'approved') AS configured`).bind(now, now).first<{ configured: number }>(),
    ]);
    const verifications = await db.prepare(`SELECT event.entity_id AS revisionId, MAX(event.occurred_at) AS verifiedAt
      FROM audit_events event JOIN users owner ON owner.id = event.actor_id AND owner.role = 'owner' AND owner.is_synthetic = 0
      WHERE event.entity_type = 'setting' AND event.action IN ('settings.preparation_stations.verified',
        'settings.restaurant_profile.verified',
        'settings.private_event_policy.verified') GROUP BY event.entity_id`).all<{ revisionId: string; verifiedAt: string }>();
    const destinationVerifications = await db.prepare(`SELECT event.entity_id AS revisionId, event.occurred_at AS verifiedAt,
        event.details_json AS detailsJson
      FROM audit_events event JOIN users owner ON owner.id = event.actor_id AND owner.role = 'owner' AND owner.is_synthetic = 0
      WHERE event.entity_type = 'setting' AND event.action = 'settings.restaurant_profile.payment_destination.verified'
      ORDER BY event.occurred_at DESC`).all<{ revisionId: string; verifiedAt: string; detailsJson: string }>();
    const latest = new Map<string, ReadinessRevisionRow>();
    const effective = new Map<string, ReadinessRevisionRow>();
    for (const row of rows.results ?? []) {
      if (!latest.has(row.settingKey)) latest.set(row.settingKey, row);
      if (row.state === 'published' && !effective.has(row.settingKey)) effective.set(row.settingKey, row);
    }
    const verifiedAt = new Map((verifications.results ?? []).map((row) => [row.revisionId, row.verifiedAt]));
    const destinationEvidence = new Map<string, { verifiedAt: string; detailsJson: string }>();
    for (const row of destinationVerifications.results ?? []) {
      if (!destinationEvidence.has(row.revisionId)) destinationEvidence.set(row.revisionId, row);
    }
    const categories = emptyReadinessCategories();
    categories["identity-security-access"] = {
      status: actualOwnerIdentity?.ready && runtimeEnv.PRODUCTION_SECURITY_REVIEW_APPROVED === "true"
        && runtimeEnv.PRODUCTION_OWNER_ACCESS_APPROVED === "true" && runtimeEnv.PRODUCTION_AUTH_ENABLED === "true"
        ? "verified" : actualOwnerIdentity?.ready ? "pending_verification" : "externally_blocked",
      revision: null, lastVerifiedAt: null,
    };
    categories["privacy-lifecycle"] = privacyLifecycle?.configured
      ? { status: runtimeEnv.PRIVACY_POLICY_APPROVED === "true" ? "approved" : "externally_blocked", revision: null, lastVerifiedAt: null }
      : { status: "missing", revision: null, lastVerifiedAt: null };
    categories["backup-continuity-handover"] = { status: "externally_blocked", revision: null, lastVerifiedAt: null };
    if (runtimeEnv.MEDIA && runtimeEnv.PRIVATE_MEDIA && runtimeEnv.BACKUPS) {
      categories["infrastructure-integrations"] = { status: "configured", revision: null, lastVerifiedAt: null };
    }
    const profile = latest.get("restaurant_profile");
    if (governanceEvidence && profile) {
      categories.governance = readinessCategory(profile, parseSettings(profile.valueJson) !== null, true,
        verifiedAt.get(profile.id) ?? null);
    }
    if (marketingBi?.configured) categories["marketing-bi"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (brandWebsite) categories["brand-media-website"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (rmsLayout?.configured && rmsLayout.hasCombination) categories["zones-tables-dining"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.roster) categories["employee-roster"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.roleCapabilities) categories["role-capabilities"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.staffOrderingRoles) categories["staff-ordering-roles"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.fulfillmentRoles) categories["fulfillment-roles"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.roster && employeeConfiguration.roleCapabilities) {
      categories["employees-permissions"] = { status: "configured", revision: null, lastVerifiedAt: null };
    }
    if (profile) {
      const settings = parseSettings(profile.valueJson);
      const profileVerified = verifiedAt.get(profile.id) ?? null;
      categories["business-identity"] = readinessCategory(profile, settings !== null,
        settings !== null && isRestaurantProfileConfigured(settings), profileVerified);
      categories["billing-settlement-evidence"] = paymentReadiness(profile, settings, profileVerified,
        destinationEvidence.get(profile.id) ?? null);
    }
    const station = latest.get("preparation_stations");
    const serviceProfile = effective.get("restaurant_profile") ?? profile;
    const serviceRows = [station, serviceProfile].filter((row): row is ReadinessRevisionRow => Boolean(row));
    const preparationReadiness: ReadinessCategory[] = [];
    if (station) {
      const stations = parsePreparationStations(station.valueJson);
      preparationReadiness.push(readinessCategory(station, stations !== null,
        stations !== null && isPreparationStationsConfigured(stations), verifiedAt.get(station.id) ?? null));
    }
    if (serviceProfile) {
      const settings = parseSettings(serviceProfile.valueJson);
      preparationReadiness.push(
        readinessCategory(serviceProfile, settings !== null, Boolean(settings && settings.icePolicy.mode !== "unconfigured"
          && settings.takeawayPackagingPolicy.mode !== "unconfigured"), verifiedAt.get(serviceProfile.id) ?? null),
      );
    }
    if (preparationReadiness.length) categories["preparation-delivery-cleaning"] = combineReadiness(...preparationReadiness);
    if (serviceRows.length) categories["dashboards-ipad-cms"] = combineReadiness(...serviceRows.map((row) => {
      const settings = row.settingKey === "restaurant_profile" ? parseSettings(row.valueJson) : parsePreparationStations(row.valueJson);
      return readinessCategory(row, settings !== null, settings !== null, verifiedAt.get(row.id) ?? null);
    }));
    const reservation = latest.get("reservation_policy");
    const event = latest.get("private_event_policy");
    if (reservation && event) {
      const reservationSettings = parseReservationPolicy(reservation.valueJson);
      const eventSettings = parsePrivateEventDepositPolicy(event.valueJson);
      categories["reservations-events"] = combineReadiness(
        readinessCategory(reservation, reservationSettings !== null, reservationSettings !== null, verifiedAt.get(reservation.id) ?? null),
        readinessCategory(event, eventSettings !== null, Boolean(eventSettings && eventSettings.mode !== "unconfigured"), verifiedAt.get(event.id) ?? null),
      );
    }
    const effectiveProfile = effective.get("restaurant_profile");
    if (effectiveProfile && !parseSettings(effectiveProfile.valueJson)) {
      categories["qr-orders-service"] = { status: "invalid", revision: null, lastVerifiedAt: null };
    } else if (qrOrderSources?.routedStations === 2 && qrOrderSources.hasQrTable) {
      categories["qr-orders-service"] = { status: "configured", revision: null, lastVerifiedAt: null };
    }
    context.header("Cache-Control", "no-store");
    return context.json(AdminConfigurationReadinessSchema.parse({
      configuration: { schemaVersion: "0.2.0", environment: runtimeEnv.APP_ENV, categories },
      providers: [
        { provider: "resend", adapterStatus: "installed",
          status: maskedProviderStatus(context.env, ["RESEND_DELIVERY_ENABLED", "RESERVATION_EMAIL_DELIVERY_ENABLED", "AUTH_EMAIL_LIVE_ENABLED", "SYSTEM_NOTIFICATION_DELIVERY_ENABLED"], ["RESEND_API_KEY", "RESEND_REPLY_TO", "SYSTEM_NOTIFICATION_RECIPIENT", "NONNA_APPLICATION_BASE_URL"]),
          setupUrl: "https://resend.com/domains" },
        { provider: "line", adapterStatus: "installed",
          status: maskedProviderStatus(context.env, ["LINE_DELIVERY_ENABLED"], ["LINE_CHANNEL_ACCESS_TOKEN", "LINE_RECIPIENT_ID", "NONNA_APPLICATION_BASE_URL"]),
          setupUrl: "https://developers.line.biz/console/" },
      ],
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Configuration readiness is temporarily unavailable.", 503);
  }
}

businessSettingsApi.get("/admin/configuration/readiness", async (context) => {
  const access = await restaurantProfileActor(context, "settings:read");
  if (access instanceof Response) return access;
  if (!access.synthetic) return protectedConfigurationReadiness(context);
  const now = new Date().toISOString();
  const [rows, verifications, rmsLayout, employeeConfiguration, qrOrderSources, privacyLifecycle, brandWebsite, governanceEvidence, marketingBi] = await Promise.all([
    context.env.DB!.prepare(`SELECT id, setting_key AS settingKey, revision, state, value_json AS valueJson
    FROM settings_revisions WHERE setting_key IN ('restaurant_profile', 'preparation_stations', 'reservation_policy', 'private_event_policy') ORDER BY revision DESC`)
      .all<ReadinessRevisionRow>(),
    context.env.DB!.prepare(`SELECT event.entity_id AS revisionId, MAX(event.occurred_at) AS verifiedAt FROM audit_events event
      JOIN users actor ON actor.id = event.actor_id AND actor.role = 'owner'
      WHERE event.entity_type = 'setting' AND event.action IN ('settings.preparation_stations.verified', 'settings.restaurant_profile.verified', 'settings.private_event_policy.verified') GROUP BY event.entity_id`)
      .all<{ revisionId: string; verifiedAt: string }>(),
    context.env.DB!.prepare(`SELECT 1 AS configured FROM zones
      JOIN dining_tables ON dining_tables.zone_id = zones.id
      WHERE zones.is_synthetic = 1 AND zones.active = 1 AND dining_tables.is_synthetic = 1 LIMIT 1`)
      .first<{ configured: number }>(),
    context.env.DB!.prepare(`SELECT
      EXISTS (SELECT 1 FROM employee_records employee WHERE employee.is_synthetic = 1
        AND employee.employment_status NOT IN ('resigned', 'suspended')) AS roster,
      EXISTS (SELECT 1 FROM role_permissions WHERE role = 'owner' AND capability = '*')
        AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'employees:read')
        AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'employees:write')
        AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'dining:write')
        AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'service-days:manage')
        AND EXISTS (SELECT 1 FROM role_permissions WHERE role = 'manager' AND capability = 'privacy:read')
        AND NOT EXISTS (SELECT 1 FROM role_permissions WHERE role IN ('manager', 'marketing', 'staff')
          AND capability IN ('*', 'users:write', 'roles:write', 'identity:manage')) AS roleCapabilities,
      EXISTS (SELECT 1 FROM employee_records WHERE is_synthetic = 1 AND classification = 'S' AND employment_status NOT IN ('resigned', 'suspended'))
        AND EXISTS (SELECT 1 FROM employee_records WHERE is_synthetic = 1 AND classification = 'R' AND employment_status NOT IN ('resigned', 'suspended'))
        AND EXISTS (SELECT 1 FROM employee_records WHERE is_synthetic = 1 AND classification = 'C' AND employment_status NOT IN ('resigned', 'suspended')) AS fulfillmentRoles,
      EXISTS (SELECT 1 FROM employee_records employee JOIN users staff ON staff.id = employee.user_id
        JOIN employee_auth_credentials pin ON pin.employee_record_id = employee.id
          AND pin.activated_at IS NOT NULL AND pin.pin_salt IS NOT NULL AND pin.pin_hash IS NOT NULL
          AND pin.pin_iterations IS NOT NULL
        WHERE employee.is_synthetic = 1 AND employee.classification = 'R' AND employee.employment_status = 'active'
          AND staff.is_synthetic = 1 AND staff.role = 'staff' AND staff.status = 'active'
          AND staff.auth_provider = 'development') AS staffOrderingRoles`)
      .first<{ roster: number; roleCapabilities: number; fulfillmentRoles: number; staffOrderingRoles: number }>(),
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
  const destinationVerifications = await context.env.DB!.prepare(`SELECT event.entity_id AS revisionId, event.occurred_at AS verifiedAt,
      event.details_json AS detailsJson
    FROM audit_events event JOIN users actor ON actor.id = event.actor_id AND actor.role = 'owner'
    WHERE event.entity_type = 'setting' AND event.action = 'settings.restaurant_profile.payment_destination.verified'
    ORDER BY event.occurred_at DESC`).all<{ revisionId: string; verifiedAt: string; detailsJson: string }>();
  const destinationVerificationEvidence = new Map<string, { verifiedAt: string; detailsJson: string }>();
  for (const verification of destinationVerifications.results ?? []) {
    if (!destinationVerificationEvidence.has(verification.revisionId)) {
      destinationVerificationEvidence.set(verification.revisionId, { verifiedAt: verification.verifiedAt, detailsJson: verification.detailsJson });
    }
  }
  const latest = new Map<string, ReadinessRevisionRow>();
  const effective = new Map<string, ReadinessRevisionRow>();
  for (const row of rows.results ?? []) {
    if (!latest.has(row.settingKey)) latest.set(row.settingKey, row);
    if (row.state === "published" && !effective.has(row.settingKey)) effective.set(row.settingKey, row);
  }
  const categories = emptyReadinessCategories();
  categories["identity-security-access"] = { status: "externally_blocked", revision: null, lastVerifiedAt: null };
  categories["backup-continuity-handover"] = { status: "externally_blocked", revision: null, lastVerifiedAt: null };
  if (context.env.DB && context.env.MEDIA && context.env.PRIVATE_MEDIA) {
    categories["infrastructure-integrations"] = { status: "configured", revision: null, lastVerifiedAt: null };
  }
  const profile = latest.get("restaurant_profile");
  if (governanceEvidence && profile) {
    categories.governance = readinessCategory(profile, parseSettings(profile.valueJson) !== null, true,
      verificationTimes.get(profile.id) ?? null);
  }
  if (marketingBi?.configured) categories["marketing-bi"] = { status: "configured", revision: null, lastVerifiedAt: null };
  if (brandWebsite) categories["brand-media-website"] = { status: "configured", revision: null, lastVerifiedAt: null };
  if (privacyLifecycle?.configured) categories["privacy-lifecycle"] = { status: "configured", revision: null, lastVerifiedAt: null };
  if (rmsLayout) categories["zones-tables-dining"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.roster) categories["employee-roster"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.roleCapabilities) categories["role-capabilities"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.staffOrderingRoles) categories["staff-ordering-roles"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.fulfillmentRoles) categories["fulfillment-roles"] = { status: "configured", revision: null, lastVerifiedAt: null };
    if (employeeConfiguration?.roster && employeeConfiguration.roleCapabilities) {
      categories["employees-permissions"] = { status: "configured", revision: null, lastVerifiedAt: null };
    }
  const cmsSettings = [latest.get("restaurant_profile"), latest.get("preparation_stations")].filter((row): row is ReadinessRevisionRow => Boolean(row));
  if (cmsSettings.length) {
    categories["dashboards-ipad-cms"] = combineReadiness(...cmsSettings.map((row) => {
      const valid = row.settingKey === "restaurant_profile" ? parseSettings(row.valueJson) !== null : parsePreparationStations(row.valueJson) !== null;
      return readinessCategory(row, valid, valid, verificationTimes.get(row.id) ?? null);
    }));
  }
  const effectiveProfile = effective.get("restaurant_profile");
  if (effectiveProfile && !parseSettings(effectiveProfile.valueJson)) {
    categories["qr-orders-service"] = { status: "invalid", revision: null, lastVerifiedAt: null };
  } else if (qrOrderSources?.routedStations === 2 && qrOrderSources.hasQrTable) {
    categories["qr-orders-service"] = { status: "configured", revision: null, lastVerifiedAt: null };
  }
  if (profile) {
    const settings = parseSettings(profile.valueJson);
    categories["business-identity"] = readinessCategory(
      profile, settings !== null, settings !== null && isRestaurantProfileConfigured(settings), verificationTimes.get(profile.id) ?? null,
    );
    categories["billing-settlement-evidence"] = paymentReadiness(profile, settings,
      verificationTimes.get(profile.id) ?? null, destinationVerificationEvidence.get(profile.id) ?? null);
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
      { provider: "resend", adapterStatus: "installed",
        status: maskedProviderStatus(context.env, ["RESEND_DELIVERY_ENABLED", "RESERVATION_EMAIL_DELIVERY_ENABLED", "AUTH_EMAIL_LIVE_ENABLED", "SYSTEM_NOTIFICATION_DELIVERY_ENABLED"], ["RESEND_API_KEY", "RESEND_REPLY_TO", "SYSTEM_NOTIFICATION_RECIPIENT", "NONNA_APPLICATION_BASE_URL"]),
        setupUrl: "https://resend.com/domains" },
      { provider: "line", adapterStatus: "installed",
        status: maskedProviderStatus(context.env, ["LINE_DELIVERY_ENABLED"], ["LINE_CHANNEL_ACCESS_TOKEN", "LINE_RECIPIENT_ID", "NONNA_APPLICATION_BASE_URL"]),
        setupUrl: "https://developers.line.biz/console/" },
    ],
  }));
});

export function maskedProviderStatus(env: unknown, deliveryFlags: readonly string[], requiredBindings: readonly string[]) {
  if (!env || typeof env !== "object") return "missing" as const;
  const bindings = env as Record<string, unknown>;
  const deliveryEnabled = deliveryFlags.some((flag) => bindings[flag] === "true");
  const configured = requiredBindings.map((name) => typeof bindings[name] === "string" && Boolean((bindings[name] as string).trim()));
  const count = configured.filter(Boolean).length;
  if (count === 0) return deliveryEnabled ? "externally_blocked" as const : "missing" as const;
  if (count < requiredBindings.length) return "externally_blocked" as const;
  return deliveryEnabled ? "pending_verification" as const : "configured" as const;
}

type RestaurantProfileAccess = { actor: Actor; synthetic: boolean };

async function readProtectedQrOrderingSuspension(db: D1Database) {
  const state = await readOperationalEmergency(db, false);
  if (!state) return null;
  return ProtectedQrOrderingSuspensionSchema.parse({ configured: state.configured,
    suspended: state.configured ? state.suspendedModules.includes("guest_ordering") : null, revision: state.revision });
}

async function operationalEmergencyActor(context: RequestContext, mutation: boolean) {
  const capability = mutation ? "settings:write" : "settings:read";
  if (context.env.APP_ENV === "development") {
    const actor = await settingsActor(context, capability, mutation);
    return actor instanceof Response ? actor : { actor, synthetic: true };
  }
  const actor = await getProtectedActor(context, true, capability, mutation, "configuration");
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner" && actor.user.role !== "manager") {
    return apiFailure(context, "FORBIDDEN", "This account cannot manage operational safety.", 403);
  }
  return { actor, synthetic: false };
}

async function updateOperationalEmergency(context: RequestContext, legacyQrControl = false) {
  const access = await operationalEmergencyActor(context, true);
  if (access instanceof Response) return access;
  const body = await readJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
    "Check the operational safety update.", body.kind === "large" ? 413 : 400);
  const db = context.env.DB!;
  const current = await readOperationalEmergency(db, access.synthetic);
  if (!current) return apiFailure(context, "SERVICE_UNAVAILABLE", "Operational safety status is unavailable.", 503);
  let input: ReturnType<typeof OperationalEmergencyInputSchema.parse>;
  if (legacyQrControl) {
    const parsed = QrOrderingSuspensionInputSchema.safeParse(body.value);
    if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the QR ordering safety update.", 422);
    if (parsed.data.expectedRevision !== current.revision) {
      return apiFailure(context, "CONFLICT", "Operational safety status changed. Reload it before continuing.", 409);
    }
    const suspendedModules = new Set(current.suspendedModules);
    if (parsed.data.suspended) suspendedModules.add("guest_ordering");
    else suspendedModules.delete("guest_ordering");
    const modules = [...suspendedModules];
    input = OperationalEmergencyInputSchema.parse({ expectedRevision: current.revision, suspendedModules: modules,
      reasonCode: modules.length ? current.reasonCode ?? "other" : null });
  } else {
    const parsed = OperationalEmergencyInputSchema.safeParse(body.value);
    if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the operational safety update.", 422);
    input = parsed.data;
  }
  if (input.expectedRevision !== current.revision) {
    return apiFailure(context, "CONFLICT", "Operational safety status changed. Reload it before continuing.", 409);
  }
  if (!access.synthetic && !current.configured && access.actor.user.role !== "owner") {
    return apiFailure(context, "FORBIDDEN", "Only the owner can initialize operational safety controls.", 403);
  }
  const previouslySuspended = new Set(current.suspendedModules);
  const nextSuspended = new Set(input.suspendedModules);
  const removesSuspension = [...previouslySuspended].some((module) => !nextSuspended.has(module));
  if (!access.synthetic && access.actor.user.role !== "owner" && removesSuspension) {
    return apiFailure(context, "FORBIDDEN", "Only the owner can resume a suspended module.", 403);
  }

  const global = await db.prepare(`SELECT MAX(revision) AS revision FROM settings_revisions WHERE setting_key = ?`)
    .bind(OPERATIONAL_EMERGENCY_SETTING_KEY).first<{ revision: number | null }>();
  const globalRevision = global?.revision ?? 0;
  const revision = globalRevision + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const valueJson = JSON.stringify({ suspendedModules: input.suspendedModules, reasonCode: input.reasonCode });
  const scopePredicate = access.synthetic
    ? "COALESCE((SELECT author.is_synthetic FROM users author WHERE author.id = candidate.author_id), 1) = 1"
    : "EXISTS (SELECT 1 FROM users author WHERE author.id = candidate.author_id AND author.is_synthetic = 0)";
  const auditAction = !current.configured ? "operational.emergency.initialized"
    : input.suspendedModules.length === 0 ? "operational.emergency.resumed"
      : current.suspendedModules.length === 0 ? "operational.emergency.suspended" : "operational.emergency.updated";
  try {
    const results = await db.batch<{ id: string }>([
      db.prepare(`INSERT INTO settings_revisions
        (id, setting_key, revision, value_json, state, author_id, created_at, published_at)
        SELECT ?, ?, ?, ?, 'published', ?, ?, ?
        WHERE COALESCE((SELECT MAX(revision) FROM settings_revisions WHERE setting_key = ?), 0) = ?
          AND COALESCE((SELECT MAX(candidate.revision) FROM settings_revisions candidate
            WHERE candidate.setting_key = ? AND candidate.state = 'published' AND ${scopePredicate}), 0) = ?
        RETURNING id`)
        .bind(id, OPERATIONAL_EMERGENCY_SETTING_KEY, revision, valueJson, access.actor.user.id, now, now,
          OPERATIONAL_EMERGENCY_SETTING_KEY, globalRevision, OPERATIONAL_EMERGENCY_SETTING_KEY, current.revision),
      db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'setting', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM settings_revisions WHERE id = ? AND setting_key = ?
          AND revision = ? AND state = 'published') RETURNING id`)
        .bind(crypto.randomUUID(), access.actor.user.id, auditAction, OPERATIONAL_EMERGENCY_SETTING_KEY,
          context.get("requestId"), now,
          JSON.stringify({ suspendedModules: input.suspendedModules, reasonCode: input.reasonCode, revision }),
          id, OPERATIONAL_EMERGENCY_SETTING_KEY, revision),
    ]);
    if (results[0]?.results?.[0]?.id !== id || results[1]?.results?.[0]?.id === undefined) {
      return apiFailure(context, "CONFLICT", "Operational safety status changed. Reload it before continuing.", 409);
    }
  } catch {
    return apiFailure(context, "CONFLICT", "Operational safety status could not be saved.", 409);
  }
  if (legacyQrControl) {
    const suspended = input.suspendedModules.includes("guest_ordering");
    return context.json(access.synthetic
      ? QrOrderingSuspensionSchema.parse({ suspended, revision })
      : ProtectedQrOrderingSuspensionSchema.parse({ configured: true, suspended, revision }));
  }
  return context.json(OperationalEmergencyStateSchema.parse({ configured: true, revision,
    suspendedModules: input.suspendedModules, reasonCode: input.reasonCode, updatedAt: now }));
}

async function restaurantProfileActor(context: RequestContext, capability: "settings:read" | "settings:write", mutation = false): Promise<RestaurantProfileAccess | Response> {
  if (isLocalDevelopment(context)) {
    const actor = await settingsActor(context, capability, mutation);
    return actor instanceof Response ? actor : { actor, synthetic: true };
  }
  const actor = await getProtectedActor(context, String(context.env.PROTECTED_CMS_ENABLED) === "true", capability, mutation, "configuration");
  return actor instanceof Response ? actor : { actor, synthetic: false };
}

async function restaurantProfileOwner(context: RequestContext, mutation = false): Promise<RestaurantProfileAccess | Response> {
  const access = await restaurantProfileActor(context, "settings:write", mutation);
  if (access instanceof Response) return access;
  if (access.actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can verify and publish restaurant settings.", 403);
  return access;
}

function settingRevisionScope(alias: string, synthetic: boolean) {
  return `COALESCE((SELECT author.is_synthetic FROM users author WHERE author.id = ${alias}.author_id), 1) = ${Number(synthetic)}`;
}

async function settingsActor(context: RequestContext, capability: "settings:read" | "settings:write", mutation = false) {
  if (context.env.APP_ENV !== "development" || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local administration workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot manage these settings.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

async function websiteNavigationActor(context: RequestContext, capability: "content:read" | "content:write", mutation = false, ownerOnly = false): Promise<{ actor: Actor; synthetic: boolean } | Response> {
  if (context.env.APP_ENV === "development") {
    if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
    const actor = await getActor(context);
    if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local administration workspace.", 401);
    if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot manage website navigation.", 403);
    if (ownerOnly && actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can verify and publish website navigation.", 403);
    if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
    return { actor, synthetic: true };
  }
  const actor = await getProtectedActor(context, String(context.env.PROTECTED_CMS_ENABLED) === "true", capability, mutation, "configuration");
  if (actor instanceof Response) return actor;
  if (ownerOnly && actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can verify and publish website navigation.", 403);
  return { actor, synthetic: false };
}

function emptySettings(): RestaurantSettings {
  return RestaurantSettingsSchema.parse({
    displayNameTh: null, displayNameEn: null, phone: null, email: null, addressTh: null, addressEn: null,
    directionsUrl: null, parkingInstructionsTh: null, parkingInstructionsEn: null, openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown", opensAt: null, closesAt: null })), dateOverrides: [],
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null }, enabledLanguages: ["th", "en"], orderingDeviceLimit: 20,
    reservationRequestsEnabled: false, paymentPolicy: PaymentPolicySchema.parse({}), emailNotificationsEnabled: false, lineNotificationsEnabled: false,
    privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  });
}

async function isPublishedOrderableMenuItem(db: D1Database, itemId: string, synthetic = true): Promise<boolean> {
  const item = await db.prepare(`SELECT item.id FROM menu_items item
    JOIN menu_item_revisions revision ON revision.item_id = item.id
      AND revision.revision = item.published_revision AND revision.state = 'published'
    JOIN menu_categories category ON category.id = revision.category_id
      AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
    JOIN menu_category_revisions category_revision ON category_revision.category_id = category.id
      AND category_revision.revision = category.published_revision AND category_revision.state = 'published' AND category_revision.active = 1
    WHERE item.id = ? AND item.is_synthetic = ? AND category.is_synthetic = ?
      AND item.archived_at IS NULL AND revision.preparation_station IN ('food', 'beverage')
      AND EXISTS (SELECT 1 FROM menu_translations translation WHERE translation.item_id = item.id
        AND translation.revision = revision.revision AND translation.state = 'published' AND translation.locale = 'th-TH')
    LIMIT 1`).bind(itemId, Number(synthetic), Number(synthetic)).first<{ id: string }>();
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
    paymentPolicy: PaymentPolicySchema.parse({}),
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
  type Status = AdminConfigurationReadiness["configuration"]["categories"]["governance"]["status"];
  const order: Record<Status, number> = {
    invalid: -1, missing: 0, externally_blocked: 1, pending_verification: 2, configured: 3, verified: 4, approved: 5,
  };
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
    "employee-roster": missing(),
    "role-capabilities": missing(),
    "staff-ordering-roles": missing(),
    "fulfillment-roles": missing(),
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
      : verifiedAt && (row.state === "approved" || row.state === "published") ? "approved" as const
        : verifiedAt ? "verified" as const
          : row.state === "approved" || row.state === "published" || row.state === "draft" ? "pending_verification" as const
            : "configured" as const;
  return { status, revision: row.revision, lastVerifiedAt: verifiedAt };
}

function isPaymentPolicyConfigured(policy: RestaurantSettings["paymentPolicy"]) {
  if (!policy.acceptedMethods.some((method) => method === "bank_transfer" || method === "promptpay")) return true;
  const destination = policy.destination;
  const bankConfigured = !policy.acceptedMethods.includes("bank_transfer")
    || Boolean((destination.bankName && destination.accountHolderName && destination.accountNumber) || policy.officialQrMediaAssetId);
  const promptPayConfigured = !policy.acceptedMethods.includes("promptpay")
    || Boolean((destination.promptPayIdentifier && destination.accountHolderName) || policy.officialQrMediaAssetId);
  return bankConfigured && promptPayConfigured;
}

function verifiedDestinationMethods(detailsJson: string | null, revision: number): string[] {
  if (!detailsJson) return [];
  try {
    const details = JSON.parse(detailsJson) as { revision?: unknown; verifiedMethods?: unknown; verification?: unknown };
    if (details.revision !== revision || details.verification !== "owner_attested_external_check"
      || !Array.isArray(details.verifiedMethods) || details.verifiedMethods.length < 1 || details.verifiedMethods.length > 2
      || details.verifiedMethods.some((method) => method !== "bank_transfer" && method !== "promptpay")
      || new Set(details.verifiedMethods).size !== details.verifiedMethods.length) return [];
    return details.verifiedMethods as string[];
  } catch { return []; }
}

function isTaxConfigurationValid(tax: RestaurantSettings["paymentPolicy"]["tax"], vatRatePercent: number | null) {
  if (tax.registrationStatus === "unconfigured") return true;
  if (tax.registrationStatus === "not_registered") return tax.treatment === "not_applicable" && vatRatePercent === null;
  return Boolean(tax.taxpayerId && (tax.registeredNameTh || tax.registeredNameEn)
    && (tax.registeredAddressTh || tax.registeredAddressEn)
    && ["vat_inclusive", "vat_exclusive"].includes(tax.treatment)
    && vatRatePercent !== null);
}

function paymentReadiness(row: ReadinessRevisionRow, settings: RestaurantSettings | null, profileVerifiedAt: string | null,
  destinationEvidence: { verifiedAt: string; detailsJson: string } | null) {
  if (!settings) return readinessCategory(row, false, false, profileVerifiedAt);
  const requiredMethods = settings.paymentPolicy.acceptedMethods
    .filter((method): method is "bank_transfer" | "promptpay" => method === "bank_transfer" || method === "promptpay").sort();
  const auditedMethods = verifiedDestinationMethods(destinationEvidence?.detailsJson ?? null, row.revision).sort();
  const destinationVerifiedAt = requiredMethods.length > 0 && requiredMethods.join(",") === auditedMethods.join(",")
    ? destinationEvidence?.verifiedAt ?? null : null;
  const lastVerifiedAt = [profileVerifiedAt, destinationVerifiedAt].filter((value): value is string => value !== null).sort().at(-1) ?? null;
  if (!settings.paymentPolicy.acceptedMethods.length) return readinessCategory(row, true, false, lastVerifiedAt);
  if (!isPaymentPolicyConfigured(settings.paymentPolicy)) {
    return { status: "missing" as const, revision: row.revision, lastVerifiedAt };
  }
  if (settings.paymentPolicy.tax.registrationStatus === "unconfigured") {
    return { status: "pending_verification" as const, revision: row.revision, lastVerifiedAt };
  }
  if (!isTaxConfigurationValid(settings.paymentPolicy.tax, settings.paymentPolicy.vatRatePercent)) {
    return { status: "missing" as const, revision: row.revision, lastVerifiedAt };
  }
  if (!isReceiptConfigurationComplete(settings.paymentPolicy.receipt)) {
    return { status: "missing" as const, revision: row.revision, lastVerifiedAt };
  }
  const transferSelected = settings.paymentPolicy.acceptedMethods.some((method) => method === "bank_transfer" || method === "promptpay");
  if (settings.paymentPolicy.tax.registrationStatus === "registered") {
    return { status: "pending_verification" as const, revision: row.revision, lastVerifiedAt };
  }
  if (transferSelected) {
    if (!destinationVerifiedAt || !profileVerifiedAt) {
      return { status: "pending_verification" as const, revision: row.revision, lastVerifiedAt };
    }
    return { status: row.state === "published" ? "approved" as const : "verified" as const,
      revision: row.revision, lastVerifiedAt };
  }
  if (settings.paymentPolicy.acceptedMethods.every((method) => method === "cash")) {
    return { status: row.state === "published" ? "configured" as const : "pending_verification" as const,
      revision: row.revision, lastVerifiedAt };
  }
  return readinessCategory(row, true, true, lastVerifiedAt);
}

function isReceiptConfigurationComplete(receipt: RestaurantSettings["paymentPolicy"]["receipt"]) {
  return Boolean((receipt.displayNameTh || receipt.displayNameEn) && receipt.paperWidthMm !== null
    && receipt.manualFallbackEnabled !== null
    && (receipt.manualFallbackEnabled === false || receipt.manualFallbackInstructionsTh || receipt.manualFallbackInstructionsEn));
}

function audit(context: RequestContext, actorId: string, action: string, revision: number, state: string, now: string, synthetic: boolean) {
  return context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'setting', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM settings_revisions current WHERE current.setting_key = 'restaurant_profile' AND current.revision = ? AND current.state = ?
        AND ${settingRevisionScope("current", synthetic)})`)
    .bind(crypto.randomUUID(), actorId, action, String(revision), context.get("requestId"), now,
      JSON.stringify({ revision, environment: synthetic ? "synthetic" : "protected_actual" }), revision, state);
}

function configurationAudit(context: RequestContext, actorId: string, action: string, revision: number, state: string, now: string, rowId: string, synthetic: boolean) {
  return context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'setting', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM settings_revisions current WHERE current.id = ? AND current.setting_key = 'preparation_stations'
        AND current.revision = ? AND current.state = ? AND ${settingRevisionScope("current", synthetic)})`)
    .bind(crypto.randomUUID(), actorId, action, String(revision), context.get("requestId"), now,
      JSON.stringify({ revision, environment: synthetic ? "synthetic" : "protected_actual" }), rowId, revision, state);
}

function websiteNavigationAudit(context: RequestContext, actorId: string, action: string, rowId: string, revision: number, state: string, now: string, synthetic: boolean) {
  return context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'setting', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM settings_revisions WHERE id = ? AND setting_key = 'website_navigation' AND revision = ? AND state = ?)`)
    .bind(crypto.randomUUID(), actorId, action, rowId, context.get("requestId"), now, JSON.stringify({ revision, source: synthetic ? "synthetic" : "actual" }), rowId, revision, state);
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
