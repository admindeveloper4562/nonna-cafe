import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { join, resolve } from "node:path";
import { RestaurantSettingsSchema } from "../../packages/contracts/src";
import worker from "../../src/worker";
import { digest } from "../../src/modules/auth";
import { deriveSecretHash, toHex } from "../../src/modules/employee-auth";
import { evaluateRuntimePolicy, productionOperationAuthorized } from "../../src/runtime/environment-policy";
import { runtimeModules } from "../../src/runtime/module-registry";

type EmailMessage = { idempotencyKey: string; to: string[]; subject: string; text: string };

class SqliteD1Statement {
  constructor(private readonly database: DatabaseSync, readonly sql: string, readonly values: SQLInputValue[] = []) {}

  bind(...values: SQLInputValue[]) {
    return new SqliteD1Statement(this.database, this.sql, values);
  }

  async first<T>() {
    return (this.database.prepare(this.sql).get(...this.values) as T | undefined) ?? null;
  }

  async all<T>() {
    return { results: this.database.prepare(this.sql).all(...this.values) as T[], success: true };
  }

  async run() {
    const result = this.database.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function asD1(database: DatabaseSync): D1Database {
  return {
    prepare(sql: string) {
      return new SqliteD1Statement(database, sql) as unknown as D1PreparedStatement;
    },
    async batch(statements: D1PreparedStatement[]) {
      database.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const statement of statements as unknown as SqliteD1Statement[]) results.push(await statement.run());
        database.exec("COMMIT");
        return results;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
}

const databases: DatabaseSync[] = [];
const migrationDirectory = resolve(process.cwd(), "migrations");
const host = "https://nonna.example.test";
const ownerEmail = "first-owner@example.test";
const ownerPassword = "isolated-owner-password";

function configuration() {
  return RestaurantSettingsSchema.parse({
    displayNameTh: "ร้านทดสอบแบบแยก",
    displayNameEn: "Isolated setup test",
    phone: null,
    email: null,
    addressTh: null,
    addressEn: null,
    directionsUrl: null,
    openingHours: Array.from({ length: 7 }, (_, weekday) => ({
      weekday, status: "closed", opensAt: null, closesAt: null,
    })),
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null },
    enabledLanguages: ["th", "en"],
    reservationRequestsEnabled: false,
    paymentPolicy: {},
    emailNotificationsEnabled: false,
    lineNotificationsEnabled: false,
    privacyContact: null,
    privacyNoticeUrl: null,
  });
}

function request(
  path: string,
  env: Env,
  options: { method?: string; body?: unknown; origin?: string; cookie?: string; csrf?: string } = {},
) {
  const headers = new Headers({
    Origin: options.origin ?? host,
    ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
    ...(options.cookie ? { Cookie: options.cookie } : {}),
    ...(options.csrf ? { "X-CSRF-Token": options.csrf } : {}),
  });
  return worker.request(`${host}${path}`, {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  }, env);
}

async function createIsolatedDatabase() {
  const database = new DatabaseSync(":memory:");
  databases.push(database);
  database.exec("PRAGMA foreign_keys = ON");
  const migrations = readdirSync(migrationDirectory).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
  database.exec("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, applied_at INTEGER NOT NULL)");
  const appliedMigration = database.prepare("INSERT INTO d1_migrations (name, applied_at) VALUES (?, ?)");
  for (const [index, migration] of migrations.entries()) {
    database.exec(readFileSync(join(migrationDirectory, migration), "utf8"));
    appliedMigration.run(migration, index + 1);
  }
  return { database, migrations };
}

function environment(database: DatabaseSync, messages: EmailMessage[]) {
  return {
    APP_ENV: "test",
    APP_LIFECYCLE: "unconfigured",
    DATA_PROVENANCE: "actual",
    RESOURCE_SCOPE: "disposable",
    TEST_RESOURCE_SCOPE: "disposable",
    DEV_AUTH_ENABLED: "false",
    PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_CMS_ENABLED: "true",
    PROTECTED_OWNER_EMAIL: ownerEmail,
    DB: asD1(database),
    ASSETS: { fetch: async () => new Response("owner application shell") },
    AUTH_EMAIL_SINK: {
      async sendEmail(message: EmailMessage) {
        messages.push(message);
        return { accepted: true as const };
      },
    },
  } as unknown as Env;
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("isolated production-equivalent foundation acceptance", () => {
  it("boots a clean database, establishes an owner session, and resumes persisted CMS setup behind fail-closed gates", async () => {
    const { database, migrations } = await createIsolatedDatabase();
    // Pin the ordered migration inventory for this foundation checkpoint.
    const expectedMigrations = [
      "0001_content_media.sql",
      "0002_persistent_platform.sql",
      "0003_media_catalog_metadata.sql",
      "0004_media_studio_workflow.sql",
      "0005_menu_categories.sql",
      "0006_media_browser_uploads.sql",
      "0007_media_replacements.sql",
      "0008_media_replacement_projection.sql",
      "0009_reservations.sql",
      "0010_feedback_notifications.sql",
      "0011_user_revisions.sql",
      "0012_reservation_schedule_revisions.sql",
      "0013_campaigns.sql",
      "0014_content_calendar.sql",
      "0015_content_studio_fields.sql",
      "0016_campaign_offers_vouchers.sql",
      "0017_campaign_tracking_links.sql",
      "0018_analytics_events.sql",
      "0019_daily_metrics.sql",
      "0020_daily_metric_bounds.sql",
      "0021_campaign_attribution.sql",
      "0022_reservation_source_notice.sql",
      "0023_privacy_controls.sql",
      "0024_employee_roster.sql",
      "0025_settings_capability.sql",
      "0026_dining_tables.sql",
      "0027_table_operations.sql",
      "0028_dining_sessions.sql",
      "0029_dining_session_moves.sql",
      "0030_guest_device_sessions.sql",
      "0031_dining_session_close.sql",
      "0032_shared_orders.sql",
      "0033_order_preparation_events.sql",
      "0034_food_fulfillment.sql",
      "0035_employee_pin_auth.sql",
      "0036_shared_billing.sql",
      "0037_preparation_station_controls.sql",
      "0038_paid_table_departure.sql",
      "0039_billing_snapshot_guards.sql",
      "0040_payment_evidence.sql",
      "0041_service_days.sql",
      "0042_audited_bill_discounts.sql",
      "0043_service_day_reconciliation.sql",
      "0044_audited_bill_refunds.sql",
      "0045_service_requests.sql",
      "0046_service_day_refund_reconciliation.sql",
      "0047_guarded_order_changes.sql",
      "0048_rms_line_outbox.sql",
      "0049_single_payment_allocation.sql",
      "0050_pre_settlement_bill_reopen.sql",
      "0051_included_service_request_policies.sql",
      "0052_reservation_dining_sessions.sql",
      "0053_payment_evidence_legal_holds.sql",
      "0054_service_day_recovery_provenance.sql",
      "0055_private_events_and_preorders.sql",
      "0056_paper_bill_recovery.sql",
      "0057_private_event_deposit_policy.sql",
      "0058_employee_profile_photos.sql",
      "0059_privacy_rms_inventory.sql",
      "0060_menu_item_options.sql",
      "0061_reservation_table_assignments.sql",
      "0062_billing_receipt_snapshots.sql",
      "0063_receipt_line_completeness.sql",
      "0064_waitlist.sql",
      "0065_staff_manual_orders.sql",
      "0066_private_event_preorder_conversion.sql",
      "0067_auth_email_recovery.sql",
      "0068_weekly_settlement_report_snapshots.sql",
      "0069_private_event_deposit_holds.sql",
      "0070_employee_retention_dispositions.sql",
      "0071_line_provider_acceptance.sql",
      "0072_auth_email_provider_acceptance.sql",
      "0073_reservation_email_provider_acceptance.sql",
      "0074_privacy_payment_evidence_requests.sql",
      "0075_guest_reservation_cancellation.sql",
      "0076_system_notifications.sql",
      "0077_contact_workflow.sql",
      "0078_bill_payment_verification_reversals.sql",
      "0079_protected_auth_identity_resolution.sql",
      "0080_protected_auth_email_verification.sql",
      "0081_protected_owner_bootstrap.sql",
      "0082_employee_roster_provenance.sql",
      "0083_manager_privacy_read_capability.sql",
      "0084_protected_page_provenance.sql",
      "0085_order_item_provenance_guard.sql",
      "0086_protected_staff_orders.sql",
      "0087_financial_scope_link_guards.sql",
      "0088_protected_actual_service_days.sql",
      "0089_protected_actual_guest_orders.sql",
      "0090_protected_employee_photo_dispositions.sql",
      "0091_reservation_allocation_provenance.sql",
      "0092_private_event_coordinator.sql",
      "0093_protected_employee_pin_setup.sql",
      "0094_protected_manager_email_change.sql",
      "0095_scope_manager_email_change_guards.sql",
    ];
    expect(migrations).toEqual(expectedMigrations);
    expect(database.prepare("SELECT id, name, applied_at FROM d1_migrations ORDER BY id").all())
      .toEqual(expectedMigrations.map((name, index) => ({ id: index + 1, name, applied_at: index + 1 })));
    for (const name of ["protected_manager_user_email_change_guard", "protected_manager_employee_email_change_guard"]) {
      expect(database.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name = ?").get(name)).toEqual({ name });
    }
    for (const table of ["users", "settings_revisions", "pages", "orders", "bills", "service_days", "reservation_requests"]) {
      expect(database.prepare(`SELECT count(*) AS count FROM "${table}"`).get(), table).toEqual({ count: 0 });
    }
    expect(database.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(database.prepare("PRAGMA integrity_check").get()).toEqual({ integrity_check: "ok" });

    const messages: EmailMessage[] = [];
    const env = environment(database, messages);
    const runtime = evaluateRuntimePolicy(env, { executionMode: "isolated_test" });
    expect(runtime.issues).toEqual([]);
    expect(runtime.provenance).toBe("actual");
    expect(runtime.resourceScope).toBe("disposable");

    const unconfiguredProduction = {
      APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false",
      ASSETS: { fetch: async () => new Response("owner application shell") },
    } as unknown as Env;
    const publicPage = await worker.request("https://public.example.test/", {}, unconfiguredProduction);
    expect(publicPage.status).toBe(200);
    expect(publicPage.headers.get("Cache-Control")).toBe("no-store");
    expect(await publicPage.text()).toContain("The website is being prepared.");
    const maintenanceEnv = { ...unconfiguredProduction, APP_LIFECYCLE: "maintenance" } as Env;
    const maintenance = await worker.request("https://public.example.test/", {}, maintenanceEnv);
    expect(maintenance.status).toBe(503);
    expect(maintenance.headers.get("Cache-Control")).toBe("no-store");
    expect(await maintenance.text()).toContain("temporarily unavailable for maintenance");
    expect((await worker.request("https://public.example.test/admin/", {}, maintenanceEnv)).status).toBe(200);

    const health = await worker.request(`${host}/healthz`, {}, env);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: "ok" });

    const syntheticEmail = "synthetic-owner@example.test";
    const now = new Date().toISOString();
    database.prepare(`INSERT INTO users (id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
      VALUES ('synthetic-owner',?,'Synthetic Owner','owner','active','development',?,?,1)`).run(syntheticEmail, now, now);
    const salt = new Uint8Array(new ArrayBuffer(16));
    salt.fill(17);
    const syntheticPasswordHash = await deriveSecretHash("synthetic-owner-password", salt, 200_000);
    const syntheticEmailHash = await digest(syntheticEmail);
    database.prepare(`INSERT INTO account_auth_credentials
      (user_id,password_salt,password_hash,password_iterations,verified_email_hash,email_verified_at,updated_at)
      VALUES ('synthetic-owner',?,?,200000,?,?,?)`)
      .run(toHex(salt), syntheticPasswordHash, syntheticEmailHash, now, now);
    const syntheticLogin = await request("/api/v1/auth/protected/password/session", env, {
      body: { email: syntheticEmail, password: "synthetic-owner-password" },
    });
    expect(syntheticLogin.status).toBe(401);

    const invalidOrigin = await request("/api/v1/auth/protected/owner/bootstrap/request", env, {
      body: {}, origin: "https://attacker.example.test",
    });
    expect(invalidOrigin.status).toBe(404);
    expect(database.prepare("SELECT count(*) AS count FROM users WHERE is_synthetic = 0").get()).toEqual({ count: 0 });

    const bootstrap = await request("/api/v1/auth/protected/owner/bootstrap/request", env, { body: {} });
    expect(bootstrap.status).toBe(202);
    expect(messages).toHaveLength(1);
    const verificationToken = messages[0]!.text.split(": ").at(-1)!;
    const storedToken = database.prepare("SELECT token_hash AS tokenHash, delivery_status AS delivery FROM auth_email_tokens")
      .get() as { tokenHash: string; delivery: string };
    expect(storedToken).toEqual({ tokenHash: await digest(verificationToken), delivery: "delivered" });

    const completion = await request("/api/v1/auth/protected/owner/bootstrap/complete", env, {
      body: { token: verificationToken, password: ownerPassword, passwordConfirmation: ownerPassword },
    });
    expect(completion.status).toBe(200);
    const login = await request("/api/v1/auth/protected/password/session", env, {
      body: { email: ownerEmail, password: ownerPassword },
    });
    expect(login.status).toBe(201);
    expect(login.headers.get("set-cookie")).toContain("Secure");
    const cookie = login.headers.get("set-cookie")?.split(";")[0];
    expect(cookie).toMatch(/^nonna_session=[a-f0-9]{64}$/);
    const loginBody = await login.json() as { csrfToken: string; user: { email: string; role: string } };
    expect(loginBody.user).toMatchObject({ email: ownerEmail, role: "owner" });
    const session = await request("/api/v1/auth/session", env, { cookie });
    expect(session.status).toBe(200);

    const ownerId = database.prepare("SELECT id FROM users WHERE email = ? AND is_synthetic = 0").get(ownerEmail) as { id: string };
    const syntheticSettings = { ...configuration(), displayNameTh: "Synthetic only" };
    database.prepare(`INSERT INTO settings_revisions (id,setting_key,revision,value_json,state,author_id,created_at,published_at)
      VALUES ('synthetic-settings','restaurant_profile',1,?,'published','synthetic-owner',?,?)`)
      .run(JSON.stringify(syntheticSettings), now, now);

    const ownerShell = await worker.request(`${host}/admin/`, { headers: { Cookie: cookie! } }, env);
    expect(ownerShell.status).toBe(200);
    expect(await ownerShell.text()).toBe("owner application shell");
    const before = await request("/api/v1/admin/settings", env, { cookie });
    expect(before.status).toBe(200);
    expect(await before.json()).toMatchObject({ current: null, latest: null, latestRevision: 0 });

    const draftSettings = configuration();
    const csrfDenied = await request("/api/v1/admin/restaurant-settings/drafts", env, {
      body: { expectedRevision: 0, settings: draftSettings }, cookie,
    });
    expect(csrfDenied.status).toBe(403);
    const originDenied = await request("/api/v1/admin/restaurant-settings/drafts", env, {
      body: { expectedRevision: 0, settings: draftSettings }, cookie, csrf: loginBody.csrfToken,
      origin: "https://attacker.example.test",
    });
    expect(originDenied.status).toBe(403);

    const draft = await request("/api/v1/admin/restaurant-settings/drafts", env, {
      body: { expectedRevision: 0, settings: draftSettings }, cookie, csrf: loginBody.csrfToken,
    });
    expect(draft.status).toBe(201);
    expect(await draft.json()).toMatchObject({ revision: 2, state: "draft" });
    const resumed = await request("/api/v1/admin/settings", env, { cookie });
    expect(resumed.status).toBe(200);
    const persisted = await resumed.json() as { latest: { revision: number; state: string; settings: { displayNameEn: string } } };
    expect(persisted.latest).toMatchObject({ revision: 2, state: "draft", settings: { displayNameEn: "Isolated setup test" } });
    expect(JSON.stringify(persisted)).not.toContain("Synthetic only");
    expect(database.prepare("SELECT author_id FROM settings_revisions WHERE setting_key = 'restaurant_profile' AND revision = 2")
      .get()).toEqual({ author_id: ownerId.id });

    const readiness = await request("/api/v1/admin/configuration/readiness", env, { cookie });
    expect(readiness.status).toBe(200);
    expect(readiness.headers.get("cache-control")).toContain("no-store");
    const readinessBody = await readiness.json() as { configuration: { environment: string; categories: Record<string, { status: string; revision: number | null }> } };
    expect(readinessBody.configuration.categories["dashboards-ipad-cms"]).toMatchObject({ status: "pending_verification", revision: null });
    expect(readinessBody.configuration.environment).toBe("test");

    const moduleReadiness = await request("/api/v1/admin/runtime-readiness", env, { cookie });
    expect(moduleReadiness.status).toBe(200);
    const moduleBody = await moduleReadiness.json() as {
      configuration: { environment: string; categories: Record<string, { status: string }> };
      modules: Array<{ id: string; state: string; activation: { requested: boolean; effective: boolean }; blockers: string[] }>;
    };
    expect(moduleBody.configuration.environment).toBe("test");
    expect(moduleBody.modules.find(({ id }) => id === "billing")?.activation).toEqual({ requested: false, authorized: false, effective: false });

    const testActivationReadiness = await request("/api/v1/admin/runtime-readiness", {
      ...env, TEST_OPERATION_ENABLED: "true", TEST_PUBLIC_CONTENT_ENABLED: "true", MEDIA: {},
    } as unknown as Env, { cookie });
    expect(testActivationReadiness.status).toBe(200);
    const activatedReadinessBody = await testActivationReadiness.json() as typeof moduleBody;
    const websiteReadiness = activatedReadinessBody.modules.find(({ id }) => id === "public_website");
    expect(websiteReadiness).toMatchObject({ state: "blocked", activation: { requested: true, authorized: true, effective: false } });
    expect(websiteReadiness?.blockers).toEqual(expect.arrayContaining([
      "configuration.business_profile:pending_verification",
      "configuration.published_pages:missing",
      "configuration.approved_media:missing",
    ]));

    const systemHealth = await request("/api/v1/admin/system-health", env, { cookie });
    expect(systemHealth.status).toBe(200);
    expect(await systemHealth.json()).toMatchObject({
      environment: "test",
      database: { appliedMigrations: migrations.length, latestMigration: migrations.at(-1) },
    });

    const productionDefaults = {
      APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
      DEV_AUTH_ENABLED: "false", DB: {},
    };
    expect(productionOperationAuthorized(productionDefaults)).toBe(false);
    const productionModules = runtimeModules(productionDefaults).filter(({ id }) =>
      ["billing", "service_day", "staff_ordering", "guest_ordering", "notifications"].includes(id));
    expect(productionModules.every(({ activation }) => !activation.requested && !activation.authorized && !activation.effective)).toBe(true);
  });
});
