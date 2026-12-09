import { createHash } from "node:crypto";
import { assumeAttestedProductOwner } from "./helpers/assume-attested-product-owner";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import worker from "../../src/worker";

const databases: DatabaseSync[] = [];
const ownerToken = "synthetic-owner-session-token";
const ownerCsrf = "synthetic-owner-csrf";
const managerToken = "synthetic-manager-session-token";
const managerCsrf = "synthetic-manager-csrf";
const protectedOwnerToken = "protected-actual-owner-session-token";
const protectedOwnerCsrf = "protected-actual-owner-csrf";
const protectedManagerToken = "protected-actual-manager-session-token";
const protectedManagerCsrf = "protected-actual-manager-csrf";
const duration = 86_400_000;

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function setup(options: { seedLegacyDisposition?: boolean } = {}) {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys=ON;");
  sqlite.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, role TEXT NOT NULL,
      status TEXT NOT NULL, auth_provider TEXT NOT NULL, provider_subject TEXT, revision INTEGER NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, csrf_token TEXT NOT NULL,
      issued_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen_at TEXT, revoked_at TEXT, auth_method TEXT NOT NULL
    );
    CREATE TABLE employee_records (
      id TEXT PRIMARY KEY, user_id TEXT, supervisor_user_id TEXT, employee_id TEXT NOT NULL, classification TEXT NOT NULL,
      full_name TEXT NOT NULL, nickname TEXT, email TEXT NOT NULL, phone TEXT, position TEXT NOT NULL,
      employment_started_on TEXT, internal_notes TEXT, employment_status TEXT NOT NULL, revision INTEGER NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE employee_id_history (
      id TEXT PRIMARY KEY, employee_record_id TEXT NOT NULL, display_id TEXT NOT NULL, classification TEXT NOT NULL,
      assigned_at TEXT NOT NULL, retired_at TEXT, retired_reason TEXT
    );
    CREATE TABLE employee_auth_credentials (
      employee_record_id TEXT PRIMARY KEY, setup_expires_at TEXT, activated_at TEXT, pin_salt TEXT, pin_hash TEXT, pin_iterations INTEGER,
      failed_attempts INTEGER NOT NULL, locked_until TEXT, credential_revision INTEGER NOT NULL,
      last_operation_id TEXT NOT NULL, reset_by TEXT, updated_at TEXT NOT NULL
    );
    CREATE TABLE role_permissions (role TEXT NOT NULL, capability TEXT NOT NULL);
    CREATE TABLE audit_events (
      id TEXT PRIMARY KEY, actor_id TEXT, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
      request_id TEXT NOT NULL, occurred_at TEXT NOT NULL, details_json TEXT NOT NULL
    );
    CREATE TABLE privacy_data_inventory (
      id TEXT PRIMARY KEY, record_type TEXT NOT NULL, source_table TEXT NOT NULL, purpose TEXT NOT NULL,
      contains_personal_data INTEGER NOT NULL, access_class TEXT NOT NULL, retention_class TEXT NOT NULL
    );
    CREATE TABLE retention_policies (
      id TEXT PRIMARY KEY, record_type TEXT NOT NULL, purpose TEXT NOT NULL, retention_days INTEGER,
      state TEXT NOT NULL, revision INTEGER NOT NULL, approved_at TEXT, is_synthetic INTEGER NOT NULL
    );
    CREATE TABLE privacy_requests (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT NOT NULL UNIQUE,
      request_type TEXT NOT NULL CHECK (request_type IN ('access', 'correction', 'delete', 'anonymize', 'offboard', 'revoke_token')),
      record_type TEXT NOT NULL CHECK (record_type IN ('reservation', 'feedback', 'staff', 'payment_evidence')),
      target_id TEXT,
      target_hash TEXT NOT NULL CHECK (length(target_hash) = 64),
      target_revision INTEGER NOT NULL CHECK (target_revision > 0),
      correction_json TEXT CHECK (correction_json IS NULL OR json_valid(correction_json)),
      identity_status TEXT NOT NULL DEFAULT 'pending' CHECK (identity_status IN ('pending', 'verified', 'rejected')),
      verification_method TEXT CHECK (verification_method IS NULL OR verification_method IN ('in_person', 'existing_channel', 'authorized_representative')),
      verified_by TEXT REFERENCES users(id),
      verified_at TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'completed', 'denied')),
      decision_code TEXT CHECK (decision_code IS NULL OR decision_code IN ('approved', 'declined', 'legal_hold', 'policy_unavailable', 'already_processed')),
      assigned_to TEXT REFERENCES users(id),
      approved_by TEXT REFERENCES users(id),
      approved_at TEXT,
      revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
      is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      resolved_at TEXT,
      CHECK ((request_type = 'offboard' AND record_type = 'staff') OR
        (record_type = 'staff' AND request_type NOT IN ('delete', 'anonymize')) OR
        (request_type <> 'offboard' AND record_type <> 'staff')),
      CHECK ((request_type = 'revoke_token' AND record_type = 'reservation') OR request_type <> 'revoke_token'),
      CHECK ((request_type = 'correction' AND (correction_json IS NOT NULL OR status IN ('completed', 'denied'))) OR request_type <> 'correction'),
      CHECK (record_type <> 'payment_evidence' OR request_type = 'access')
    );
    CREATE TABLE privacy_tombstones (
      id TEXT PRIMARY KEY,
      record_type TEXT NOT NULL CHECK (record_type IN ('reservation', 'feedback', 'staff')),
      target_hash TEXT NOT NULL CHECK (length(target_hash) = 64),
      operation TEXT NOT NULL CHECK (operation IN ('delete', 'anonymize', 'offboard')),
      request_id TEXT NOT NULL UNIQUE REFERENCES privacy_requests(id),
      completed_at TEXT NOT NULL,
      is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
      UNIQUE (record_type, target_hash)
    );
    CREATE TABLE privacy_legal_holds (
      id TEXT PRIMARY KEY, record_type TEXT NOT NULL, record_id TEXT NOT NULL, reason_code TEXT NOT NULL,
      active INTEGER NOT NULL, revision INTEGER NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL,
      lifted_by TEXT, lifted_at TEXT, is_synthetic INTEGER NOT NULL
    );
    CREATE TABLE privacy_retention_exceptions (
      id TEXT PRIMARY KEY, record_type TEXT NOT NULL, record_id TEXT NOT NULL, reason_code TEXT NOT NULL,
      expires_at TEXT, active INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
      approved_by TEXT, created_at TEXT NOT NULL,
      is_synthetic INTEGER NOT NULL
    );
    CREATE TABLE payment_evidence_legal_holds (
      evidence_id TEXT NOT NULL, active INTEGER NOT NULL, is_synthetic INTEGER NOT NULL
    );
  `);
  sqlite.prepare(`INSERT INTO privacy_data_inventory VALUES
    ('staff', 'staff', 'users', 'Synthetic staff data', 1, 'employee_owner_manager', 'approved_policy_required')`).run();
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0058_employee_profile_photos.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0067_auth_email_recovery.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0070_employee_retention_dispositions.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0072_auth_email_provider_acceptance.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0079_protected_auth_identity_resolution.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0080_protected_auth_email_verification.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0081_protected_owner_bootstrap.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0082_employee_roster_provenance.sql"), "utf8"));

  const now = new Date().toISOString();
  sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, provider_subject, revision, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'active', 'development', NULL, 1, ?, ?)`)
    .run("owner", "owner@example.invalid", "Synthetic owner", "owner", now, now);
  sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, provider_subject, revision, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'active', 'development', NULL, 1, ?, ?)`)
    .run("manager", "manager@example.invalid", "Synthetic manager", "manager", now, now);
  for (const [id, token, csrf] of [["owner", ownerToken, ownerCsrf], ["manager", managerToken, managerCsrf]]) {
    sqlite.prepare(`INSERT INTO sessions
      (id, user_id, token_hash, csrf_token, issued_at, expires_at, last_seen_at, revoked_at, auth_method)
      VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'development')`).run(
      `session-${id}`, id, createHash("sha256").update(token).digest("hex"), csrf,
      now, new Date(Date.now() + duration).toISOString(), now,
    );
    sqlite.prepare("INSERT INTO role_permissions VALUES (?, '*')").run(id === "owner" ? "owner" : "manager");
  }
  const protectedOwnerEmail = "protected-owner@example.test";
  const protectedManagerEmail = "protected-manager@example.test";
  const protectedOwnerEmailHash = createHash("sha256").update(protectedOwnerEmail).digest("hex");
  const protectedManagerEmailHash = createHash("sha256").update(protectedManagerEmail).digest("hex");
  sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, provider_subject,
    revision, created_at, updated_at, is_synthetic) VALUES (?, ?, ?, ?, 'active', 'development', NULL, 1, ?, ?, 0)`)
    .run("protected-owner", protectedOwnerEmail, "Protected owner", "owner", now, now);
  sqlite.prepare(`INSERT INTO account_auth_credentials
    (user_id, password_salt, password_hash, password_iterations, verified_email_hash, email_verified_at, updated_at)
    VALUES ('protected-owner', ?, ?, 210000, ?, ?, ?)`)
    .run("f".repeat(32), "a".repeat(64), protectedOwnerEmailHash, now, now);
  sqlite.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES ('protected-owner', 'email_password', 0, ?, ?)`).run(now, now);
  sqlite.prepare(`INSERT INTO sessions
    (id, user_id, token_hash, csrf_token, issued_at, expires_at, last_seen_at, revoked_at, auth_method)
    VALUES ('session-protected-owner', 'protected-owner', ?, ?, ?, ?, ?, NULL, 'email_password')`)
    .run(createHash("sha256").update(protectedOwnerToken).digest("hex"), protectedOwnerCsrf,
      now, new Date(Date.now() + duration).toISOString(), now);

  sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, provider_subject,
    revision, created_at, updated_at, is_synthetic) VALUES (?, ?, ?, ?, 'active', 'development', NULL, 1, ?, ?, 0)`)
    .run("protected-manager", protectedManagerEmail, "Protected manager", "manager", now, now);
  sqlite.prepare(`INSERT INTO account_auth_credentials
    (user_id, password_salt, password_hash, password_iterations, verified_email_hash, email_verified_at, updated_at)
    VALUES ('protected-manager', ?, ?, 210000, ?, ?, ?)`)
    .run("e".repeat(32), "b".repeat(64), protectedManagerEmailHash, now, now);
  sqlite.prepare(`INSERT INTO employee_records
    (id, user_id, employee_id, classification, full_name, email, position, employment_status, revision, created_at, updated_at, is_synthetic)
    VALUES ('protected-manager-record', 'protected-manager', 'M900', 'M', 'Protected manager', ?, 'Manager', 'active', 1, ?, ?, 0)`)
    .run(protectedManagerEmail, now, now);
  sqlite.prepare(`INSERT INTO employee_auth_credentials
    (employee_record_id, activated_at, pin_salt, pin_hash, pin_iterations, failed_attempts, locked_until,
     credential_revision, last_operation_id, updated_at)
    VALUES ('protected-manager-record', ?, ?, ?, 210000, 0, NULL, 1, 'protected-test-setup', ?)`)
    .run(now, "d".repeat(32), "c".repeat(64), now);
  sqlite.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, is_synthetic, created_at, activated_at)
    VALUES ('protected-manager', 'employee_pin', 0, ?, ?)`).run(now, now);
  sqlite.prepare(`INSERT INTO sessions
    (id, user_id, token_hash, csrf_token, issued_at, expires_at, last_seen_at, revoked_at, auth_method)
    VALUES ('session-protected-manager', 'protected-manager', ?, ?, ?, ?, ?, NULL, 'employee_pin')`)
    .run(createHash("sha256").update(protectedManagerToken).digest("hex"), protectedManagerCsrf,
      now, new Date(Date.now() + duration).toISOString(), now);

  function employee(id: string, userId: string, employmentStatus: "active" | "resigned", updatedAt: string,
    role: "staff" | "manager" = "staff", classification: "R" | "M" = role === "manager" ? "M" : "R") {
    sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, provider_subject, revision, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'active', 'development', NULL, 1, ?, ?)`)
      .run(userId, `${userId}@example.invalid`, "Synthetic employee", role, now, now);
    sqlite.prepare(`INSERT INTO employee_records
      (id, user_id, employee_id, classification, full_name, nickname, email, phone, position,
       internal_notes, employment_status, revision, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'Synthetic employee', 'Synthetic', ?, '000-0000', 'Reception', 'synthetic notes', ?, 1, ?, ?)`)
      .run(id, userId, `${classification}001`, classification, `${userId}@example.invalid`, employmentStatus, updatedAt, updatedAt);
    sqlite.prepare(`INSERT INTO employee_auth_credentials
      (employee_record_id, activated_at, pin_salt, pin_hash, pin_iterations, failed_attempts,
       locked_until, credential_revision, last_operation_id, updated_at)
      VALUES (?, ?, ?, ?, 210000, 2, NULL, 1, 'synthetic-setup', ?)`)
      .run(id, now, "a".repeat(32), "b".repeat(64), now);
  }

  const activeUpdatedAt = new Date(Date.now() - 100 * duration).toISOString();
  employee("employee-photo", "photo-staff", "active", activeUpdatedAt);
  employee("employee-held-photo", "held-staff", "active", activeUpdatedAt);
  employee("employee-former-photo", "former-photo-staff", "resigned", new Date(Date.now() - 91 * duration).toISOString());
  employee("employee-former-metadata", "former-metadata-staff", "active", new Date(Date.now() - 366 * duration).toISOString(), "manager", "M");
  const formerManagerEmail = "former-metadata-staff@example.invalid";
  const formerManagerEmailHash = createHash("sha256").update(formerManagerEmail).digest("hex");
  sqlite.prepare(`INSERT INTO account_auth_credentials
    (user_id, password_salt, password_hash, password_iterations, verified_email_hash, email_verified_at,
     failed_attempts, locked_until, revision, updated_at)
    VALUES ('former-metadata-staff', ?, ?, 210000, ?, ?, 4, ?, 1, ?)`)
    .run("f".repeat(32), "a".repeat(64), formerManagerEmailHash, now, new Date(Date.now() + duration).toISOString(), now);
  const formerRecoveryToken = "d".repeat(64);
  const priorVerificationToken = "e".repeat(64);
  const expiresAt = new Date(Date.now() + duration).toISOString();
  for (const [id, rawToken, purpose, consumedAt] of [
    ["auth-token-recovery", formerRecoveryToken, "manager_pin_recovery", null],
    ["auth-token-verification", priorVerificationToken, "manager_email_verification", now],
  ] as const) {
    sqlite.prepare(`INSERT INTO auth_email_tokens
      (id, user_id, employee_record_id, purpose, token_hash, email_hash, user_revision, employee_revision,
       request_id, created_at, expires_at, consumed_at, delivery_status, is_synthetic)
      VALUES (?, 'former-metadata-staff', 'employee-former-metadata', ?, ?, ?, 1, 1, ?, ?, ?, ?, 'delivered', 1)`)
      .run(id, purpose, createHash("sha256").update(rawToken).digest("hex"), formerManagerEmailHash,
        `request-${id}`, now, expiresAt, consumedAt);
  }
  sqlite.prepare("UPDATE employee_records SET employment_status='resigned' WHERE id='employee-former-metadata'").run();

  const photo = (id: string, employeeId: string, replacedDaysAgo: number | null) => {
    const uploadedAt = new Date(Date.now() - 120 * duration).toISOString();
    const replacedAt = replacedDaysAgo === null ? null : new Date(Date.now() - replacedDaysAgo * duration).toISOString();
    sqlite.prepare(`INSERT INTO employee_profile_photos
      (id, employee_record_id, object_key, content_type, byte_size, sha256, uploaded_by, uploaded_at,
       replaced_by, replaced_at, is_synthetic)
      VALUES (?, ?, ?, 'image/png', 64, ?, 'owner', ?, ?, ?, 1)`)
      .run(id, employeeId, `private/employee-media/v1/${id}/photo.png`, "c".repeat(64), uploadedAt,
        replacedAt ? "owner" : null, replacedAt);
  };
  photo("photo-eligible", "employee-photo", 31);
  photo("photo-too-young", "employee-photo", 29);
  photo("photo-held", "employee-held-photo", 31);
  photo("photo-former", "employee-former-photo", null);
  if (options.seedLegacyDisposition) {
    const replacedAt = sqlite.prepare("SELECT replaced_at AS at FROM employee_profile_photos WHERE id='photo-eligible'").get()!.at as string;
    sqlite.prepare(`INSERT INTO employee_retention_dispositions
      (id, employee_record_id, photo_id, disposition_type, reason_code, eligibility_at, status,
       requested_by, requested_at, is_synthetic)
      VALUES ('preserved-photo-disposition', 'employee-photo', 'photo-eligible', 'employee_photo',
        'photo_replaced_30_days', ?, 'disposing', 'owner', ?, 1)`)
      .run(new Date(Date.parse(replacedAt) + 30 * duration).toISOString(), now);
  }
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0090_protected_employee_photo_dispositions.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0093_protected_employee_pin_setup.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0094_protected_manager_email_change.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0095_scope_manager_email_change_guards.sql"), "utf8"));
  const actualEmployeeEmail = "protected-employee@example.test";
  sqlite.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, provider_subject,
    revision, created_at, updated_at, is_synthetic) VALUES ('protected-employee', ?, 'Protected employee', 'staff', 'active', 'development', NULL, 1, ?, ?, 0)`)
    .run(actualEmployeeEmail, now, now);
  sqlite.prepare(`INSERT INTO employee_records
    (id, user_id, employee_id, classification, full_name, email, position, employment_status, revision, created_at, updated_at, is_synthetic)
    VALUES ('protected-employee-record', 'protected-employee', 'R900', 'R', 'Protected employee', ?, 'Reception', 'active', 1, ?, ?, 0)`)
    .run(actualEmployeeEmail, now, now);
  const actualUploadedAt = new Date(Date.now() - 60 * duration).toISOString();
  const actualReplacedAt = new Date(Date.now() - 31 * duration).toISOString();
  sqlite.prepare(`INSERT INTO employee_profile_photos
    (id, employee_record_id, object_key, content_type, byte_size, sha256, uploaded_by, uploaded_at,
     replaced_by, replaced_at, is_synthetic)
    VALUES ('protected-photo-eligible', 'protected-employee-record', 'private/employee-media/v1/protected-photo/photo.png',
      'image/png', 64, ?, 'protected-owner', ?, 'protected-owner', ?, 0)`)
    .run("c".repeat(64), actualUploadedAt, actualReplacedAt);
  const formerAt = new Date(Date.now() - 91 * duration).toISOString();
  sqlite.prepare(`INSERT INTO audit_events VALUES (?, 'owner', 'employee.employment.status.changed', 'employee_record', ?, ?, ?, ?)`).run(
    "former-photo-termination", "employee-former-photo", "request-former-photo", formerAt, '{"employmentStatus":"resigned"}',
  );
  const metadataAt = new Date(Date.now() - 366 * duration).toISOString();
  sqlite.prepare(`INSERT INTO audit_events VALUES (?, 'owner', 'employee.employment.status.changed', 'employee_record', ?, ?, ?, ?)`).run(
    "former-metadata-termination", "employee-former-metadata", "request-former-metadata", metadataAt, '{"employmentStatus":"resigned"}',
  );

  const db = {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements as unknown as SqliteStatement[]) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  assumeAttestedProductOwner(db, { id: "protected-owner", email: protectedOwnerEmail, sessionId: "session-protected-owner" });
  const deletedObjects: string[] = [];
  const photoReadAttempts: string[] = [];
  let photoDeleteFailures = 0;
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db,
    PRIVATE_MEDIA: {
      delete: async (key: string) => {
        if (photoDeleteFailures > 0) { photoDeleteFailures -= 1; throw new Error("synthetic storage failure"); }
        deletedObjects.push(key);
      },
      get: async (key: string) => { photoReadAttempts.push(key); return null; },
    } };
  const call = (token: string, csrf: string, path: string, body: unknown, overrides: Record<string, unknown> = {}) => worker.request(
    `http://localhost/api/v1${path}`, {
      method: "POST", headers: { Cookie: `nonna_session=${token}`, Origin: "http://localhost",
        "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(body),
    }, { ...env, ...overrides } as never,
  );
  const read = (token: string, path: string, overrides: Record<string, unknown> = {}) => worker.request(`http://localhost/api/v1${path}`, {
    method: "GET", headers: { Cookie: `nonna_session=${token}` },
  }, { ...env, ...overrides } as never);
  const failNextPhotoDelete = () => { photoDeleteFailures += 1; };
  return { sqlite, call, read, deletedObjects, photoReadAttempts, failNextPhotoDelete, formerRecoveryToken, priorVerificationToken, formerManagerEmailHash };
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

it("preserves existing synthetic photo disposition state when actual scope is added", () => {
  const { sqlite } = setup({ seedLegacyDisposition: true });
  expect(sqlite.prepare(`SELECT id, status, is_synthetic FROM employee_retention_dispositions
    WHERE id='preserved-photo-disposition'`).get())
    .toMatchObject({ id: "preserved-photo-disposition", status: "disposing", is_synthetic: 1 });
});

it("allows owner-controlled photo disposal only after 30 days and records the object deletion", async () => {
  const { sqlite, call, deletedObjects } = setup();
  const tooYoungAt = new Date(Date.parse(sqlite.prepare("SELECT replaced_at AS at FROM employee_profile_photos WHERE id='photo-too-young'").get()!.at as string) + 30 * duration).toISOString();
  const tooYoung = await call(ownerToken, ownerCsrf, "/admin/privacy/employee-photos/photo-too-young/dispose", { expectedEligibilityAt: tooYoungAt });
  expect(tooYoung.status).toBe(409);
  expect(deletedObjects).toEqual([]);

  const exception = await call(ownerToken, ownerCsrf, "/admin/privacy/exceptions", {
    recordType: "staff", recordId: "employee-photo", reasonCode: "operational_need", expiresAt: null,
  });
  expect(exception.status).toBe(201);

  const replacedAt = sqlite.prepare("SELECT replaced_at AS at FROM employee_profile_photos WHERE id='photo-eligible'").get()!.at as string;
  const eligibleAt = new Date(Date.parse(replacedAt) + 30 * duration).toISOString();
  const blockedByException = await call(ownerToken, ownerCsrf, "/admin/privacy/employee-photos/photo-eligible/dispose", { expectedEligibilityAt: eligibleAt });
  expect(blockedByException.status).toBe(409);
  expect(deletedObjects).toEqual([]);
  const revokeException = await call(ownerToken, ownerCsrf, `/admin/privacy/exceptions/${(await exception.json() as { id: string }).id}/revoke`, { expectedRevision: 1 });
  expect(revokeException.status).toBe(200);

  const disposed = await call(ownerToken, ownerCsrf, "/admin/privacy/employee-photos/photo-eligible/dispose", { expectedEligibilityAt: eligibleAt });
  expect(disposed.status, await disposed.clone().text()).toBe(200);
  expect(await disposed.json()).toMatchObject({ id: "photo-eligible", dispositionType: "employee_photo", status: "disposed" });
  expect(deletedObjects).toEqual(["private/employee-media/v1/photo-eligible/photo.png"]);
  expect((sqlite.prepare("SELECT status FROM employee_retention_dispositions WHERE photo_id='photo-eligible'").get() as { status: string }).status).toBe("disposed");
  expect((sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action LIKE 'employee.profile-photo.%' AND entity_id='employee-photo'").get() as { count: number }).count).toBe(2);

  const replay = await call(ownerToken, ownerCsrf, "/admin/privacy/employee-photos/photo-eligible/dispose", { expectedEligibilityAt: eligibleAt });
  expect(replay.status).toBe(200);
  expect(deletedObjects).toHaveLength(1);
});

it("allows protected actual photo disposition only for the verified owner after holds clear", async () => {
  const { sqlite, call, deletedObjects } = setup();
  const staging = { APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_PRIVACY_ENABLED: "true" };
  const replacedAt = sqlite.prepare("SELECT replaced_at AS at FROM employee_profile_photos WHERE id='protected-photo-eligible'").get()!.at as string;
  const expectedEligibilityAt = new Date(Date.parse(replacedAt) + 30 * duration).toISOString();

  const disabled = await call(protectedOwnerToken, protectedOwnerCsrf, "/admin/privacy/employee-photos/protected-photo-eligible/dispose",
    { expectedEligibilityAt }, { ...staging, PROTECTED_PRIVACY_ENABLED: "false" });
  expect(disabled.status).toBe(404);
  const manager = await call(protectedManagerToken, protectedManagerCsrf, "/admin/privacy/employee-photos/protected-photo-eligible/dispose",
    { expectedEligibilityAt }, staging);
  expect(manager.status).toBe(403);
  const syntheticOwner = await call(ownerToken, ownerCsrf, "/admin/privacy/employee-photos/protected-photo-eligible/dispose",
    { expectedEligibilityAt }, staging);
  expect(syntheticOwner.status).toBe(401);
  const syntheticRecord = await call(protectedOwnerToken, protectedOwnerCsrf, "/admin/privacy/employee-photos/photo-eligible/dispose",
    { expectedEligibilityAt }, staging);
  expect(syntheticRecord.status).toBe(404);
  expect(deletedObjects).toEqual([]);

  sqlite.prepare(`INSERT INTO privacy_legal_holds
    VALUES ('protected-photo-hold', 'staff', 'protected-employee-record', 'legal_review', 1, 1, 'protected-owner', ?, NULL, NULL, 0)`)
    .run(new Date().toISOString());
  const held = await call(protectedOwnerToken, protectedOwnerCsrf, "/admin/privacy/employee-photos/protected-photo-eligible/dispose",
    { expectedEligibilityAt }, staging);
  expect(held.status).toBe(409);
  expect(deletedObjects).toEqual([]);

  sqlite.prepare("UPDATE privacy_legal_holds SET active=0, lifted_by='protected-owner', lifted_at=? WHERE id='protected-photo-hold'")
    .run(new Date().toISOString());
  const disposed = await call(protectedOwnerToken, protectedOwnerCsrf, "/admin/privacy/employee-photos/protected-photo-eligible/dispose",
    { expectedEligibilityAt }, staging);
  expect(disposed.status, await disposed.clone().text()).toBe(200);
  expect(await disposed.json()).toMatchObject({ id: "protected-photo-eligible", dispositionType: "employee_photo", status: "disposed" });
  expect(sqlite.prepare("SELECT status, is_synthetic FROM employee_retention_dispositions WHERE photo_id='protected-photo-eligible'").get())
    .toMatchObject({ status: "disposed", is_synthetic: 0 });
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE action LIKE 'employee.profile-photo.%' AND entity_id='protected-employee-record'").get())
    .toMatchObject({ count: 2 });
  expect(deletedObjects).toEqual(["private/employee-media/v1/protected-photo/photo.png"]);

  const replay = await call(protectedOwnerToken, protectedOwnerCsrf, "/admin/privacy/employee-photos/protected-photo-eligible/dispose",
    { expectedEligibilityAt }, staging);
  expect(replay.status).toBe(200);
  expect(deletedObjects).toHaveLength(1);
});

it("disposes an eligible protected employee photo without requiring a login account", async () => {
  const { sqlite, call, read, deletedObjects } = setup();
  const now = new Date().toISOString();
  const uploadedAt = new Date(Date.now() - 60 * duration).toISOString();
  const replacedAt = new Date(Date.now() - 31 * duration).toISOString();
  sqlite.prepare(`INSERT INTO employee_records
    (id, employee_id, classification, full_name, email, position, employment_status, revision, created_at, updated_at, is_synthetic)
    VALUES ('protected-no-login-record', 'R901', 'R', 'Protected employee', 'employee@example.test', 'Reception', 'active', 1, ?, ?, 0)`)
    .run(now, now);
  sqlite.prepare(`INSERT INTO employee_profile_photos
    (id, employee_record_id, object_key, content_type, byte_size, sha256, uploaded_by, uploaded_at, replaced_by, replaced_at, is_synthetic)
    VALUES ('protected-no-login-photo', 'protected-no-login-record', 'private/employee-media/v1/no-login/photo.png',
      'image/png', 64, ?, 'protected-owner', ?, 'protected-owner', ?, 0)`)
    .run("d".repeat(64), uploadedAt, replacedAt);
  const staging = { APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_PRIVACY_ENABLED: "true" };
  const history = await read(protectedOwnerToken, "/admin/employees/protected-no-login-record/history", staging);
  expect(history.status, await history.clone().text()).toBe(200);
  expect(await history.json()).toMatchObject({
    profilePhotos: [{ photoId: "protected-no-login-photo", eligible: true, dispositionStatus: "retained" }],
    photoDispositionEnabled: true,
  });

  const expectedEligibilityAt = new Date(Date.parse(replacedAt) + 30 * duration).toISOString();
  const disposed = await call(protectedOwnerToken, protectedOwnerCsrf,
    "/admin/privacy/employee-photos/protected-no-login-photo/dispose", { expectedEligibilityAt }, staging);
  expect(disposed.status, await disposed.clone().text()).toBe(200);
  expect(sqlite.prepare("SELECT status, is_synthetic FROM employee_retention_dispositions WHERE photo_id='protected-no-login-photo'").get())
    .toMatchObject({ status: "disposed", is_synthetic: 0 });
  expect(deletedObjects).toEqual(["private/employee-media/v1/no-login/photo.png"]);
});

it("keeps a failed owner disposition retryable in protected history", async () => {
  const { sqlite, call, read, deletedObjects, failNextPhotoDelete } = setup();
  const staging = { APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_PRIVACY_ENABLED: "true" };
  const replacedAt = sqlite.prepare("SELECT replaced_at AS at FROM employee_profile_photos WHERE id='protected-photo-eligible'").get()!.at as string;
  const expectedEligibilityAt = new Date(Date.parse(replacedAt) + 30 * duration).toISOString();
  failNextPhotoDelete();

  const first = await call(protectedOwnerToken, protectedOwnerCsrf, "/admin/privacy/employee-photos/protected-photo-eligible/dispose",
    { expectedEligibilityAt }, staging);
  expect(first.status).toBe(503);
  expect(sqlite.prepare("SELECT status FROM employee_retention_dispositions WHERE photo_id='protected-photo-eligible'").get())
    .toMatchObject({ status: "disposing" });

  const history = await read(protectedOwnerToken, "/admin/employees/protected-employee-record/history", staging);
  expect(history.status, await history.clone().text()).toBe(200);
  expect(await history.json()).toMatchObject({
    profilePhotos: [{ photoId: "protected-photo-eligible", eligible: true, dispositionStatus: "disposing" }],
    photoDispositionEnabled: true,
  });

  const retry = await call(protectedOwnerToken, protectedOwnerCsrf, "/admin/privacy/employee-photos/protected-photo-eligible/dispose",
    { expectedEligibilityAt }, staging);
  expect(retry.status, await retry.clone().text()).toBe(200);
  expect(deletedObjects).toEqual(["private/employee-media/v1/protected-photo/photo.png"]);
});

it("returns source-backed synthetic photo and metadata eligibility without activating policy", async () => {
  const { sqlite } = setup();
  const response = await worker.request("http://localhost/api/v1/admin/privacy", {
    headers: { Cookie: `nonna_session=${ownerToken}` },
  }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    async batch() { return []; },
  } as unknown as D1Database } as never);
  expect(response.status, await response.clone().text()).toBe(200);
  const body = await response.json() as {
    retention: {
      configured: boolean;
      employeePhotos: Array<{ photoId: string; reasonCode: string | null; eligible: boolean; activeLegalHold: boolean }>;
      employeeMetadata: Array<{ employeeRecordId: string; eligible: boolean; dispositionStatus: string }>;
    };
  };
  expect(body.retention.configured).toBe(false);
  expect(body.retention.employeePhotos.find((photo) => photo.photoId === "photo-eligible"))
    .toMatchObject({ reasonCode: "photo_replaced_30_days", eligible: true, activeLegalHold: false });
  expect(body.retention.employeePhotos.find((photo) => photo.photoId === "photo-too-young")?.eligible).toBe(false);
  expect(body.retention.employeePhotos.find((photo) => photo.photoId === "photo-former"))
    .toMatchObject({ reasonCode: "former_employee_photo_90_days", eligible: true });
  expect(body.retention.employeeMetadata.find((record) => record.employeeRecordId === "employee-former-metadata"))
    .toMatchObject({ eligible: true, dispositionStatus: "retained" });
});

it("blocks photo disposition under a legal hold and uses termination age for former photos", async () => {
  const { sqlite, call, read, deletedObjects, photoReadAttempts } = setup();
  const holdAt = new Date().toISOString();
  sqlite.prepare(`INSERT INTO privacy_legal_holds VALUES ('hold-photo', 'staff', 'employee-held-photo', 'legal_review', 1, 1, 'owner', ?, NULL, NULL, 1)`).run(holdAt);
  const heldReplacedAt = sqlite.prepare("SELECT replaced_at AS at FROM employee_profile_photos WHERE id='photo-held'").get()!.at as string;
  const held = await call(ownerToken, ownerCsrf, "/admin/privacy/employee-photos/photo-held/dispose", {
    expectedEligibilityAt: new Date(Date.parse(heldReplacedAt) + 30 * duration).toISOString(),
  });
  expect(held.status).toBe(409);
  expect(deletedObjects).toEqual([]);

  sqlite.prepare("UPDATE privacy_legal_holds SET active=0, lifted_by='owner', lifted_at=? WHERE id='hold-photo'").run(new Date().toISOString());
  const terminatedAt = sqlite.prepare("SELECT occurred_at AS at FROM audit_events WHERE id='former-photo-termination'").get()!.at as string;
  const former = await call(ownerToken, ownerCsrf, "/admin/privacy/employee-photos/photo-former/dispose", {
    expectedEligibilityAt: new Date(Date.parse(terminatedAt) + 90 * duration).toISOString(),
  });
  expect(former.status, await former.clone().text()).toBe(200);
  expect(await former.json()).toMatchObject({ id: "photo-former", status: "disposed" });
  expect(deletedObjects).toContain("private/employee-media/v1/photo-former/photo.png");
  const employees = await read(ownerToken, "/admin/employees");
  expect(employees.status, await employees.clone().text()).toBe(200);
  const employeeRows = await employees.json() as { employees: Array<{ id: string; profilePhotoUploadedAt: string | null }> };
  expect(employeeRows.employees.find((employee) => employee.id === "employee-former-photo")?.profilePhotoUploadedAt).toBeNull();
  const disposedPhoto = await read(ownerToken, "/admin/employees/employee-former-photo/photo");
  expect(disposedPhoto.status).toBe(404);
  expect(photoReadAttempts).toEqual([]);
});

it("recreates the staff-metadata guard after the auth-token table rebuild", () => {
  const { sqlite } = setup();
  const terminatedAt = sqlite.prepare("SELECT occurred_at AS at FROM audit_events WHERE id='former-metadata-termination'").get()!.at as string;
  const eligibilityAt = new Date(Date.parse(terminatedAt) + 365 * duration).toISOString();
  const requestedAt = new Date().toISOString();

  sqlite.prepare(`UPDATE employee_records SET full_name='Former employee', nickname=NULL, phone=NULL, position='Former employee',
    email='former+employee-former-metadata@invalid.nonna.local', supervisor_user_id=NULL, internal_notes=NULL
    WHERE id='employee-former-metadata'`).run();
  sqlite.prepare(`UPDATE users SET status='disabled', display_name='Former employee',
    email='former+former-metadata-staff@invalid.nonna.local', provider_subject=NULL WHERE id='former-metadata-staff'`).run();
  sqlite.prepare(`UPDATE employee_auth_credentials SET activated_at=NULL, pin_salt=NULL, pin_hash=NULL, pin_iterations=NULL
    WHERE employee_record_id='employee-former-metadata'`).run();
  sqlite.prepare(`UPDATE account_auth_credentials SET password_salt=NULL, password_hash=NULL, password_iterations=NULL,
    verified_email_hash=NULL, email_verified_at=NULL, failed_attempts=0, locked_until=NULL
    WHERE user_id='former-metadata-staff'`).run();
  sqlite.prepare("UPDATE sessions SET revoked_at=? WHERE user_id='former-metadata-staff'").run(requestedAt);

  expect(sqlite.prepare("SELECT COUNT(*) AS active FROM auth_email_tokens WHERE user_id='former-metadata-staff' AND revoked_at IS NULL").get())
    .toMatchObject({ active: 2 });
  expect(() => sqlite.prepare(`INSERT INTO employee_retention_dispositions
    (id, employee_record_id, photo_id, disposition_type, reason_code, eligibility_at, status,
      requested_by, requested_at, disposed_by, disposed_at, is_synthetic)
    VALUES ('unsafe-metadata-disposition', 'employee-former-metadata', NULL, 'staff_metadata',
      'staff_metadata_365_days', ?, 'disposed', 'owner', ?, 'owner', ?, 1)`)
    .run(eligibilityAt, requestedAt, requestedAt)).toThrow(/employee_retention_disposition_not_eligible/);
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM employee_retention_dispositions WHERE id='unsafe-metadata-disposition'").get())
    .toMatchObject({ count: 0 });
});

it("prevents a new hold or exception from racing a photo already in two-phase disposition", () => {
  const { sqlite } = setup();
  const replacedAt = sqlite.prepare("SELECT replaced_at AS at FROM employee_profile_photos WHERE id='photo-eligible'").get()!.at as string;
  const eligibleAt = new Date(Date.parse(replacedAt) + 30 * duration).toISOString();
  sqlite.prepare(`INSERT INTO employee_retention_dispositions
    (id, employee_record_id, photo_id, disposition_type, reason_code, eligibility_at, status,
     requested_by, requested_at, is_synthetic)
    VALUES ('photo-disposition-race', 'employee-photo', 'photo-eligible', 'employee_photo',
      'photo_replaced_30_days', ?, 'disposing', 'owner', ?, 1)`)
    .run(eligibleAt, new Date().toISOString());

  expect(() => sqlite.prepare(`INSERT INTO privacy_legal_holds
    VALUES ('hold-race', 'staff', 'employee-photo', 'legal_review', 1, 1, 'owner', ?, NULL, NULL, 1)`)
    .run(new Date().toISOString())).toThrow(/employee_photo_disposition_in_progress/);
  expect(() => sqlite.prepare(`INSERT INTO privacy_retention_exceptions
    (id, record_type, record_id, reason_code, expires_at, active, revision, created_at, is_synthetic)
    VALUES ('exception-race', 'staff', 'employee-photo', 'operational_need', NULL, 1, 1, ?, 1)`)
    .run(new Date().toISOString())).toThrow(/employee_photo_disposition_in_progress/);
});

it("requires owner approval before 365-day synthetic staff metadata minimization", async () => {
  const { sqlite, call, formerRecoveryToken, priorVerificationToken, formerManagerEmailHash } = setup();
  const terminatedAt = sqlite.prepare("SELECT occurred_at AS at FROM audit_events WHERE id='former-metadata-termination'").get()!.at as string;
  const expectedEligibilityAt = new Date(Date.parse(terminatedAt) + 365 * duration).toISOString();
  const holdAt = new Date().toISOString();
  sqlite.prepare(`INSERT INTO privacy_legal_holds
    VALUES ('hold-metadata', 'staff', 'former-metadata-staff', 'legal_review', 1, 1, 'owner', ?, NULL, NULL, 1)`).run(holdAt);
  const manager = await call(managerToken, managerCsrf, "/admin/privacy/employees/employee-former-metadata/minimize", { expectedEligibilityAt });
  expect(manager.status).toBe(403);
  const held = await call(ownerToken, ownerCsrf, "/admin/privacy/employees/employee-former-metadata/minimize", { expectedEligibilityAt });
  expect(held.status).toBe(409);
  expect(sqlite.prepare("SELECT full_name FROM employee_records WHERE id='employee-former-metadata'").get()).toMatchObject({ full_name: "Synthetic employee" });
  sqlite.prepare("UPDATE privacy_legal_holds SET active=0, lifted_by='owner', lifted_at=? WHERE id='hold-metadata'").run(new Date().toISOString());

  sqlite.prepare(`INSERT INTO sessions
    (id, user_id, token_hash, csrf_token, issued_at, expires_at, last_seen_at, revoked_at, auth_method)
    VALUES ('session-former-metadata', 'former-metadata-staff', ?, ?, ?, ?, ?, NULL, 'employee_pin')`)
    .run(createHash("sha256").update("former-employee-pin-session").digest("hex"), "former-staff-csrf",
      new Date(Date.now() - 1000).toISOString(), new Date(Date.now() + duration).toISOString(), new Date().toISOString());

  const metadata = await call(ownerToken, ownerCsrf, "/admin/privacy/employees/employee-former-metadata/minimize", { expectedEligibilityAt });
  expect(metadata.status, await metadata.clone().text()).toBe(200);
  expect(await metadata.json()).toMatchObject({ dispositionType: "staff_metadata", status: "disposed" });
  expect(sqlite.prepare("SELECT full_name, nickname, email, phone, position, supervisor_user_id, internal_notes FROM employee_records WHERE id='employee-former-metadata'").get())
    .toMatchObject({ full_name: "Former employee", nickname: null, email: "former+employee-former-metadata@invalid.nonna.local",
      phone: null, position: "Former employee", supervisor_user_id: null, internal_notes: null });
  expect(sqlite.prepare("SELECT status, email, provider_subject FROM users WHERE id='former-metadata-staff'").get())
    .toMatchObject({ status: "disabled", email: "former+former-metadata-staff@invalid.nonna.local", provider_subject: null });
  expect(sqlite.prepare("SELECT activated_at, pin_hash, pin_salt FROM employee_auth_credentials WHERE employee_record_id='employee-former-metadata'").get())
    .toMatchObject({ activated_at: null, pin_hash: null, pin_salt: null });
  expect(sqlite.prepare(`SELECT password_salt, password_hash, password_iterations, verified_email_hash,
      email_verified_at, failed_attempts, locked_until FROM account_auth_credentials WHERE user_id='former-metadata-staff'`).get())
    .toMatchObject({ password_salt: null, password_hash: null, password_iterations: null,
      verified_email_hash: null, email_verified_at: null, failed_attempts: 0, locked_until: null });
  const originalEmailHash = sqlite.prepare("SELECT COUNT(*) AS count FROM auth_email_tokens WHERE email_hash=?").get(formerManagerEmailHash) as { count: number };
  const oldRecoveryHash = createHash("sha256").update(formerRecoveryToken).digest("hex");
  const oldVerificationHash = createHash("sha256").update(priorVerificationToken).digest("hex");
  const originalTokenHashes = sqlite.prepare("SELECT COUNT(*) AS count FROM auth_email_tokens WHERE token_hash IN (?, ?)")
    .get(oldRecoveryHash, oldVerificationHash) as { count: number };
  expect(originalEmailHash.count).toBe(0);
  expect(originalTokenHashes.count).toBe(0);
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM auth_email_tokens WHERE user_id='former-metadata-staff' AND revoked_at IS NULL").get())
    .toMatchObject({ count: 0 });
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM auth_email_tokens WHERE user_id='former-metadata-staff'").get())
    .toMatchObject({ count: 2 });
  const oldRecovery = await call(ownerToken, ownerCsrf, "/auth/dev/manager/pin-recovery/complete",
    { token: formerRecoveryToken, pin: "123456", pinConfirmation: "123456" });
  expect(oldRecovery.status).toBe(410);
  expect(sqlite.prepare("SELECT activated_at, pin_hash, pin_salt, pin_iterations FROM employee_auth_credentials WHERE employee_record_id='employee-former-metadata'").get())
    .toMatchObject({ activated_at: null, pin_hash: null, pin_salt: null, pin_iterations: null });
  expect(sqlite.prepare("SELECT status FROM users WHERE id='former-metadata-staff'").get()).toMatchObject({ status: "disabled" });
  expect(sqlite.prepare("SELECT COUNT(*) AS count FROM auth_email_tokens WHERE user_id='former-metadata-staff' AND revoked_at IS NULL").get())
    .toMatchObject({ count: 0 });
  expect(sqlite.prepare("SELECT revoked_at FROM sessions WHERE id='session-former-metadata'").get())
    .toMatchObject({ revoked_at: expect.any(String) });
  expect(sqlite.prepare("SELECT action FROM audit_events WHERE action='employee.staff-metadata.minimized'").get()).toBeTruthy();
});
