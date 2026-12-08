import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import { digest } from "../../src/modules/auth";
import { deriveSecretHash, toHex } from "../../src/modules/employee-auth";
import worker from "../../src/worker";

const databases: DatabaseSync[] = [];
afterEach(() => { for (const database of databases.splice(0)) database.close(); });

class SqliteStatement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SqliteStatement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[] }; }
  async runSync() {
    const result = this.db.prepare(this.sql).run(...this.values);
    return { meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
  async run() { return this.runSync(); }
}

it("keeps employee PIN setup unavailable outside local synthetic development", async () => {
  const environment = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
    DEV_AUTH_ENABLED: "false",
    PUBLIC_ORIGIN: "",
    MEDIA_PUBLISHING_ENABLED: "false",
    ASSETS: { fetch: () => new Response() },
  };
  const response = await worker.request("https://staging.nonna.example/api/v1/auth/employee/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://staging.nonna.example" },
    body: JSON.stringify({ employeeId: "R001", initialPin: "000000", pin: "123456", pinConfirmation: "123456" }),
  }, environment);

  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ code: "NOT_FOUND" });
});

async function protectedEmployeeFixture(options: { classification?: "R" | "M"; verifiedEmailHash?: string | null } = {}) {
  const classification = options.classification ?? "R";
  const email = classification === "M" ? "manager@example.invalid" : "staff@example.invalid";
  const salt = new Uint8Array(new ArrayBuffer(16));
  const pinSalt = toHex(salt);
  const pinHash = await deriveSecretHash("246810", salt, 200_000);
  const queries: string[] = [];
  let batchCalls = 0;
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys=ON");
  sqlite.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL,
      status TEXT NOT NULL,auth_provider TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,is_synthetic INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE protected_auth_identities(user_id TEXT PRIMARY KEY REFERENCES users(id),auth_method TEXT NOT NULL,
      is_synthetic INTEGER NOT NULL,created_at TEXT NOT NULL,activated_at TEXT NOT NULL);
    CREATE TABLE employee_records(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),employee_id TEXT NOT NULL,
      classification TEXT NOT NULL,employment_status TEXT NOT NULL,email TEXT NOT NULL,full_name TEXT NOT NULL,
      revision INTEGER NOT NULL,updated_at TEXT NOT NULL,is_synthetic INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE employee_auth_credentials(employee_record_id TEXT PRIMARY KEY REFERENCES employee_records(id),
      setup_expires_at TEXT NOT NULL,activated_at TEXT,pin_salt TEXT,pin_hash TEXT,pin_iterations INTEGER,
      failed_attempts INTEGER NOT NULL,locked_until TEXT,updated_at TEXT NOT NULL);
    CREATE TABLE account_auth_credentials(user_id TEXT PRIMARY KEY REFERENCES users(id),verified_email_hash TEXT,
      email_verified_at TEXT);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),token_hash TEXT NOT NULL UNIQUE,
      csrf_token TEXT NOT NULL,issued_at TEXT NOT NULL,expires_at TEXT NOT NULL,revoked_at TEXT,last_seen_at TEXT,
      auth_method TEXT NOT NULL);
    CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT NOT NULL,entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,request_id TEXT NOT NULL,occurred_at TEXT NOT NULL,details_json TEXT NOT NULL);
    CREATE TABLE role_permissions(role TEXT NOT NULL,capability TEXT NOT NULL,PRIMARY KEY(role,capability));
  `);
  const now = new Date().toISOString();
  sqlite.prepare(`INSERT INTO users(id,email,display_name,role,status,auth_provider,revision,is_synthetic)
    VALUES('protected-user',?,'Synthetic protected employee',?,'active','development',8,0)`)
    .run(email, classification === "M" ? "manager" : "staff");
  sqlite.prepare(`INSERT INTO protected_auth_identities(user_id,auth_method,is_synthetic,created_at,activated_at)
    VALUES('protected-user','employee_pin',0,?,?)`).run(now, now);
  sqlite.prepare(`INSERT INTO employee_records(id,user_id,employee_id,classification,employment_status,email,full_name,revision,updated_at)
    VALUES('protected-employee-record','protected-user',?,?, 'active',?,'Synthetic protected employee',4,?)`)
    .run(classification === "M" ? "M001" : "R001", classification, email, now);
  sqlite.prepare(`INSERT INTO employee_auth_credentials(employee_record_id,setup_expires_at,activated_at,pin_salt,pin_hash,
    pin_iterations,failed_attempts,updated_at) VALUES('protected-employee-record',?,?, ?,?,200000,0,?)`)
    .run("2030-01-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z", pinSalt, pinHash, now);
  if (classification === "M") {
    sqlite.prepare(`INSERT INTO account_auth_credentials(user_id,verified_email_hash,email_verified_at) VALUES('protected-user',?,?)`)
      .run(options.verifiedEmailHash === undefined ? await digest(email) : options.verifiedEmailHash, now);
  }
  const db = {
    prepare: (sql: string) => {
      queries.push(sql);
      return new SqliteStatement(sqlite, sql);
    },
    batch: async (statements: SqliteStatement[]) => {
      batchCalls += 1;
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.runSync());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", ASSETS: { fetch: () => new Response() }, DB: db,
  };
  return { env, sqlite, queries, get batchCalls() { return batchCalls; } };
}

it("allows a local synthetic employee setup to resume after its expired five-attempt cooldown", async () => {
  const fixture = await protectedEmployeeFixture();
  const now = new Date().toISOString();
  fixture.sqlite.prepare(`INSERT INTO employee_records(id,user_id,employee_id,classification,employment_status,email,full_name,revision,updated_at,is_synthetic)
    VALUES('synthetic-setup-record',NULL,'R900','R','active','r900@example.invalid','Synthetic setup',1,?,1)`).run(now);
  fixture.sqlite.prepare(`INSERT INTO employee_auth_credentials(employee_record_id,setup_expires_at,activated_at,pin_salt,pin_hash,
    pin_iterations,failed_attempts,locked_until,updated_at) VALUES('synthetic-setup-record','2030-01-01T00:00:00.000Z',NULL,NULL,NULL,NULL,5,?,?)`)
    .run(new Date(Date.now() - 1_000).toISOString(), now);
  const response = await worker.request("http://localhost/api/v1/auth/employee/setup", {
    method: "POST", headers: { Origin: "http://localhost", "Content-Type": "application/json" },
    body: JSON.stringify({ employeeId: "R900", initialPin: "000000", pin: "135790", pinConfirmation: "135790" }),
  }, { ...fixture.env, APP_ENV: "development", DEV_AUTH_ENABLED: "true" } as never);

  expect(response.status).toBe(201);
  expect(fixture.sqlite.prepare(`SELECT failed_attempts AS attempts,locked_until AS locked,activated_at AS activated
    FROM employee_auth_credentials WHERE employee_record_id='synthetic-setup-record'`).get())
    .toMatchObject({ attempts: 0, locked: null, activated: expect.any(String) });
  expect(fixture.sqlite.prepare("SELECT is_synthetic AS isSynthetic,role FROM users WHERE email='r900@example.invalid'").get())
    .toMatchObject({ isSynthetic: 1, role: "staff" });
});

it("issues a staging employee PIN session only through an active non-synthetic protected identity", async () => {
  const fixture = await protectedEmployeeFixture();
  const response = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/protected/employee/session", {
    method: "POST",
    headers: {
      Origin: "https://staging-nonna.admin-developer4562.workers.dev",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ employeeId: "R001", pin: "246810" }),
  }, fixture.env as never);

  expect(response.status).toBe(201);
  expect(response.headers.get("set-cookie")).toContain("HttpOnly; SameSite=Strict");
  expect(response.headers.get("set-cookie")).toContain("Secure");
  expect(await response.json()).toMatchObject({ user: { id: "protected-user", role: "staff" } });
  expect(fixture.batchCalls).toBe(1);
  expect(fixture.queries.some((sql) => sql.includes("protected_auth_identities")
    && sql.includes("identity.auth_method = 'employee_pin'")
    && sql.includes("identity.is_synthetic = 0")
    && sql.includes("identity.activated_at IS NOT NULL"))).toBe(true);
  expect(fixture.queries.some((sql) => sql.includes("user.is_synthetic = 0"))).toBe(true);
});

it("requires a manager's current email to match its verified recovery address before issuing a protected PIN session", async () => {
  const fixture = await protectedEmployeeFixture({ classification: "M", verifiedEmailHash: "0".repeat(64) });
  const response = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/protected/employee/session", {
    method: "POST",
    headers: {
      Origin: "https://staging-nonna.admin-developer4562.workers.dev",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ employeeId: "M001", pin: "246810" }),
  }, fixture.env as never);

  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ code: "UNAUTHORIZED" });
  expect(fixture.batchCalls).toBe(0);
});

it("issues a protected manager PIN session only with a verified current recovery email", async () => {
  const fixture = await protectedEmployeeFixture({ classification: "M" });
  const response = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/protected/employee/session", {
    method: "POST",
    headers: {
      Origin: "https://staging-nonna.admin-developer4562.workers.dev",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ employeeId: "M001", pin: "246810" }),
  }, fixture.env as never);

  expect(response.status).toBe(201);
  expect(await response.json()).toMatchObject({ user: { id: "protected-user", role: "manager" } });
  expect(fixture.queries.some((sql) => sql.includes("recovery.email_verified_at IS NOT NULL")
    && sql.includes("recovery.verified_email_hash = ?"))).toBe(true);
});

it("records protected employee PIN failures only against the activated protected account", async () => {
  const fixture = await protectedEmployeeFixture();
  const response = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/protected/employee/session", {
    method: "POST",
    headers: {
      Origin: "https://staging-nonna.admin-developer4562.workers.dev",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ employeeId: "R001", pin: "000000" }),
  }, fixture.env as never);

  expect(response.status).toBe(401);
  expect(fixture.sqlite.prepare(`SELECT failed_attempts AS count FROM employee_auth_credentials
    WHERE employee_record_id='protected-employee-record'`).get()).toMatchObject({ count: 1 });
  expect(fixture.queries.some((sql) => sql.includes("protected_auth_identities")
    && sql.includes("identity.auth_method = 'employee_pin'"))).toBe(true);
});

it("keeps employee PIN sign-in local-only unless the explicit protected staging route is enabled", async () => {
  let queries = 0;
  const database = { prepare: () => { queries += 1; throw new Error("unexpected query"); } } as unknown as D1Database;
  const body = JSON.stringify({ employeeId: "R001", pin: "246810" });
  const base = { DEV_AUTH_ENABLED: "false", DB: database, ASSETS: { fetch: () => new Response() } };
  for (const env of [
    { ...base, APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", PROTECTED_AUTH_ENABLED: "false" },
    { ...base, APP_ENV: "production", PROTECTED_AUTH_ENABLED: "true" },
  ]) {
    const response = await worker.request("https://nonna.example/api/v1/auth/protected/employee/session", {
      method: "POST", headers: { Origin: "https://nonna.example", "Content-Type": "application/json" }, body,
    }, env as never);
    expect(response.status).toBe(404);
  }
  const localRoute = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/employee/session", {
    method: "POST",
    headers: { Origin: "https://staging-nonna.admin-developer4562.workers.dev", "Content-Type": "application/json" },
    body,
  }, { ...base, APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", PROTECTED_AUTH_ENABLED: "true" } as never);
  expect(localRoute.status).toBe(404);
  const crossOrigin = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/protected/employee/session", {
    method: "POST",
    headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
    body,
  }, { ...base, APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", PROTECTED_AUTH_ENABLED: "true" } as never);
  expect(crossOrigin.status).toBe(403);
  expect(queries).toBe(0);
});
