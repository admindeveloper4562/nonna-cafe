import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { assumeAttestedProductOwner } from "./helpers/assume-attested-product-owner";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { join, resolve } from "node:path";
import { RestaurantSettingsSchema } from "../../packages/contracts/src";
import { digest } from "../../src/modules/auth";
import worker from "../../src/worker";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";

const databases: DatabaseSync[] = [];

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string,
    private readonly values: SQLInputValue[], private readonly session: Record<string, unknown>,
    private readonly queries: Array<{ sql: string; values: unknown[] }>) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values, this.session, this.queries); }
  async first<T>() {
    this.queries.push({ sql: this.sql, values: this.values });
    if (this.sql.includes("SELECT s.id AS sessionId")) return this.session as T;
    return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null;
  }
  async all<T>() {
    this.queries.push({ sql: this.sql, values: this.values });
    if (this.sql.includes("FROM role_permissions")) return { results: [{ capability: "*" }] as T[] };
    return { results: this.db.prepare(this.sql).all(...this.values) as T[] };
  }
  async run() {
    this.queries.push({ sql: this.sql, values: this.values });
    if (this.sql.includes("UPDATE sessions SET last_seen_at")) return { meta: { changes: 1 } };
    return { meta: { changes: Number(this.db.prepare(this.sql).run(...this.values).changes) } };
  }
  runSync() { return this.db.prepare(this.sql).run(...this.values); }
}

function profile(name: string) {
  return RestaurantSettingsSchema.parse({
    displayNameTh: name, displayNameEn: null, phone: null, email: null, addressTh: null, addressEn: null,
    directionsUrl: null, openingHours: Array.from({ length: 7 }, (_, weekday) => ({
      weekday, status: "unknown", opensAt: null, closesAt: null,
    })), dateOverrides: [], socialLinks: { facebook: null, instagram: null, tiktok: null, line: null },
    enabledLanguages: ["th"], orderingDeviceLimit: 20, reservationRequestsEnabled: false,
    emailNotificationsEnabled: false, lineNotificationsEnabled: false, privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  });
}

function stations(name: string) {
  return { stations: [
    { key: "food", displayNameTh: `${name} อาหาร`, displayNameEn: `${name} food` },
    { key: "beverage", displayNameTh: `${name} เครื่องดื่ม`, displayNameEn: `${name} beverage` },
  ] };
}

async function fixture(options: { appEnv?: "staging" | "production"; cms?: string; role?: "owner" | "manager"; approvedMedia?: boolean } = {}) {
  const email = "owner@example.test";
  const queries: Array<{ sql: string; values: unknown[] }> = [];
  const batches: Array<Array<{ sql: string; values: unknown[] }>> = [];
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON");
  const migrationDirectory = resolve(process.cwd(), "migrations");
  for (const migration of readdirSync(migrationDirectory).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort()) {
    sqlite.exec(readFileSync(join(migrationDirectory, migration), "utf8"));
  }
  const now = new Date().toISOString();
  sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, created_at, updated_at, is_synthetic)
    VALUES ('owner-1', 'owner@example.test', 'Owner', 'owner', 'active', 'development', ?, ?, 0),
      ('synthetic-owner', 'synthetic-owner@example.test', 'Synthetic Owner', 'owner', 'active', 'development', ?, ?, 1)`)
    .run(now, now, now, now);
  sqlite.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
    VALUES ('synthetic-settings', 'restaurant_profile', 99, ?, 'published', 'synthetic-owner', ?),
      ('actual-settings-5', 'restaurant_profile', 5, ?, 'published', 'owner-1', ?),
      ('actual-settings-7', 'restaurant_profile', 7, ?, 'draft', 'owner-1', ?)`)
    .run(JSON.stringify(profile("Synthetic café")), now, JSON.stringify(profile("Actual café")), now,
      JSON.stringify(profile("Actual café draft")), now);
  const session = {
    sessionId: "session-1", csrfToken: "csrf-token-123456789012345678901234", authMethod: "email_password",
    verifiedEmailHash: await digest(email), id: "owner-1", email, displayName: "Owner", role: options.role ?? "owner",
  };
  const DB = {
    prepare(sql: string) {
      queries.push({ sql, values: [] });
      return new SqliteStatement(sqlite, sql, [], session, queries);
    },
    async batch(statements: Array<{ sql: string; values: unknown[] }>) {
      batches.push(statements);
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((statement) => ({ meta: { changes: Number(new SqliteStatement(
          sqlite, statement.sql, statement.values as SQLInputValue[], session, queries).runSync().changes) } }));
        sqlite.exec("COMMIT");
        return results;
      } catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  } as unknown as D1Database;
  if (session.role === "owner") assumeAttestedProductOwner(DB, session);
  const appEnv = options.appEnv ?? "staging";
  const env = {
    APP_ENV: appEnv, DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    ...(appEnv === "staging" ? { APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging" } : {}),
    PROTECTED_CMS_ENABLED: options.cms ?? "true", DB,
    MEDIA_PUBLISHING_ENABLED: options.approvedMedia ? "true" : "false",
    ...(options.approvedMedia ? { MEDIA: {} } : {}),
    PUBLIC_ORIGIN: "", RESERVATIONS_ENABLED: "false",
  } as unknown as Env;
  const host = appEnv === "production" ? "https://nonna.example.test" : "https://staging-nonna.example.test";
  return { env, host, queries, batches, sqlite };
}

afterEach(() => { for (const database of databases.splice(0)) database.close(); });

const headers = { Cookie: "nonna_session=opaque-session" };

describe("protected restaurant profile CMS", () => {
  it("keeps the feature closed outside explicitly enabled protected staging", async () => {
    for (const options of [{ cms: "false" }, { appEnv: "production" as const }]) {
      const f = await fixture(options);
      const response = await worker.request(`${f.host}/api/v1/admin/settings`, { headers }, f.env);
      expect(response.status).toBe(404);
      expect(f.queries).toHaveLength(0);
    }
  });

  it("reads only actual-author revisions and never returns synthetic settings", async () => {
    const f = await fixture();
    const response = await worker.request(`${f.host}/api/v1/admin/settings`, { headers }, f.env);
    expect(response.status).toBe(200);
    const body = await response.json() as { current: { settings: { displayNameTh: string } }; latestRevision: number };
    expect(body.current.settings.displayNameTh).toBe("Actual café");
    expect(body.latestRevision).toBe(7);
    expect(JSON.stringify(body)).not.toContain("Synthetic café");
    expect(f.queries.filter(({ sql }) => sql.includes("FROM settings_revisions") && sql.includes("setting_key = 'restaurant_profile'"))
      .every(({ sql }) => sql.includes("author.is_synthetic") && sql.includes("= 0"))).toBe(true);
  });

  it("publishes only owner-verified actual settings when the protected CMS is enabled", async () => {
    const f = await fixture();
    const now = new Date().toISOString();
    const base = profile("Actual café");
    const settings = {
      ...base,
      privacyContact: "private-owner@example.test",
      privacyNoticeUrl: "https://private.example.test/privacy",
      paymentPolicy: {
        ...base.paymentPolicy,
        acceptedMethods: ["bank_transfer" as const],
        destination: { ...base.paymentPolicy.destination, bankName: "Example Bank", accountHolderName: "NONNA",
          accountNumber: "1234567890", instructionsTh: "โอนเงินไปยังบัญชีร้าน", instructionsEn: "Transfer to restaurant account" },
      },
    };
    f.sqlite.prepare("UPDATE settings_revisions SET value_json = ? WHERE id = 'actual-settings-5'").run(JSON.stringify(settings));
    f.sqlite.prepare(`INSERT INTO audit_events
      VALUES ('actual-verification', 'owner-1', 'settings.restaurant_profile.verified', 'setting',
        'actual-settings-5', 'request-1', ?, '{}')`).run(now);

    const response = await worker.request(`${f.host}/api/v1/public/restaurant-settings?locale=th`, {}, isolatedActualTestEnv(f.env as unknown as Record<string, unknown>));
    expect(response.status).toBe(200);
    const body = await response.json() as { displayName: string | null; synthetic: boolean };
    expect(body.displayName).toBe("Actual café");
    expect(body.synthetic).toBe(false);
    expect(JSON.stringify(body)).not.toContain("Synthetic café");
    expect(JSON.stringify(body)).not.toContain("private-owner@example.test");
    expect(JSON.stringify(body)).not.toContain("1234567890");
    expect(f.queries.some(({ sql }) => sql.includes("FROM settings_revisions")
      && sql.includes("COALESCE(author.is_synthetic, 1) = ?"))).toBe(true);
  });

  it("reveals only the approved destination after its own revision-bound owner verification", async () => {
    const f = await fixture();
    const now = new Date().toISOString();
    const base = profile("Actual café");
    f.sqlite.prepare("UPDATE settings_revisions SET value_json = ? WHERE id = 'actual-settings-5'").run(JSON.stringify({
      ...base,
      paymentPolicy: { ...base.paymentPolicy, acceptedMethods: ["bank_transfer"], destination: {
        ...base.paymentPolicy.destination, bankName: "Example Bank", accountHolderName: "NONNA",
        accountNumber: "1234567890", instructionsTh: "โอนเงินไปยังบัญชีร้าน", instructionsEn: "Transfer to restaurant account",
      } },
    }));
    f.sqlite.prepare(`INSERT INTO audit_events VALUES
      ('actual-profile-verification', 'owner-1', 'settings.restaurant_profile.verified', 'setting',
        'actual-settings-5', 'request-1', ?, '{}'),
      ('actual-destination-verification', 'owner-1', 'settings.restaurant_profile.payment_destination.verified', 'setting',
        'actual-settings-5', 'request-2', ?, ?)`)
      .run(now, now, JSON.stringify({ revision: 5, verification: "owner_attested_external_check", verifiedMethods: ["bank_transfer"] }));

    const response = await worker.request(`${f.host}/api/v1/public/restaurant-settings?locale=th`, {}, isolatedActualTestEnv(f.env as unknown as Record<string, unknown>));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      synthetic: false,
      payment: { acceptedMethods: ["bank_transfer"], bankName: "Example Bank", bankAccountNumber: "1234567890" },
    });
  });

  it("does not expose unverified actual or synthetic profile data publicly", async () => {
    const f = await fixture();
    const response = await worker.request(`${f.host}/api/v1/public/restaurant-settings?locale=th`, {}, isolatedActualTestEnv(f.env as unknown as Record<string, unknown>));
    expect(response.status).toBe(404);
    expect(f.queries.some(({ sql }) => sql.includes("COALESCE(author.is_synthetic, 1) = ?"))).toBe(true);
  });

  it("keeps the public actual-settings route closed while protected CMS is disabled", async () => {
    const f = await fixture({ cms: "false" });
    const response = await worker.request(`${f.host}/api/v1/public/restaurant-settings?locale=th`, {}, f.env);
    expect(response.status).toBe(404);
    expect(f.queries).toHaveLength(0);
  });

  it("keeps public actual settings closed in production until the release gate is authorized", async () => {
    const f = await fixture({ appEnv: "production" });
    f.sqlite.prepare(`INSERT INTO audit_events VALUES
      ('verify-prod', 'owner-1', 'settings.restaurant_profile.verified', 'setting',
        'actual-settings-5', 'request-1', ?, '{}')`).run(new Date().toISOString());
    const response = await worker.request(`${f.host}/api/v1/public/restaurant-settings?locale=th`, {}, f.env);
    expect(response.status).toBe(404);
    expect(f.queries).toHaveLength(0);
  });

  it("withholds disabled actual languages even when their text is present", async () => {
    const f = await fixture();
    f.sqlite.prepare("UPDATE settings_revisions SET value_json = ? WHERE id = 'actual-settings-5'")
      .run(JSON.stringify({ ...profile("Actual café"), displayNameEn: "Unpublished translation" }));
    f.sqlite.prepare(`INSERT INTO audit_events VALUES
      ('verify-lang', 'owner-1', 'settings.restaurant_profile.verified', 'setting',
        'actual-settings-5', 'request-1', ?, '{}')`).run(new Date().toISOString());
    const response = await worker.request(`${f.host}/api/v1/public/restaurant-settings?locale=en`, {}, isolatedActualTestEnv(f.env as unknown as Record<string, unknown>));
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("Unpublished translation");
  });

  it("keeps approved QR and transfer instructions private until the destination is verified", async () => {
    const f = await fixture({ approvedMedia: true });
    f.sqlite.prepare(`INSERT INTO media_asset_records
      (asset_id, source_sha256, source_platform, source_post_url, commercial_status, venue_review,
       people_review, watermark_review, owner_publication_status, created_at, rights_state, approval_actor,
       local_development_approved)
      VALUES ('approved-qr', ?, 'owner_upload', '', 'permitted', 'not_applicable', 'not_applicable',
        'not_applicable', 'approved', ?, 'approved', 'owner-1', 0)`).run("a".repeat(64), new Date().toISOString());
    f.sqlite.prepare(`INSERT INTO media_derivatives
      (id, media_id, variant, object_key, mime, width, height, bytes, checksum, created_at)
      VALUES ('approved-qr-thumbnail', 'approved-qr', 'thumbnail', 'private/approved-qr.webp',
        'image/webp', 128, 128, 256, ?, ?)`).run("b".repeat(64), new Date().toISOString());
    const base = profile("Actual café");
    f.sqlite.prepare("UPDATE settings_revisions SET value_json = ? WHERE id = 'actual-settings-5'").run(JSON.stringify({
      ...base, paymentPolicy: {
        ...base.paymentPolicy, acceptedMethods: ["cash", "bank_transfer"], officialQrMediaAssetId: "approved-qr",
        destination: { ...base.paymentPolicy.destination, bankName: "Example Bank", accountHolderName: "NONNA",
          accountNumber: "1234567890", instructionsTh: "Transfer test 1234567890" },
      },
    }));
    const insert = f.sqlite.prepare(`INSERT INTO audit_events VALUES
      (?, 'owner-1', ?, 'setting', 'actual-settings-5', ?, ?, ?)`);
    const now = new Date().toISOString();
    insert.run("verify-cash", "settings.restaurant_profile.verified", "request-1", now, "{}");
    const request = () => worker.request(`${f.host}/api/v1/public/restaurant-settings?locale=th`, {}, isolatedActualTestEnv(f.env as unknown as Record<string, unknown>));
    const cashOnly = await request();
    expect(cashOnly.status).toBe(200);
    expect(await cashOnly.json()).toMatchObject({ payment: {
      acceptedMethods: ["cash"], bankAccountNumber: null, instructions: null, approvedQrUrl: null,
    } });
    insert.run("verify-bank", "settings.restaurant_profile.payment_destination.verified", "request-2", now,
      JSON.stringify({ revision: 5, verification: "owner_attested_external_check", verifiedMethods: ["bank_transfer"] }));
    const withTransfer = await request();
    expect(withTransfer.status).toBe(200);
    expect(await withTransfer.json()).toMatchObject({ payment: {
      acceptedMethods: ["cash", "bank_transfer"], bankAccountNumber: "1234567890",
      instructions: "Transfer test 1234567890", approvedQrUrl: "/media/assets/approved-qr",
    } });
  });

  it("reports protected readiness from actual settings rows without counting synthetic revisions", async () => {
    const f = await fixture();
    const response = await worker.request(`${f.host}/api/v1/admin/configuration/readiness`, { headers }, f.env);
    expect(response.status).toBe(200);
    const body = await response.json() as { configuration: { environment: string; categories: Record<string, { revision: number | null }> } };
    expect(body.configuration.environment).toBe("staging");
    expect(body.configuration.categories["business-identity"].revision).toBe(7);
    expect(JSON.stringify(body)).not.toContain("Synthetic café");
  });

  it("recognizes an active actual receptionist through the protected employee PIN identity", async () => {
    const f = await fixture();
    const read = () => worker.request(`${f.host}/api/v1/admin/configuration/readiness`, { headers }, f.env);
    const initial = await read();
    expect(initial.status).toBe(200);
    expect(await initial.json()).toMatchObject({ configuration: { categories: { "staff-ordering-roles": { status: "missing" } } } });

    const now = new Date().toISOString();
    f.sqlite.prepare(`INSERT INTO users (id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
      VALUES ('receptionist-1','receptionist@example.test','Actual receptionist','staff','active','development',?,?,0)`)
      .run(now, now);
    f.sqlite.prepare(`INSERT INTO employee_records
      (id,user_id,employee_id,classification,full_name,email,position,employment_status,revision,created_at,updated_at,is_synthetic)
      VALUES ('receptionist-record','receptionist-1','R001','R','Actual receptionist','receptionist@example.test',
        'Receptionist','active',1,?,?,0)`).run(now, now);
    f.sqlite.prepare(`INSERT INTO employee_auth_credentials
      (employee_record_id,setup_expires_at,created_at,updated_at)
      VALUES ('receptionist-record',?,?,?)`).run("2030-01-01T00:00:00.000Z", now, now);
    const pending = await read();
    expect(await pending.json()).toMatchObject({ configuration: { categories: { "staff-ordering-roles": { status: "missing" } } } });

    f.sqlite.prepare(`UPDATE employee_auth_credentials SET activated_at=?,pin_salt=?,pin_hash=?,pin_iterations=200000
      WHERE employee_record_id='receptionist-record'`).run(now, "a".repeat(32), "b".repeat(64));
    f.sqlite.prepare(`INSERT INTO protected_auth_identities (user_id,auth_method,is_synthetic,created_at,activated_at)
      VALUES ('receptionist-1','employee_pin',0,?,?)`).run(now, now);

    const active = await read();
    expect(active.status).toBe(200);
    expect(await active.json()).toMatchObject({ configuration: { categories: { "staff-ordering-roles": { status: "configured" } } } });
  });

  it("does not count a payment destination check as profile verification", async () => {
    const f = await fixture();
    const at = "2026-12-03T00:00:00.000Z";
    f.sqlite.prepare(`INSERT INTO audit_events VALUES
      ('profile-published', 'owner-1', 'settings.restaurant.published', 'setting', '5', 'request-publish', ?, '{}')`).run(at);
    const insert = f.sqlite.prepare(`INSERT INTO audit_events VALUES (?, 'owner-1', ?, 'setting',
      'actual-settings-7', ?, ?, '{}')`);
    insert.run("destination-check", "settings.restaurant_profile.payment_destination.verified", "request-1", at);
    const read = () => worker.request(`${f.host}/api/v1/admin/configuration/readiness`, { headers }, f.env);
    const unchecked = await read();
    expect(unchecked.status).toBe(200);
    expect(await unchecked.json()).toMatchObject({
      configuration: { categories: { governance: { status: "pending_verification", lastVerifiedAt: null } } },
    });
    insert.run("profile-check", "settings.restaurant_profile.verified", "request-2", at);
    expect(await (await read()).json()).toMatchObject({
      configuration: { categories: { governance: { status: "verified", lastVerifiedAt: at } } },
    });
  });

  it("saves a protected owner draft with scoped CAS and a globally unique revision", async () => {
    const f = await fixture();
    const response = await worker.request(`${f.host}/api/v1/admin/restaurant-settings/drafts`, {
      method: "POST",
      headers: { ...headers, Origin: f.host, "X-CSRF-Token": "csrf-token-123456789012345678901234", "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 7, settings: profile("Configured café") }),
    }, f.env);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ revision: 100, state: "draft" });
    const insert = f.batches[0]?.find(({ sql }) => sql.includes("INSERT INTO settings_revisions"));
    expect(insert?.sql).toContain("author.is_synthetic");
    expect(insert?.values[1]).toBe(100);
    expect(insert?.values.at(-2)).toBe(7);
    expect(insert?.values.at(-1)).toBe(99);
  });

  it("keeps verify, approval and publication owner-only for protected identities", async () => {
    const f = await fixture({ role: "manager" });
    const response = await worker.request(`${f.host}/api/v1/admin/restaurant-settings/drafts`, {
      method: "POST",
      headers: { ...headers, Origin: f.host, "X-CSRF-Token": "csrf-token-123456789012345678901234", "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 7, settings: profile("Configured café") }),
    }, f.env);
    expect(response.status).toBe(403);
    expect(f.batches).toHaveLength(0);
  });

  it("does not allow an actual owner to verify a synthetic profile revision", async () => {
    const f = await fixture();
    const response = await worker.request(`${f.host}/api/v1/admin/restaurant-settings/99/verify`, {
      method: "POST",
      headers: { ...headers, Origin: f.host, "X-CSRF-Token": "csrf-token-123456789012345678901234", "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 99 }),
    }, f.env);
    expect(response.status).toBe(409);
    expect(f.sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events").get()).toEqual({ count: 0 });
  });

  it("reads only actual preparation-station revisions in protected staging", async () => {
    const f = await fixture();
    f.sqlite.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
      VALUES ('synthetic-stations', 'preparation_stations', 99, ?, 'published', 'synthetic-owner', ?),
        ('actual-stations-1', 'preparation_stations', 1, ?, 'published', 'owner-1', ?),
        ('actual-stations-2', 'preparation_stations', 2, ?, 'draft', 'owner-1', ?)`)
      .run(JSON.stringify(stations("Synthetic")), new Date().toISOString(), JSON.stringify(stations("Actual")),
        new Date().toISOString(), JSON.stringify(stations("Actual draft")), new Date().toISOString());
    const response = await worker.request(`${f.host}/api/v1/admin/preparation-stations`, { headers }, f.env);
    expect(response.status).toBe(200);
    const body = await response.json() as { current: { settings: { stations: Array<{ displayNameEn: string }> } }; latestRevision: number };
    expect(body.current.settings.stations[0]?.displayNameEn).toBe("Actual food");
    expect(body.latestRevision).toBe(2);
    expect(JSON.stringify(body)).not.toContain("Synthetic");
  });

  it("saves actual preparation-station drafts with scoped concurrency and unique revision numbers", async () => {
    const f = await fixture();
    f.sqlite.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
      VALUES ('synthetic-stations', 'preparation_stations', 99, ?, 'published', 'synthetic-owner', ?),
        ('actual-stations', 'preparation_stations', 2, ?, 'published', 'owner-1', ?)`)
      .run(JSON.stringify(stations("Synthetic")), new Date().toISOString(), JSON.stringify(stations("Actual")), new Date().toISOString());
    const response = await worker.request(`${f.host}/api/v1/admin/preparation-stations/drafts`, {
      method: "POST",
      headers: { ...headers, Origin: f.host, "X-CSRF-Token": "csrf-token-123456789012345678901234", "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: 2, settings: stations("Configured") }),
    }, f.env);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ revision: 100, state: "draft" });
    const insert = f.batches[0]?.find(({ sql }) => sql.includes("INSERT INTO settings_revisions"));
    expect(insert?.sql).toContain("author.is_synthetic");
    expect(insert?.values[1]).toBe(100);
    expect(insert?.values.at(-2)).toBe(2);
    expect(insert?.values.at(-1)).toBe(99);
  });

  it("verifies and publishes actual preparation stations without changing synthetic revisions", async () => {
    const f = await fixture();
    f.sqlite.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
      VALUES ('synthetic-stations', 'preparation_stations', 99, ?, 'published', 'synthetic-owner', ?),
        ('actual-stations-1', 'preparation_stations', 1, ?, 'published', 'owner-1', ?),
        ('actual-stations-2', 'preparation_stations', 2, ?, 'draft', 'owner-1', ?)`)
      .run(JSON.stringify(stations("Synthetic")), new Date().toISOString(), JSON.stringify(stations("Actual")),
        new Date().toISOString(), JSON.stringify(stations("Actual draft")), new Date().toISOString());
    const mutationHeaders = { ...headers, Origin: f.host, "X-CSRF-Token": "csrf-token-123456789012345678901234", "Content-Type": "application/json" };
    const verify = await worker.request(`${f.host}/api/v1/admin/preparation-stations/2/verify`, {
      method: "POST", headers: mutationHeaders, body: JSON.stringify({ expectedRevision: 2 }),
    }, f.env);
    expect(verify.status).toBe(200);
    expect(await verify.json()).toMatchObject({ revision: 2, status: "verified" });
    for (const action of ["approve", "publish"] as const) {
      const response = await worker.request(`${f.host}/api/v1/admin/preparation-stations/2/${action}`, {
        method: "POST", headers: mutationHeaders, body: JSON.stringify({ expectedRevision: 2 }),
      }, f.env);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ revision: 2, state: action === "approve" ? "approved" : "published" });
    }
    expect(f.sqlite.prepare("SELECT state FROM settings_revisions WHERE id = 'actual-stations-1'").get()).toEqual({ state: "archived" });
    expect(f.sqlite.prepare("SELECT state FROM settings_revisions WHERE id = 'actual-stations-2'").get()).toEqual({ state: "published" });
    expect(f.sqlite.prepare("SELECT state FROM settings_revisions WHERE id = 'synthetic-stations'").get()).toEqual({ state: "published" });
    expect(f.sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE details_json LIKE '%protected_actual%'").get()).toEqual({ count: 3 });
  });
});
