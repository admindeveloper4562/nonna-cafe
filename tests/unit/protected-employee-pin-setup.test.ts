import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import { digest } from "../../src/modules/auth";
import { deriveSecretHash, fromHex } from "../../src/modules/employee-auth";
import { protectedEmployeePinSetupAuthorized } from "../../src/runtime/environment-policy";
import worker from "../../src/worker";

const databases: DatabaseSync[] = [];
afterEach(() => { for (const db of databases.splice(0)) db.close(); });

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[] }; }
  async run() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

async function makeFixture(classification: "R" | "M" = "R") {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,display_name TEXT NOT NULL,role TEXT NOT NULL,
      status TEXT NOT NULL,auth_provider TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1,is_synthetic INTEGER NOT NULL CHECK(is_synthetic IN (0,1)));
    CREATE TABLE employee_records(id TEXT PRIMARY KEY,user_id TEXT UNIQUE REFERENCES users(id),supervisor_user_id TEXT,
      employee_id TEXT NOT NULL,classification TEXT NOT NULL,full_name TEXT NOT NULL,email TEXT NOT NULL,
      employment_status TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL,
      is_synthetic INTEGER NOT NULL CHECK(is_synthetic IN (0,1)));
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT PRIMARY KEY REFERENCES employee_records(id),
      setup_expires_at TEXT NOT NULL,activated_at TEXT,pin_salt TEXT,pin_hash TEXT,pin_iterations INTEGER,
      failed_attempts INTEGER NOT NULL DEFAULT 0,locked_until TEXT,credential_revision INTEGER NOT NULL DEFAULT 1,
      last_operation_id TEXT NOT NULL DEFAULT 'initial',reset_by TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
      CHECK((activated_at IS NULL AND pin_salt IS NULL AND pin_hash IS NULL AND pin_iterations IS NULL)
        OR (activated_at IS NOT NULL AND pin_salt IS NOT NULL AND pin_hash IS NOT NULL AND pin_iterations IS NOT NULL)));
    CREATE TABLE account_auth_credentials(user_id TEXT PRIMARY KEY REFERENCES users(id),password_salt TEXT,password_hash TEXT,
      password_iterations INTEGER,verified_email_hash TEXT,email_verified_at TEXT,failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,revision INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL);
    CREATE TABLE protected_auth_identities(user_id TEXT PRIMARY KEY REFERENCES users(id),auth_method TEXT NOT NULL,
      is_synthetic INTEGER NOT NULL,created_at TEXT NOT NULL,activated_at TEXT NOT NULL);
    CREATE TRIGGER protected_identity_guard BEFORE INSERT ON protected_auth_identities
    WHEN NOT EXISTS (SELECT 1 FROM users user WHERE user.id=NEW.user_id AND user.status='active'
      AND user.auth_provider='development' AND user.is_synthetic=0 AND (
        (NEW.auth_method='email_password' AND user.role IN ('owner','marketing') AND EXISTS (
          SELECT 1 FROM account_auth_credentials auth WHERE auth.user_id=user.id AND auth.password_hash IS NOT NULL
            AND auth.email_verified_at IS NOT NULL AND auth.verified_email_hash IS NOT NULL)) OR
        (NEW.auth_method='employee_pin' AND user.role IN ('manager','staff') AND EXISTS (
          SELECT 1 FROM employee_records employee JOIN employee_auth_credentials pin ON pin.employee_record_id=employee.id
          WHERE employee.user_id=user.id AND employee.is_synthetic=0 AND employee.employment_status NOT IN ('resigned','suspended')
            AND pin.activated_at IS NOT NULL AND pin.pin_hash IS NOT NULL
            AND ((user.role='manager' AND employee.classification='M') OR (user.role='staff' AND employee.classification IN ('R','C','S')))))
        AND (user.role<>'manager' OR EXISTS (SELECT 1 FROM account_auth_credentials recovery WHERE recovery.user_id=user.id
          AND recovery.email_verified_at IS NOT NULL AND recovery.verified_email_hash IS NOT NULL))))
    BEGIN SELECT RAISE(ABORT,'protected_auth_identity_requires_verified_active_account'); END;
    CREATE TRIGGER protected_identity_immutable BEFORE UPDATE ON protected_auth_identities
    BEGIN SELECT RAISE(ABORT,'protected_auth_identity_immutable'); END;
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),token_hash TEXT NOT NULL UNIQUE,
      csrf_token TEXT NOT NULL,issued_at TEXT NOT NULL,expires_at TEXT NOT NULL,revoked_at TEXT,last_seen_at TEXT,
      auth_method TEXT NOT NULL DEFAULT 'development' CHECK(auth_method IN ('development','employee_pin','email_password')));
    CREATE TABLE role_permissions(role TEXT NOT NULL,capability TEXT NOT NULL,PRIMARY KEY(role,capability));
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT NOT NULL,entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,request_id TEXT NOT NULL,occurred_at TEXT NOT NULL,details_json TEXT NOT NULL);
    CREATE TABLE auth_email_rate_limits(user_id TEXT PRIMARY KEY,window_started_at TEXT NOT NULL,request_count INTEGER NOT NULL,
      last_requested_at TEXT NOT NULL,last_request_id TEXT NOT NULL);
    CREATE TABLE auth_email_tokens(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,employee_record_id TEXT,purpose TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,email_hash TEXT NOT NULL,user_revision INTEGER NOT NULL,employee_revision INTEGER,
      request_id TEXT NOT NULL,created_at TEXT NOT NULL,expires_at TEXT NOT NULL,consumed_at TEXT,revoked_at TEXT,
      delivery_status TEXT NOT NULL DEFAULT 'pending',is_synthetic INTEGER NOT NULL DEFAULT 1,
      delivery_attempt_count INTEGER NOT NULL DEFAULT 0,last_delivery_attempt_at TEXT,provider_accepted_at TEXT,
      provider_request_id TEXT);
  `);
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0093_protected_employee_pin_setup.sql"), "utf8"));
  sqlite.exec(readFileSync(resolve(process.cwd(), "migrations/0094_protected_manager_email_change.sql"), "utf8"));
  const now = new Date().toISOString();
  const ownerEmail = "owner@nonna.test";
  const tokenHash = (value: string) => createHash("sha256").update(value).digest("hex");
  sqlite.prepare(`INSERT INTO users(id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
    VALUES('owner','owner@nonna.test','Owner','owner','active','development',?,?,0)`).run(now, now);
  sqlite.prepare(`INSERT INTO account_auth_credentials(user_id,password_salt,password_hash,password_iterations,
    verified_email_hash,email_verified_at,updated_at) VALUES('owner',?,?,200000,?,?,?)`)
    .run("11".repeat(16), "22".repeat(32), await digest(ownerEmail), now, now);
  sqlite.prepare(`INSERT INTO protected_auth_identities(user_id,auth_method,is_synthetic,created_at,activated_at)
    VALUES('owner','email_password',0,?,?)`).run(now, now);
  sqlite.prepare("INSERT INTO role_permissions(role,capability) VALUES('owner','*')").run();
  sqlite.prepare(`INSERT INTO sessions(id,user_id,token_hash,csrf_token,issued_at,expires_at,auth_method)
    VALUES('owner-session','owner',?,'owner-csrf',?,?,'email_password')`)
    .run(tokenHash("owner-session-token"), now, new Date(Date.now() + 60 * 60_000).toISOString());
  sqlite.prepare(`INSERT INTO employee_records(id,employee_id,classification,full_name,email,employment_status,updated_at,is_synthetic)
    VALUES('staff-record',?,?,?,?,'active',?,0),('synthetic-record','R900','R','Synthetic','synthetic@nonna.test','active',?,1)`)
    .run(classification === "M" ? "M001" : "R001", classification,
      classification === "M" ? "Manager" : "Receptionist", classification === "M" ? "m001@nonna.test" : "r001@nonna.test", now, now);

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
  const env = { APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED: "true",
    ASSETS: { fetch: () => new Response() }, DB: db,
    AUTH_EMAIL_SINK: { sendEmail: async (message: { idempotencyKey: string; to: string[]; subject: string; text: string }) => {
      sentEmails.push(message);
      return { accepted: true as const };
    } } };
  const sentEmails: Array<{ idempotencyKey: string; to: string[]; subject: string; text: string }> = [];
  const request = (path: string, body: unknown, protectedActor = false,
    origin = "https://staging-nonna.test", csrf = "owner-csrf") => worker.request(`https://staging-nonna.test/api/v1/${path}`, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json",
      ...(protectedActor ? { Cookie: "nonna_session=owner-session-token", "X-CSRF-Token": csrf } : {}) },
    body: JSON.stringify(body),
  }, env as never);
  return { sqlite, env, request, sentEmails };
}

it("opens actual employee PIN setup with a hash-only one-time code and enrolls without a default PIN", async () => {
  const { sqlite, request } = await makeFixture();
  const issued = await request("admin/employees/staff-record/protected-pin-setup", { expectedRevision: 1 }, true);
  expect(issued.status).toBe(200);
  expect(issued.headers.get("cache-control")).toBe("no-store");
  const { setupCode, setupExpiresAt } = await issued.json() as { setupCode: string; setupExpiresAt: string };
  expect(setupCode).toMatch(/^[a-f0-9]{64}$/);
  expect(Date.parse(setupExpiresAt)).toBeGreaterThan(Date.now());
  const stored = sqlite.prepare(`SELECT setup_token_hash AS hash, setup_employee_revision AS revision,
    setup_expires_at AS expiresAt FROM employee_auth_credentials WHERE employee_record_id='staff-record'`).get() as {
      hash: string; revision: number; expiresAt: string;
    };
  expect(stored.hash).toBe(await digest(setupCode));
  expect(stored.hash).not.toBe(setupCode);
  expect(stored.revision).toBe(2);
  expect((await request("admin/employees/staff-record/protected-pin-setup", { expectedRevision: 2 }, true)).status).toBe(429);

  const enrolled = await request("auth/protected/employee/setup", {
    employeeId: "R001", setupCode, pin: "246810", pinConfirmation: "246810",
  });
  expect(enrolled.status).toBe(200);
  expect(await enrolled.json()).toEqual({ enrolled: true, employeeId: "R001", emailVerificationRequired: false });
  const employee = sqlite.prepare(`SELECT employee.user_id AS userId, employee.revision,
      user.is_synthetic AS isSynthetic, user.role, credential.activated_at AS activatedAt,
      credential.setup_token_hash AS tokenHash, credential.pin_salt AS salt,
      credential.pin_hash AS hash, credential.pin_iterations AS iterations
    FROM employee_records employee JOIN users user ON user.id=employee.user_id
    JOIN employee_auth_credentials credential ON credential.employee_record_id=employee.id
    WHERE employee.id='staff-record'`).get() as {
      userId: string; revision: number; isSynthetic: number; role: string; activatedAt: string;
      tokenHash: string | null; salt: string; hash: string; iterations: number;
    };
  expect(employee).toMatchObject({ revision: 3, isSynthetic: 0, role: "staff", tokenHash: null });
  expect(employee.activatedAt).toBeTruthy();
  expect(employee.hash).toBe(await deriveSecretHash("246810", fromHex(employee.salt), employee.iterations));
  expect(sqlite.prepare("SELECT 1 FROM protected_auth_identities WHERE user_id=? AND auth_method='employee_pin' AND is_synthetic=0")
    .get(employee.userId)).toBeTruthy();
  expect(sqlite.prepare("SELECT action FROM audit_events WHERE action='employee.auth.pin.enrolled'").get()).toBeTruthy();

  const replay = await request("auth/protected/employee/setup", {
    employeeId: "R001", setupCode, pin: "135790", pinConfirmation: "135790",
  });
  expect(replay.status).toBe(410);
  const login = await request("auth/protected/employee/session", { employeeId: "R001", pin: "246810" });
  expect(login.status).toBe(201);
  expect(login.headers.get("set-cookie")).toContain("HttpOnly; SameSite=Strict");
});

it("keeps protected PIN enrollment disabled without its explicit flag", async () => {
  const testEnv = await makeFixture();
  delete (testEnv.env as { PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED?: string }).PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED;
  const response = await testEnv.request("auth/protected/employee/setup", {
    employeeId: "R001", setupCode: "a".repeat(64), pin: "246810", pinConfirmation: "246810",
  });
  expect(response.status).toBe(404);
  expect(testEnv.sqlite.prepare("SELECT count(*) AS total FROM employee_auth_credentials").get()).toMatchObject({ total: 0 });
});

it("rejects synthetic roster records on the protected PIN setup path", async () => {
  const { sqlite, request } = await makeFixture();
  const response = await request("admin/employees/synthetic-record/protected-pin-setup", { expectedRevision: 1 }, true);
  expect(response.status).toBe(404);
  expect(sqlite.prepare("SELECT count(*) AS total FROM employee_auth_credentials").get()).toMatchObject({ total: 0 });
});

it("rejects invalid origin and CSRF before issuing or consuming a setup credential", async () => {
  const { sqlite, request } = await makeFixture();
  const csrf = await request("admin/employees/staff-record/protected-pin-setup", { expectedRevision: 1 }, true,
    "https://staging-nonna.test", "wrong-csrf");
  expect(csrf.status).toBe(403);
  const origin = await request("auth/protected/employee/setup", {
    employeeId: "R001", setupCode: "a".repeat(64), pin: "246810", pinConfirmation: "246810",
  }, false, "https://untrusted.test");
  expect(origin.status).toBe(403);
  expect(sqlite.prepare("SELECT count(*) AS total FROM employee_auth_credentials").get()).toMatchObject({ total: 0 });
});

it("does not activate a manager PIN identity until recovery email verification", async () => {
  const { sqlite, request, sentEmails } = await makeFixture("M");
  const issued = await request("admin/employees/staff-record/protected-pin-setup", { expectedRevision: 1 }, true);
  expect(issued.status).toBe(200);
  const { setupCode } = await issued.json() as { setupCode: string };
  const enrolled = await request("auth/protected/employee/setup", {
    employeeId: "M001", setupCode, pin: "135790", pinConfirmation: "135790",
  });
  expect(enrolled.status).toBe(200);
  expect(await enrolled.json()).toEqual({ enrolled: true, employeeId: "M001", emailVerificationRequired: true });
  const employee = sqlite.prepare(`SELECT employee.user_id AS userId, credential.activated_at AS activatedAt
    FROM employee_records employee JOIN employee_auth_credentials credential ON credential.employee_record_id=employee.id
    WHERE employee.id='staff-record'`).get() as { userId: string; activatedAt: string };
  expect(employee.activatedAt).toBeTruthy();
  expect(sqlite.prepare("SELECT 1 FROM account_auth_credentials WHERE user_id=?").get(employee.userId)).toBeTruthy();
  expect(sqlite.prepare("SELECT 1 FROM protected_auth_identities WHERE user_id=? AND auth_method='employee_pin'").get(employee.userId)).toBeUndefined();
  const login = await request("auth/protected/employee/session", { employeeId: "M001", pin: "135790" });
  expect(login.status).toBe(401);

  const verificationRequest = await request("auth/protected/manager/email-verification/request", { employeeId: "M001" });
  expect(verificationRequest.status).toBe(202);
  expect(sentEmails).toHaveLength(1);
  expect(sentEmails[0]?.to).toEqual(["m001@nonna.test"]);
  const emailToken = sentEmails[0]?.text.match(/: ([a-f0-9]{64})$/)?.[1];
  expect(emailToken).toMatch(/^[a-f0-9]{64}$/);
  const verified = await request("auth/protected/email/verification/complete", { token: emailToken });
  expect(verified.status).toBe(200);
  expect(await verified.json()).toEqual({ verified: true });
  expect(sqlite.prepare("SELECT 1 FROM protected_auth_identities WHERE user_id=? AND auth_method='employee_pin' AND is_synthetic=0")
    .get(employee.userId)).toBeTruthy();
  const signedIn = await request("auth/protected/employee/session", { employeeId: "M001", pin: "135790" });
  expect(signedIn.status).toBe(201);
  sqlite.prepare("UPDATE auth_email_rate_limits SET last_requested_at=? WHERE user_id=?")
    .run(new Date(Date.now() - 61_000).toISOString(), employee.userId);
  const recoveryRequest = await request("auth/protected/manager/pin-recovery/request", { employeeId: "M001" });
  expect(recoveryRequest.status).toBe(202);
  expect(sentEmails).toHaveLength(2);
  const recoveryToken = sentEmails[1]?.text.match(/: ([a-f0-9]{64})$/)?.[1];
  expect(recoveryToken).toMatch(/^[a-f0-9]{64}$/);
  const recovered = await request("auth/protected/manager/pin-recovery/complete", {
    token: recoveryToken, pin: "864209", pinConfirmation: "864209",
  });
  expect(recovered.status).toBe(200);
  expect(await recovered.json()).toEqual({ recovered: true, employeeId: "M001" });
  expect((await request("auth/protected/manager/pin-recovery/complete", {
    token: recoveryToken, pin: "975310", pinConfirmation: "975310",
  })).status).toBe(410);
  expect((await request("auth/protected/employee/session", { employeeId: "M001", pin: "135790" })).status).toBe(401);
  expect((await request("auth/protected/employee/session", { employeeId: "M001", pin: "864209" })).status).toBe(201);
});

it("changes an actual manager email only after a one-use verification code to the replacement address", async () => {
  const { sqlite, request, sentEmails } = await makeFixture("M");
  const issued = await request("admin/employees/staff-record/protected-pin-setup", { expectedRevision: 1 }, true);
  const { setupCode } = await issued.json() as { setupCode: string };
  await request("auth/protected/employee/setup", {
    employeeId: "M001", setupCode, pin: "135790", pinConfirmation: "135790",
  });
  await request("auth/protected/manager/email-verification/request", { employeeId: "M001" });
  const initialEmailToken = sentEmails[0]?.text.match(/: ([a-f0-9]{64})$/)?.[1];
  expect((await request("auth/protected/email/verification/complete", { token: initialEmailToken })).status).toBe(200);
  const manager = sqlite.prepare("SELECT user_id AS userId FROM employee_records WHERE id='staff-record'").get() as { userId: string };
  sqlite.prepare("UPDATE auth_email_rate_limits SET last_requested_at=? WHERE user_id=?")
    .run(new Date(Date.now() - 61_000).toISOString(), manager.userId);

  expect((await request("auth/protected/employees/staff-record/email-change/request", {
    email: "new-manager@nonna.test",
  })).status).toBe(401);
  const requested = await request("auth/protected/employees/staff-record/email-change/request", {
    email: "new-manager@nonna.test",
  }, true);
  expect(requested.status).toBe(202);
  expect(sentEmails[1]?.to).toEqual(["new-manager@nonna.test"]);
  expect(sqlite.prepare("SELECT email FROM users WHERE id=?").get(manager.userId)).toMatchObject({ email: "m001@nonna.test" });
  const changeToken = sentEmails[1]?.text.match(/: ([a-f0-9]{64})$/)?.[1];
  expect(changeToken).toMatch(/^[a-f0-9]{64}$/);

  const completed = await request("auth/protected/email/verification/complete", { token: changeToken });
  expect(completed.status).toBe(200);
  expect((await request("auth/protected/email/verification/complete", { token: changeToken })).status).toBe(410);
  expect(sqlite.prepare("SELECT email FROM users WHERE id=?").get(manager.userId)).toMatchObject({ email: "new-manager@nonna.test" });
  expect(sqlite.prepare("SELECT email FROM employee_records WHERE id='staff-record'").get())
    .toMatchObject({ email: "new-manager@nonna.test" });
  expect(sqlite.prepare(`SELECT id FROM sessions WHERE user_id=? AND revoked_at IS NULL`).get(manager.userId)).toBeUndefined();
  expect(sqlite.prepare(`SELECT completed_at AS completedAt, pending_email AS pendingEmail
    FROM employee_email_change_requests WHERE user_id=?`).get(manager.userId))
    .toMatchObject({ completedAt: expect.any(String), pendingEmail: null });
  expect(sqlite.prepare("SELECT action FROM audit_events WHERE action='employee.email.changed'").get()).toBeTruthy();
});

it("throttles setup-code guesses and invalidates a code after employee revision changes", async () => {
  const { sqlite, request } = await makeFixture();
  const issued = await request("admin/employees/staff-record/protected-pin-setup", { expectedRevision: 1 }, true);
  const { setupCode } = await issued.json() as { setupCode: string };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await request("auth/protected/employee/setup", {
      employeeId: "R001", setupCode: "0".repeat(64), pin: "246810", pinConfirmation: "246810",
    });
    expect(response.status).toBe(attempt === 4 ? 429 : 401);
  }
  expect(sqlite.prepare("SELECT failed_attempts AS attempts,locked_until AS locked FROM employee_auth_credentials WHERE employee_record_id='staff-record'").get())
    .toMatchObject({ attempts: 5, locked: expect.any(String) });
  expect((await request("auth/protected/employee/setup", {
    employeeId: "R001", setupCode, pin: "246810", pinConfirmation: "246810",
  })).status).toBe(429);

  const next = await makeFixture();
  const fresh = await next.request("admin/employees/staff-record/protected-pin-setup", { expectedRevision: 1 }, true);
  const staleCode = (await fresh.json() as { setupCode: string }).setupCode;
  next.sqlite.prepare("UPDATE employee_records SET revision=revision+1 WHERE id='staff-record'").run();
  const stale = await next.request("auth/protected/employee/setup", {
    employeeId: "R001", setupCode: staleCode, pin: "246810", pinConfirmation: "246810",
  });
  expect(stale.status).toBe(410);
  expect(next.sqlite.prepare("SELECT activated_at AS active FROM employee_auth_credentials WHERE employee_record_id='staff-record'").get())
    .toMatchObject({ active: null });
});

it("requires explicit production owner and security authorization while keeping operation authorization separate", () => {
  const base = {
    APP_ENV: "production", APP_LIFECYCLE: "unconfigured", DATA_PROVENANCE: "actual", RESOURCE_SCOPE: "production",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PRODUCTION_AUTH_ENABLED: "true",
    PRODUCTION_OWNER_ACCESS_APPROVED: "false", PRODUCTION_SECURITY_REVIEW_APPROVED: "true",
    PRODUCTION_OPERATION_ENABLED: "false", PROTECTED_OWNER_EMAIL: "owner@nonna.test",
    PROTECTED_EMPLOYEE_ROSTER_ENABLED: "true", PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED: "true", DB: {},
  };
  expect(protectedEmployeePinSetupAuthorized(base)).toBe(false);
  expect(protectedEmployeePinSetupAuthorized({ ...base, PRODUCTION_OWNER_ACCESS_APPROVED: "true" })).toBe(true);
  expect(protectedEmployeePinSetupAuthorized({ ...base, PRODUCTION_OWNER_ACCESS_APPROVED: "true", DEV_AUTH_ENABLED: "true" })).toBe(false);
  expect(protectedEmployeePinSetupAuthorized({ ...base, PRODUCTION_OWNER_ACCESS_APPROVED: "true", PROTECTED_EMPLOYEE_ROSTER_ENABLED: "false" })).toBe(false);
});
