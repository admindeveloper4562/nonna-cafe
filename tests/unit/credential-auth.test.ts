import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, expect, it, vi } from "vitest";
import worker from "../../src/worker";
import { deriveSecretHash, fromHex } from "../../src/modules/employee-auth";

type MailMessage = { idempotencyKey: string; to: string[]; subject: string; text: string };
const databases: DatabaseSync[] = [];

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

function setup(bindings: Record<string, unknown> = {}, seedLegacyToken = false, seedProtectedOwner = false) {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys=ON");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,display_name TEXT NOT NULL,role TEXT NOT NULL,
      status TEXT NOT NULL,auth_provider TEXT NOT NULL,provider_subject TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY,user_id TEXT,employee_id TEXT NOT NULL,classification TEXT NOT NULL,
      full_name TEXT NOT NULL,email TEXT NOT NULL,employment_status TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,nickname TEXT,phone TEXT,position TEXT,supervisor_user_id TEXT,internal_notes TEXT);
    CREATE TABLE employee_profile_photos(id TEXT PRIMARY KEY,employee_record_id TEXT,is_synthetic INTEGER,replaced_at TEXT);
    CREATE TABLE privacy_legal_holds(record_type TEXT,record_id TEXT,active INTEGER,is_synthetic INTEGER);
    CREATE TABLE privacy_retention_exceptions(record_type TEXT,record_id TEXT,active INTEGER,is_synthetic INTEGER,expires_at TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,csrf_token TEXT NOT NULL,issued_at TEXT NOT NULL,expires_at TEXT NOT NULL,
      revoked_at TEXT,last_seen_at TEXT,auth_method TEXT NOT NULL DEFAULT 'development'
        CHECK(auth_method IN ('development','employee_pin')));
    CREATE INDEX sessions_active_lookup ON sessions(token_hash,expires_at) WHERE revoked_at IS NULL;
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT PRIMARY KEY REFERENCES employee_records(id),
      setup_expires_at TEXT NOT NULL,activated_at TEXT,pin_salt TEXT,pin_hash TEXT,pin_iterations INTEGER,
      failed_attempts INTEGER NOT NULL DEFAULT 0,locked_until TEXT,credential_revision INTEGER NOT NULL DEFAULT 1,
      last_operation_id TEXT NOT NULL DEFAULT 'initial',reset_by TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE role_permissions(role TEXT NOT NULL,capability TEXT NOT NULL,PRIMARY KEY(role,capability));
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT NOT NULL,entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,request_id TEXT NOT NULL,occurred_at TEXT NOT NULL,details_json TEXT NOT NULL);
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0067_auth_email_recovery.sql"), "utf8"));
  sqlite.exec(`CREATE TABLE employee_retention_dispositions (
      id TEXT PRIMARY KEY, employee_record_id TEXT, photo_id TEXT, disposition_type TEXT, reason_code TEXT,
      eligibility_at TEXT, status TEXT, requested_by TEXT, requested_at TEXT, disposed_by TEXT, disposed_at TEXT,
      is_synthetic INTEGER);
    CREATE TRIGGER employee_retention_disposition_insert_guard BEFORE INSERT ON employee_retention_dispositions
      BEGIN SELECT RAISE(ABORT, 'placeholder_guard'); END;`);
  const now = new Date().toISOString();
  for (const [id, email, role] of [
    ["dev-owner", "owner@nonna.test", "owner"],
    ["dev-marketing", "marketing@nonna.test", "marketing"],
    ["dev-manager", "manager@nonna.test", "manager"],
  ]) {
    sqlite.prepare("INSERT INTO users(id,email,display_name,role,status,auth_provider,created_at,updated_at) VALUES(?,?,?,?,'active','development',?,?)")
      .run(id, email, role, role, now, now);
  }
  sqlite.prepare(`INSERT INTO employee_records(id,user_id,employee_id,classification,full_name,email,employment_status,updated_at)
    VALUES('employee-manager','dev-manager','M001','M','Manager','manager@nonna.test','active',?)`).run(now);
  if (seedLegacyToken) sqlite.prepare(`INSERT INTO auth_email_tokens
    (id,user_id,purpose,token_hash,email_hash,user_revision,request_id,created_at,expires_at,delivery_status)
    VALUES('legacy-token','dev-owner','account_email_verification',?,?,1,'legacy-request',?,?,'delivered')`)
    .run("a".repeat(64), "b".repeat(64), now, new Date(Date.now() + 60_000).toISOString());
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0072_auth_email_provider_acceptance.sql"), "utf8"));
  sqlite.exec(`ALTER TABLE users ADD COLUMN is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic IN (0,1));
    CREATE TRIGGER user_synthetic_status_immutable BEFORE UPDATE OF is_synthetic ON users
      WHEN NEW.is_synthetic <> OLD.is_synthetic BEGIN SELECT RAISE(ABORT,'user_synthetic_status_immutable'); END;
    CREATE TABLE protected_auth_identities(user_id TEXT PRIMARY KEY REFERENCES users(id),
      auth_method TEXT NOT NULL CHECK(auth_method IN ('email_password','employee_pin')),
      is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK(is_synthetic=0),created_at TEXT NOT NULL,activated_at TEXT NOT NULL);
    CREATE TRIGGER protected_auth_identity_insert_guard BEFORE INSERT ON protected_auth_identities
      WHEN NOT EXISTS(SELECT 1 FROM users user JOIN account_auth_credentials credential ON credential.user_id=user.id
        WHERE user.id=NEW.user_id AND user.status='active' AND user.is_synthetic=0
          AND user.role IN ('owner','marketing') AND NEW.auth_method='email_password'
          AND credential.password_hash IS NOT NULL AND credential.email_verified_at IS NOT NULL
          AND credential.verified_email_hash IS NOT NULL)
      BEGIN SELECT RAISE(ABORT,'protected_auth_identity_requires_verified_active_account'); END;
    CREATE TRIGGER protected_auth_identity_immutable BEFORE UPDATE ON protected_auth_identities
      BEGIN SELECT RAISE(ABORT,'protected_auth_identity_immutable'); END;`);
  if (seedProtectedOwner) {
    sqlite.prepare(`INSERT INTO users(id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
      VALUES('protected-owner','protected-owner@nonna.test','Owner','owner','active','development',?,?,0)`)
      .run(now, now);
    const salt = "11".repeat(16);
    const passwordHash = createHash("sha256").update("protected-owner-password").digest("hex");
    sqlite.prepare(`INSERT INTO account_auth_credentials(user_id,password_salt,password_hash,password_iterations,updated_at)
      VALUES('protected-owner',?,?,200000,?)`).run(salt, passwordHash, now);
  }
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0080_protected_auth_email_verification.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0081_protected_owner_bootstrap.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0082_employee_roster_provenance.sql"), "utf8"));
  sqlite.exec(`CREATE TABLE employee_email_change_requests (
    id TEXT PRIMARY KEY, employee_record_id TEXT NOT NULL, user_id TEXT NOT NULL, pending_email TEXT,
    pending_email_hash TEXT NOT NULL, employee_revision INTEGER NOT NULL, user_revision INTEGER NOT NULL,
    requested_by TEXT NOT NULL, requested_at TEXT NOT NULL, expires_at TEXT NOT NULL,
    completed_at TEXT, revoked_at TEXT, is_synthetic INTEGER NOT NULL DEFAULT 0)`);
  sqlite.exec(`CREATE TABLE e2e_auth_email_sink (token_id TEXT PRIMARY KEY, message_json TEXT NOT NULL CHECK (json_valid(message_json)), created_at TEXT NOT NULL)`);
  sqlite.prepare(`INSERT INTO employee_auth_credentials(employee_record_id,setup_expires_at,activated_at,pin_salt,pin_hash,
    pin_iterations,created_at,updated_at) VALUES('employee-manager',?,'${now}','${"a".repeat(32)}','${"b".repeat(64)}',200000,?,?)`)
    .run(new Date(Date.now() + 86_400_000).toISOString(), now, now);
  sqlite.prepare("INSERT INTO role_permissions(role,capability) VALUES('owner','*'),('marketing','content:write'),('manager','employees:write')").run();
  const ownerToken = "local-owner-session";
  const managerToken = "local-manager-session";
  const tokenHash = (value: string) => createHash("sha256").update(value).digest("hex");
  sqlite.prepare(`INSERT INTO sessions(id,user_id,token_hash,csrf_token,issued_at,expires_at,auth_method)
    VALUES('owner-session','dev-owner',?,'csrf-owner',?,?,'development'),
      ('manager-session','dev-manager',?,'csrf-manager',?,?,'employee_pin')`)
    .run(tokenHash(ownerToken), now, new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      tokenHash(managerToken), now, new Date(Date.now() + 60 * 60 * 1000).toISOString());
  const messages: MailMessage[] = [];
  const db = {
    prepare: (sql: string) => new SqliteStatement(sqlite, sql),
    async batch(statements: D1PreparedStatement[]) {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements as unknown as SqliteStatement[]) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  } as unknown as D1Database;
  const env = { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB: db,
    AUTH_EMAIL_SINK: { async sendEmail(message: MailMessage) { messages.push(message); return { accepted: true as const }; } },
    ...bindings };
  const request = (path: string, body: unknown, actor?: "owner" | "manager") => worker.request(
    `${env.APP_ENV === "staging" ? "https://staging-nonna.test" : "http://localhost"}/api/v1/auth${path}`,
    { method: "POST", headers: {
      Origin: env.APP_ENV === "staging" ? "https://staging-nonna.test" : "http://localhost",
      "Content-Type": "application/json",
      ...(actor === "owner" ? { Cookie: `nonna_session=${ownerToken}`, "X-CSRF-Token": "csrf-owner" } : {}),
      ...(actor === "manager" ? { Cookie: `nonna_session=${managerToken}`, "X-CSRF-Token": "csrf-manager" } : {}),
    }, body: JSON.stringify(body) }, env as never,
  );
  const mailbox = (email: string, actor?: "owner" | "manager") => worker.request(
    `http://localhost/api/v1/auth/dev/mailbox?email=${encodeURIComponent(email)}`, {
      method: "GET",
      headers: actor === "owner" ? { Cookie: `nonna_session=${ownerToken}` }
        : actor === "manager" ? { Cookie: `nonna_session=${managerToken}` } : {},
    }, env as never,
  );
  return { sqlite, messages, request, mailbox, ownerToken, managerToken };
}

afterEach(() => {
  vi.unstubAllGlobals();
  for (const db of databases.splice(0)) db.close();
});

function rawToken(message: MailMessage) { return message.text.split(": ").at(-1)!; }

it("requires owner email verification before password sessions and recovers passwords with one-use tokens", async () => {
  const { sqlite, messages, request } = setup();
  const setupResponse = await request("/dev/password/setup", { password: "synthetic-owner-password", passwordConfirmation: "synthetic-owner-password" }, "owner");
  expect(setupResponse.status).toBe(202);
  expect(messages).toHaveLength(1);
  expect(messages[0]).toMatchObject({ to: ["owner@nonna.test"], idempotencyKey: expect.stringMatching(/^auth-account_email_verification:/) });
  const verificationToken = rawToken(messages[0]!);
  const storedToken = sqlite.prepare("SELECT token_hash AS hash, delivery_status AS delivery FROM auth_email_tokens").get() as { hash: string; delivery: string };
  expect(storedToken.hash).not.toBe(verificationToken);
  expect(storedToken.delivery).toBe("delivered");

  expect((await request("/dev/password/session", { email: "owner@nonna.test", password: "synthetic-owner-password" })).status).toBe(401);
  const verified = await request("/dev/email/verification/complete", { token: verificationToken });
  expect(verified.status).toBe(200);
  expect(await verified.json()).toEqual({ verified: true });
  const loggedIn = await request("/dev/password/session", { email: "owner@nonna.test", password: "synthetic-owner-password" });
  expect(loggedIn.status).toBe(201);
  expect(loggedIn.headers.get("set-cookie")).toContain("HttpOnly");
  expect(sqlite.prepare("SELECT auth_method AS method FROM sessions WHERE user_id='dev-owner' AND id <> 'owner-session' AND revoked_at IS NULL").get())
    .toMatchObject({ method: "email_password" });

  sqlite.prepare("UPDATE auth_email_rate_limits SET last_requested_at = '2000-01-01T00:00:00.000Z' WHERE user_id = 'dev-owner'").run();
  expect((await request("/dev/password/recovery/request", { email: "owner@nonna.test" })).status).toBe(202);
  const recoveryToken = rawToken(messages.at(-1)!);
  expect((await request("/dev/password/recovery/complete", {
    token: recoveryToken, password: "synthetic-owner-password-new", passwordConfirmation: "synthetic-owner-password-new",
  })).status).toBe(200);
  expect(sqlite.prepare("SELECT revoked_at FROM sessions WHERE user_id='dev-owner' AND revoked_at IS NULL").get()).toBeUndefined();
  expect((await request("/dev/password/recovery/complete", {
    token: recoveryToken, password: "synthetic-owner-password-new", passwordConfirmation: "synthetic-owner-password-new",
  })).status).toBe(410);
  expect((await request("/dev/password/session", { email: "owner@nonna.test", password: "synthetic-owner-password-new" })).status).toBe(201);
});

it("allows only a verified manager recovery email to reset that manager's own PIN and revokes sessions", async () => {
  const { sqlite, messages, request } = setup();
  expect((await request("/dev/manager/email-verification/request", {}, "manager")).status).toBe(202);
  const verifyToken = rawToken(messages[0]!);
  expect((await request("/dev/email/verification/complete", { token: verifyToken })).status).toBe(200);
  sqlite.prepare("UPDATE auth_email_rate_limits SET last_requested_at = '2000-01-01T00:00:00.000Z' WHERE user_id = 'dev-manager'").run();
  expect((await request("/dev/manager/pin-recovery/request", { email: "manager@nonna.test" })).status).toBe(202);
  const recoveryToken = rawToken(messages.at(-1)!);
  expect((await request("/dev/manager/pin-recovery/complete", { token: recoveryToken, pin: "135790", pinConfirmation: "135790" })).status).toBe(200);
  const credential = sqlite.prepare(`SELECT pin_salt AS salt,pin_hash AS hash,pin_iterations AS iterations,
    failed_attempts AS attempts,locked_until AS locked FROM employee_auth_credentials WHERE employee_record_id='employee-manager'`).get() as {
      salt: string; hash: string; iterations: number; attempts: number; locked: string | null;
    };
  expect(credential.hash).toBe(await deriveSecretHash("135790", fromHex(credential.salt), credential.iterations));
  expect(credential).toMatchObject({ attempts: 0, locked: null });
  expect(sqlite.prepare("SELECT revoked_at FROM sessions WHERE id='manager-session'").get()).not.toBeNull();
  expect(sqlite.prepare("SELECT role FROM users WHERE id='dev-manager'").get()).toMatchObject({ role: "manager" });
  expect(sqlite.prepare("SELECT classification FROM employee_records WHERE id='employee-manager'").get()).toMatchObject({ classification: "M" });
  expect(sqlite.prepare("SELECT action FROM audit_events WHERE action='employee.auth.pin.recovered'").get()).not.toBeNull();
  expect((await request("/dev/manager/pin-recovery/complete", { token: recoveryToken, pin: "246810", pinConfirmation: "246810" })).status).toBe(410);
});

it("enforces per-account cooldown and refuses expired email verification tokens", async () => {
  const { sqlite, messages, request } = setup();
  expect((await request("/dev/password/setup", { password: "synthetic-owner-password", passwordConfirmation: "synthetic-owner-password" }, "owner")).status).toBe(202);
  expect(messages).toHaveLength(1);
  expect((await request("/dev/email/verification/request", {}, "owner")).status).toBe(202);
  expect(messages).toHaveLength(1);
  const expiredToken = rawToken(messages[0]!);
  sqlite.prepare("UPDATE auth_email_tokens SET created_at='1999-12-31T23:45:00.000Z', expires_at='2000-01-01T00:00:00.000Z' WHERE token_hash=?")
    .run(createHash("sha256").update(expiredToken).digest("hex"));
  expect((await request("/dev/email/verification/complete", { token: expiredToken })).status).toBe(410);
  const rateLimit = sqlite.prepare("SELECT request_count AS count FROM auth_email_rate_limits WHERE user_id='dev-owner'").get() as { count: number };
  expect(rateLimit.count).toBe(1);
});

it("limits issuance to five per account per hour and applies a five-failure password cooldown", async () => {
  const { sqlite, messages, request } = setup();
  expect((await request("/dev/password/setup", { password: "synthetic-owner-password", passwordConfirmation: "synthetic-owner-password" }, "owner")).status).toBe(202);
  for (let index = 0; index < 4; index += 1) {
    sqlite.prepare("UPDATE auth_email_rate_limits SET last_requested_at = '2000-01-01T00:00:00.000Z' WHERE user_id='dev-owner'").run();
    expect((await request("/dev/email/verification/request", {}, "owner")).status).toBe(202);
  }
  sqlite.prepare("UPDATE auth_email_rate_limits SET last_requested_at = '2000-01-01T00:00:00.000Z' WHERE user_id='dev-owner'").run();
  expect((await request("/dev/email/verification/request", {}, "owner")).status).toBe(202);
  expect(messages).toHaveLength(5);
  expect(sqlite.prepare("SELECT request_count AS count FROM auth_email_rate_limits WHERE user_id='dev-owner'").get())
    .toMatchObject({ count: 5 });

  const token = rawToken(messages.at(-1)!);
  expect((await request("/dev/email/verification/complete", { token })).status).toBe(200);
  for (let index = 0; index < 5; index += 1) {
    expect((await request("/dev/password/session", { email: "owner@nonna.test", password: "incorrect-password" })).status).toBe(401);
  }
  const locked = sqlite.prepare("SELECT failed_attempts AS attempts, locked_until AS until FROM account_auth_credentials WHERE user_id='dev-owner'").get() as {
    attempts: number; until: string | null;
  };
  expect(locked.attempts).toBe(5);
  expect(locked.until).toBeTruthy();
  expect((await request("/dev/password/session", { email: "owner@nonna.test", password: "synthetic-owner-password" })).status).toBe(401);

  sqlite.prepare("UPDATE account_auth_credentials SET locked_until='2000-01-01T00:00:00.000Z' WHERE user_id='dev-owner'").run();
  expect((await request("/dev/password/session", { email: "owner@nonna.test", password: "synthetic-owner-password" })).status).toBe(201);
  expect(sqlite.prepare("SELECT failed_attempts AS attempts, locked_until AS until FROM account_auth_credentials WHERE user_id='dev-owner'").get())
    .toMatchObject({ attempts: 0, until: null });
});

it("keeps email-password routes unavailable outside local development", async () => {
  const { sqlite } = setup();
  expect(() => sqlite.prepare(`INSERT INTO sessions(id,user_id,token_hash,csrf_token,issued_at,expires_at,auth_method)
    VALUES('unverified-email-session','dev-owner','unused-hash','csrf','2026-01-01T00:00:00.000Z','2026-01-01T01:00:00.000Z','email_password')`)
    .run()).toThrow(/email_password_session_requires_verified_development_account/);

  const response = await worker.request("https://example.com/api/v1/auth/dev/password/session", {
    method: "POST", headers: { Origin: "https://example.com", "Content-Type": "application/json" },
    body: JSON.stringify({ email: "owner@nonna.test", password: "synthetic-owner-password" }),
  }, { APP_ENV: "production", DEV_AUTH_ENABLED: "false" } as never);
  expect(response.status).toBe(404);
});

it("verifies a protected email once without granting a password-only staging owner session", async () => {
  const { sqlite, messages, request } = setup({
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
  }, false, true);
  const salt = "22".repeat(16);
  const passwordHash = await deriveSecretHash("protected-owner-password", fromHex(salt), 200_000);
  sqlite.prepare(`UPDATE account_auth_credentials SET password_salt=?,password_hash=?,password_iterations=200000
    WHERE user_id='protected-owner'`).run(salt, passwordHash);

  expect((await request("/protected/password/session", {
    email: "protected-owner@nonna.test", password: "protected-owner-password",
  })).status).toBe(401);
  expect((await request("/protected/email/verification/request", {
    email: "protected-owner@nonna.test",
  })).status).toBe(202);
  expect(messages).toHaveLength(1);
  const token = rawToken(messages[0]!);
  expect(sqlite.prepare(`SELECT is_synthetic AS synthetic,token_hash AS hash FROM auth_email_tokens`).get())
    .toMatchObject({ synthetic: 0, hash: createHash("sha256").update(token).digest("hex") });
  expect((await request("/protected/email/verification/complete", { token })).status).toBe(200);
  expect((await request("/protected/email/verification/complete", { token })).status).toBe(410);
  expect(sqlite.prepare(`SELECT auth_method AS method,is_synthetic AS synthetic,activated_at AS activated
    FROM protected_auth_identities WHERE user_id='protected-owner'`).get())
    .toMatchObject({ method: "email_password", synthetic: 0, activated: expect.any(String) });

  const login = await request("/protected/password/session", {
    email: "protected-owner@nonna.test", password: "protected-owner-password",
  });
  expect(login.status).toBe(401);
  expect(login.headers.get("set-cookie")).toBeNull();
  expect(sqlite.prepare(`SELECT auth_method AS method FROM sessions
    WHERE user_id='protected-owner' AND auth_method='email_password'`).get()).toBeUndefined();
});

it("creates the isolated test owner only after email possession and password setup", async () => {
  const email = "first-owner@nonna.test";
  const { sqlite, messages, request } = setup({
    APP_ENV: "test", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "disposable",
    TEST_RESOURCE_SCOPE: "disposable", TEST_AUTH_EMAIL_SINK_ENABLED: "true", TEST_OPERATION_ENABLED: "false",
    TEST_PUBLIC_CONTENT_ENABLED: "false", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_CMS_ENABLED: "true", PROTECTED_OWNER_EMAIL: email, AUTH_EMAIL_SINK: undefined,
  });

  expect((await request("/protected/owner/bootstrap/request", {})).status).toBe(202);
  expect(messages).toHaveLength(0);
  const queued = sqlite.prepare("SELECT message_json AS message FROM e2e_auth_email_sink").all() as { message: string }[];
  expect(queued).toHaveLength(1);
  const message = JSON.parse(queued[0]!.message) as MailMessage;
  expect(message).toMatchObject({ to: [email], idempotencyKey: expect.stringMatching(/^auth-account_email_verification:/) });
  const pending = sqlite.prepare(`SELECT user.id, user.is_synthetic AS isSynthetic, credential.password_hash AS passwordHash
    FROM protected_owner_bootstrap bootstrap JOIN users user ON user.id = bootstrap.user_id
    JOIN account_auth_credentials credential ON credential.user_id = user.id WHERE bootstrap.singleton_id = 1`).get() as {
      id: string; isSynthetic: number; passwordHash: string | null;
    };
  expect(pending).toMatchObject({ isSynthetic: 0, passwordHash: null });

  const token = rawToken(message);
  expect((await request("/protected/email/verification/complete", { token })).status).toBe(410);
  expect(sqlite.prepare("SELECT consumed_at AS consumed FROM auth_email_tokens").get()).toMatchObject({ consumed: null });
  expect((await request("/protected/owner/bootstrap/complete", {
    token, password: "first-owner-password", passwordConfirmation: "first-owner-password",
  })).status).toBe(200);
  expect(sqlite.prepare(`SELECT bootstrap.completed_at AS completed, credential.email_verified_at AS verified,
      credential.password_hash AS passwordHash
    FROM protected_owner_bootstrap bootstrap JOIN account_auth_credentials credential ON credential.user_id = bootstrap.user_id
    WHERE bootstrap.singleton_id = 1`).get()).toMatchObject({
      completed: expect.any(String), verified: expect.any(String), passwordHash: expect.any(String),
    });
  expect(sqlite.prepare(`SELECT identity.auth_method AS method, identity.is_synthetic AS isSynthetic
    FROM protected_auth_identities identity JOIN protected_owner_bootstrap bootstrap ON bootstrap.user_id = identity.user_id
    WHERE bootstrap.singleton_id = 1`).get()).toEqual({ method: "email_password", isSynthetic: 0 });
  expect((await request("/protected/owner/bootstrap/complete", {
    token, password: "first-owner-password", passwordConfirmation: "first-owner-password",
  })).status).toBe(410);
  expect((await request("/protected/password/session", { email, password: "first-owner-password" })).status).toBe(201);
});

it("stores isolated owner bootstrap mail in a non-network sink while keeping the durable token hash-only", async () => {
  let fetchCount = 0;
  const fetcher: typeof fetch = async () => {
    fetchCount += 1;
    return new Response(JSON.stringify({ id: "unexpected-live-provider-request" }), { status: 200 });
  };
  const email = "isolated-owner@nonna.test";
  const { sqlite, messages, request } = setup({
    APP_ENV: "test", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "disposable",
    TEST_RESOURCE_SCOPE: "disposable", TEST_AUTH_EMAIL_SINK_ENABLED: "true", TEST_OPERATION_ENABLED: "false",
    TEST_PUBLIC_CONTENT_ENABLED: "false", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_CMS_ENABLED: "true", PROTECTED_OWNER_EMAIL: email,
    AUTH_EMAIL_SINK: undefined, AUTH_EMAIL_FETCHER: fetcher,
  });

  expect((await request("/protected/owner/bootstrap/request", {})).status).toBe(202);
  expect(fetchCount).toBe(0);
  expect(messages).toHaveLength(0);
  const queued = sqlite.prepare("SELECT token_id AS tokenId,message_json AS messageJson FROM e2e_auth_email_sink").get() as {
    tokenId: string; messageJson: string;
  };
  const message = JSON.parse(queued.messageJson) as MailMessage;
  expect(message.to).toEqual([email]);
  const token = rawToken(message);
  expect(sqlite.prepare(`SELECT token_hash AS tokenHash,delivery_status AS delivery,provider_request_id AS providerRequestId
    FROM auth_email_tokens WHERE id=?`).get(queued.tokenId)).toMatchObject({
      tokenHash: createHash("sha256").update(token).digest("hex"), delivery: "delivered", providerRequestId: null,
    });
  expect((sqlite.prepare("SELECT token_hash AS tokenHash FROM auth_email_tokens WHERE id=?").get(queued.tokenId) as { tokenHash: string }).tokenHash)
    .not.toBe(token);
  expect(sqlite.prepare("DELETE FROM e2e_auth_email_sink WHERE token_id=?").run(queued.tokenId).changes).toBe(1);
  expect(sqlite.prepare("SELECT count(*) AS count FROM e2e_auth_email_sink").get()).toEqual({ count: 0 });
  expect((await request("/protected/owner/bootstrap/complete", {
    token, password: "isolated-owner-password", passwordConfirmation: "isolated-owner-password",
  })).status).toBe(200);
  expect((await request("/protected/password/session", { email, password: "isolated-owner-password" })).status).toBe(201);
});

it("keeps disposable bootstrap allowlisted and idempotent while denying unguarded staging", async () => {
  const { sqlite, messages, request } = setup({
    APP_ENV: "test", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "disposable",
    TEST_RESOURCE_SCOPE: "disposable", TEST_AUTH_EMAIL_SINK_ENABLED: "true", TEST_OPERATION_ENABLED: "false",
    TEST_PUBLIC_CONTENT_ENABLED: "false", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_CMS_ENABLED: "true", PROTECTED_OWNER_EMAIL: "first-owner@nonna.test", AUTH_EMAIL_SINK: undefined,
  });
  expect((await request("/protected/owner/bootstrap/request", {})).status).toBe(202);
  expect((await request("/protected/owner/bootstrap/request", {})).status).toBe(202);
  expect(messages).toHaveLength(0);
  expect(sqlite.prepare("SELECT count(*) AS count FROM e2e_auth_email_sink").get()).toEqual({ count: 1 });
  expect(sqlite.prepare("SELECT count(*) AS count FROM users WHERE is_synthetic = 0").get()).toEqual({ count: 1 });

  const queued = sqlite.prepare("SELECT message_json AS message FROM e2e_auth_email_sink").get() as { message: string };
  const token = rawToken(JSON.parse(queued.message) as MailMessage);
  expect((await request("/protected/owner/bootstrap/complete", {
    token, password: "first-owner-password", passwordConfirmation: "first-owner-password",
  })).status).toBe(200);
  expect((await request("/protected/owner/bootstrap/request", {})).status).toBe(202);
  expect(messages).toHaveLength(0);
  expect(sqlite.prepare("SELECT count(*) AS count FROM e2e_auth_email_sink").get()).toEqual({ count: 1 });
  expect(sqlite.prepare("SELECT count(*) AS count FROM users WHERE is_synthetic = 0").get()).toEqual({ count: 1 });

  const noAllowlist = setup({ APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true" });
  expect((await noAllowlist.request("/protected/owner/bootstrap/request", {})).status).toBe(404);
  expect(noAllowlist.messages).toHaveLength(0);
  expect(noAllowlist.sqlite.prepare("SELECT count(*) AS count FROM users WHERE is_synthetic = 0").get()).toEqual({ count: 0 });

  const fixedAllowlist = setup({
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_OWNER_EMAIL: "first-owner@nonna.test",
  });
  expect((await fixedAllowlist.request("/protected/owner/bootstrap/request", { email: "unapproved@nonna.test" })).status).toBe(404);
  expect(fixedAllowlist.messages).toHaveLength(0);
  expect(fixedAllowlist.sqlite.prepare("SELECT count(*) AS count FROM users WHERE is_synthetic = 0").get()).toEqual({ count: 0 });

  const local = await worker.request("http://localhost/api/v1/auth/protected/owner/bootstrap/request", {
    method: "POST", headers: { Origin: "http://localhost", "Content-Type": "application/json" }, body: "{}",
  }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", PROTECTED_AUTH_ENABLED: "true", PROTECTED_OWNER_EMAIL: "first-owner@nonna.test" } as never);
  expect(local.status).toBe(404);
});

it("runs production owner bootstrap only with explicit email approvals and an isolated provider stub", async () => {
  const email = "first-owner@nonna.test";
  const requests: Array<{ url: string; init: RequestInit }> = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify({ id: "isolated-resend-acceptance" }), { status: 200 });
  }));
  const authorized = {
    APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PRODUCTION_AUTH_ENABLED: "true",
    PRODUCTION_OWNER_ACCESS_APPROVED: "true", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
    PROTECTED_OWNER_EMAIL: email, AUTH_EMAIL_LIVE_ENABLED: "true", RESEND_DELIVERY_ENABLED: "true",
    RESEND_LIVE_DELIVERY_APPROVED: "true", RESEND_API_KEY: "isolated-placeholder-key", RESEND_REPLY_TO: "owner@example.test",
  };
  const { sqlite, messages, request } = setup(authorized);

  expect((await request("/protected/owner/bootstrap/request", {})).status).toBe(202);
  expect(messages).toHaveLength(0);
  expect(requests).toHaveLength(1);
  expect(requests[0]?.url).toBe("https://api.resend.com/emails");
  const payload = JSON.parse(String(requests[0]?.init.body)) as { to: string[]; text: string };
  expect(payload.to).toEqual([email]);
  const token = payload.text.split(": ").at(-1)!;
  const storedToken = sqlite.prepare("SELECT is_synthetic AS isSynthetic,delivery_status AS status,token_hash AS tokenHash FROM auth_email_tokens")
    .get() as { isSynthetic: number; status: string; tokenHash: string };
  expect(storedToken).toMatchObject({
    isSynthetic: 0, status: "provider_accepted", tokenHash: createHash("sha256").update(token).digest("hex"),
  });
  expect(storedToken.tokenHash).not.toBe(token);

  const completion = await request("/protected/owner/bootstrap/complete", {
    token, password: "first-owner-password", passwordConfirmation: "first-owner-password",
  });
  expect(completion.status).toBe(200);
  expect(sqlite.prepare(`SELECT bootstrap.completed_at AS completed, credential.email_verified_at AS verified,
      credential.password_hash AS passwordHash
    FROM protected_owner_bootstrap bootstrap JOIN account_auth_credentials credential ON credential.user_id = bootstrap.user_id
    WHERE bootstrap.singleton_id = 1`).get()).toMatchObject({
    completed: expect.any(String), verified: expect.any(String), passwordHash: expect.any(String),
  });

  const blocked = setup({ ...authorized, AUTH_EMAIL_LIVE_ENABLED: "false" });
  expect((await blocked.request("/protected/owner/bootstrap/request", {})).status).toBe(404);
  expect(blocked.messages).toHaveLength(0);
  expect(blocked.sqlite.prepare("SELECT count(*) AS count FROM users WHERE is_synthetic = 0").get()).toEqual({ count: 0 });
});

it("keeps email-only password recovery disabled for a verified staging owner", async () => {
  const { sqlite, messages, request } = setup({
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
  }, false, true);
  const salt = "33".repeat(16);
  const originalPassword = "protected-owner-password";
  const passwordHash = await deriveSecretHash(originalPassword, fromHex(salt), 200_000);
  sqlite.prepare(`UPDATE account_auth_credentials SET password_salt=?,password_hash=?,password_iterations=200000
    WHERE user_id='protected-owner'`).run(salt, passwordHash);
  expect((await request("/protected/email/verification/request", { email: "protected-owner@nonna.test" })).status).toBe(202);
  expect((await request("/protected/email/verification/complete", { token: rawToken(messages[0]!) })).status).toBe(200);
  expect((await request("/protected/password/session", { email: "protected-owner@nonna.test", password: originalPassword })).status).toBe(401);
  sqlite.prepare("UPDATE auth_email_rate_limits SET last_requested_at='2000-01-01T00:00:00.000Z' WHERE user_id='protected-owner'").run();
  expect((await request("/protected/password/recovery/request", { email: "protected-owner@nonna.test" })).status).toBe(202);
  expect(messages).toHaveLength(1);
  expect(sqlite.prepare("SELECT count(*) AS count FROM auth_email_tokens WHERE purpose='account_password_recovery'").get())
    .toEqual({ count: 0 });
  expect((await request("/protected/password/recovery/complete", {
    token: "a".repeat(64), password: "protected-owner-password-new", passwordConfirmation: "protected-owner-password-new",
  })).status).toBe(410);
  expect(sqlite.prepare("SELECT password_hash AS hash FROM account_auth_credentials WHERE user_id='protected-owner'").get())
    .toEqual({ hash: passwordHash });
});

it("preserves existing token delivery state and the role-scope insert guard in migration 0072", () => {
  const { sqlite } = setup({}, true);
  const legacy = sqlite.prepare(`SELECT delivery_status AS delivery,delivery_attempt_count AS attempts,
    last_delivery_attempt_at AS attemptedAt,provider_accepted_at AS acceptedAt,provider_request_id AS providerRequestId
    FROM auth_email_tokens WHERE id='legacy-token'`).get();
  expect(legacy).toEqual({ delivery: "delivered", attempts: 0, attemptedAt: null, acceptedAt: null, providerRequestId: null });
  expect(() => sqlite.prepare(`INSERT INTO auth_email_tokens
      (id,user_id,employee_record_id,purpose,token_hash,email_hash,user_revision,employee_revision,request_id,created_at,expires_at)
    VALUES('wrong-role','dev-owner','employee-manager','manager_email_verification',?,?,1,1,'scope-test',?,?)`)
    .run("c".repeat(64), "d".repeat(64), new Date().toISOString(), new Date(Date.now() + 60_000).toISOString()))
    .toThrow(/development_auth_email_token_scope/);
});

it("uses the fixed-sender Resend adapter only when explicitly enabled and keeps raw tokens out of D1", async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    requests.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify({ id: "resend-synthetic-request" }), { status: 200 });
  };
  const { sqlite, request } = setup({
    AUTH_EMAIL_SINK: undefined,
    AUTH_EMAIL_FETCHER: fetcher,
    AUTH_EMAIL_LIVE_ENABLED: "true", RESEND_DELIVERY_ENABLED: "true",
    RESEND_API_KEY: "synthetic-resend-key",
    RESEND_REPLY_TO: "support@nonna.test",
  });

  expect((await request("/dev/password/setup", {
    password: "synthetic-owner-password", passwordConfirmation: "synthetic-owner-password",
  }, "owner")).status).toBe(202);
  expect(requests).toHaveLength(1);
  expect(requests[0]?.url).toBe("https://api.resend.com/emails");
  const headers = new Headers(requests[0]?.init.headers);
  expect(headers.get("Authorization")).toBe("Bearer synthetic-resend-key");
  expect(headers.get("Idempotency-Key")).toMatch(/^auth-account_email_verification:/);
  const payload = JSON.parse(String(requests[0]?.init.body)) as {
    from: string; to: string[]; subject: string; text: string; reply_to: string;
  };
  expect(payload.from).toBe("NONNA Café <nonna@astarianhq.com>");
  expect(payload.to).toEqual(["owner@nonna.test"]);
  expect(payload.reply_to).toBe("support@nonna.test");
  const rawToken = payload.text.match(/[a-f0-9]{64}$/)?.[0];
  expect(Boolean(rawToken)).toBe(true);
  const stored = sqlite.prepare(`SELECT token_hash AS hash,delivery_status AS delivery,
    delivery_attempt_count AS attempts,last_delivery_attempt_at AS attemptedAt,
    provider_accepted_at AS acceptedAt,provider_request_id AS providerRequestId FROM auth_email_tokens`).get() as {
    hash: string; delivery: string; attempts: number; attemptedAt: string | null;
    acceptedAt: string | null; providerRequestId: string | null;
  };
  expect(stored.hash === rawToken).toBe(false);
  expect(stored).toMatchObject({ delivery: "provider_accepted", attempts: 1, providerRequestId: "resend-synthetic-request" });
  expect(Boolean(stored.attemptedAt)).toBe(true);
  expect(Boolean(stored.acceptedAt)).toBe(true);
  expect((await request("/dev/email/verification/complete", { token: rawToken })).status).toBe(200);
});

it("retries one transient provider failure with the same key and persists the bounded attempt count", async () => {
  const idempotencyKeys: Array<string | null> = [];
  let fetchCount = 0;
  const fetcher: typeof fetch = async (_input, init) => {
    fetchCount += 1;
    idempotencyKeys.push(new Headers(init?.headers).get("Idempotency-Key"));
    if (fetchCount === 1) throw new Error("synthetic transport failure");
    return new Response(JSON.stringify({ id: "resend-after-retry" }), { status: 201 });
  };
  const { sqlite, request } = setup({
    AUTH_EMAIL_SINK: undefined, AUTH_EMAIL_FETCHER: fetcher,
    AUTH_EMAIL_LIVE_ENABLED: "true", RESEND_DELIVERY_ENABLED: "true",
    RESEND_API_KEY: "synthetic-resend-key", RESEND_REPLY_TO: "support@nonna.test",
  });

  expect((await request("/dev/password/setup", {
    password: "synthetic-owner-password", passwordConfirmation: "synthetic-owner-password",
  }, "owner")).status).toBe(202);
  expect(fetchCount).toBe(2);
  expect(idempotencyKeys[0]).toBe(idempotencyKeys[1]);
  const token = sqlite.prepare(`SELECT delivery_status AS delivery, delivery_attempt_count AS attempts,
    provider_request_id AS providerRequestId FROM auth_email_tokens`).get();
  expect(token).toMatchObject({ delivery: "provider_accepted", attempts: 2, providerRequestId: "resend-after-retry" });
});

it("stops after two transient provider attempts and revokes the undelivered token", async () => {
  const idempotencyKeys: Array<string | null> = [];
  let fetchCount = 0;
  const fetcher: typeof fetch = async (_input, init) => {
    fetchCount += 1;
    idempotencyKeys.push(new Headers(init?.headers).get("Idempotency-Key"));
    throw new Error("synthetic transport failure");
  };
  const { sqlite, request } = setup({
    AUTH_EMAIL_SINK: undefined, AUTH_EMAIL_FETCHER: fetcher,
    AUTH_EMAIL_LIVE_ENABLED: "true", RESEND_DELIVERY_ENABLED: "true",
    RESEND_API_KEY: "synthetic-resend-key", RESEND_REPLY_TO: "support@nonna.test",
  });

  expect((await request("/dev/password/setup", {
    password: "synthetic-owner-password", passwordConfirmation: "synthetic-owner-password",
  }, "owner")).status).toBe(202);
  expect(fetchCount).toBe(2);
  expect(idempotencyKeys[0]).toBe(idempotencyKeys[1]);
  const token = sqlite.prepare(`SELECT delivery_status AS delivery,delivery_attempt_count AS attempts,
    revoked_at AS revokedAt,provider_accepted_at AS acceptedAt FROM auth_email_tokens`).get();
  expect(token).toMatchObject({ delivery: "failed", attempts: 2 });
  expect(Boolean((token as { revokedAt: string | null }).revokedAt)).toBe(true);
  expect((token as { acceptedAt: string | null }).acceptedAt).toBeNull();
});

it("keeps Resend disabled without separate live-send authorization", async () => {
  let fetchCount = 0;
  const fetcher: typeof fetch = async () => {
    fetchCount += 1;
    return new Response(JSON.stringify({ id: "unexpected" }), { status: 200 });
  };
  const { sqlite, request, mailbox } = setup({
    AUTH_EMAIL_SINK: undefined,
    AUTH_EMAIL_FETCHER: fetcher,
    RESEND_DELIVERY_ENABLED: "true",
    RESEND_API_KEY: "synthetic-resend-key",
  });

  expect((await request("/dev/email/verification/request", {}, "owner")).status).toBe(202);
  expect(fetchCount).toBe(0);
  expect(sqlite.prepare("SELECT delivery_status AS delivery FROM auth_email_tokens").get()).toMatchObject({ delivery: "delivered" });
  expect((await mailbox("owner@nonna.test", "owner")).status).toBe(200);
  expect((await mailbox("manager@nonna.test", "owner")).status).toBe(404);
});
