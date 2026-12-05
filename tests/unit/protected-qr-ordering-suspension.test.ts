import { createHash } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import worker from "../../src/worker";
import { isolatedActualTestEnv } from "./helpers/isolated-actual-test-env";

const migrationPath = join(process.cwd(), "migrations");
const databases: DatabaseSync[] = [];
const origin = "https://staging-nonna.example.test";
const now = new Date().toISOString();
const owner = { id: "qr-owner", token: "qr-owner-session-token", csrf: "qr-owner-csrf-token-1234567890123456" };
const manager = { id: "qr-manager", token: "qr-manager-session-token", csrf: "qr-manager-csrf-token-1234567890123456" };
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

class SQLiteD1Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new SQLiteD1Statement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const statement = this.db.prepare(this.sql);
    if (/\bRETURNING\b/i.test(this.sql)) {
      const results = statement.all(...this.values) as Array<Record<string, unknown>>;
      return { success: true as const, results, meta: { changes: results.length, last_row_id: 0 } };
    }
    const result = statement.run(...this.values);
    return { success: true as const, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function database() {
  const db = new DatabaseSync(":memory:");
  databases.push(db);
  db.exec("PRAGMA foreign_keys = ON");
  const migrations = readdirSync(migrationPath).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort();
  for (const migration of migrations) db.exec(readFileSync(join(migrationPath, migration), "utf8"));
  return db;
}

function asD1(db: DatabaseSync): D1Database {
  return {
    prepare(sql: string) { return new SQLiteD1Statement(db, sql) as unknown as D1PreparedStatement; },
    async batch(statements: D1PreparedStatement[]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const statement of statements as unknown as SQLiteD1Statement[]) results.push(await statement.run());
        db.exec("COMMIT");
        return results;
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
  } as unknown as D1Database;
}

function seedIdentity(db: DatabaseSync, account: typeof owner, role: "owner" | "manager") {
  const email = `${account.id}@example.test`;
  db.prepare(`INSERT INTO users (id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
    VALUES (?,?,?,?,'active','development',?,?,0)`).run(account.id, email,
    role === "owner" ? "Protected owner" : "Protected manager", role, now, now);
  db.prepare(`INSERT INTO account_auth_credentials
    (user_id,password_salt,password_hash,password_iterations,verified_email_hash,email_verified_at,updated_at)
    VALUES (?,?,?,?,?,?,?)`).run(account.id, role === "owner" ? "a".repeat(32) : null,
    role === "owner" ? "b".repeat(64) : null, role === "owner" ? 100000 : null, hash(email), now, now);
  if (role === "owner") {
    db.prepare(`INSERT INTO protected_auth_identities (user_id,auth_method,is_synthetic,created_at,activated_at)
      VALUES (?,'email_password',0,?,?)`).run(account.id, now, now);
    db.prepare(`INSERT INTO sessions (id,user_id,token_hash,csrf_token,issued_at,expires_at,auth_method)
      VALUES (?,?,?,?,?,?,'email_password')`).run(`${account.id}-session`, account.id, hash(account.token), account.csrf, now,
      new Date(Date.now() + 60 * 60_000).toISOString());
    return;
  }

  const employeeId = `${account.id}-employee`;
  db.prepare(`INSERT INTO employee_records
    (id,user_id,employee_id,classification,full_name,email,position,employment_status,revision,created_at,updated_at,is_synthetic)
    VALUES (?,?, 'M001','M','Test manager',?,'Manager','active',1,?,?,0)`).run(employeeId, account.id, email, now, now);
  db.prepare(`INSERT INTO employee_id_history (id,employee_record_id,display_id,classification,assigned_at)
    VALUES (?,?, 'M001','M',?)`).run(`${employeeId}-history`, employeeId, now);
  db.prepare(`INSERT INTO employee_auth_credentials
    (employee_record_id,setup_expires_at,activated_at,pin_salt,pin_hash,pin_iterations,created_at,updated_at)
    VALUES (?,?,?,'${"a".repeat(32)}','${"b".repeat(64)}',100000,?,?)`)
    .run(employeeId, new Date(Date.now() + 60 * 60_000).toISOString(), now, now, now);
  db.prepare(`INSERT INTO protected_auth_identities (user_id,auth_method,is_synthetic,created_at,activated_at)
    VALUES (?,'employee_pin',0,?,?)`).run(account.id, now, now);
  db.prepare(`INSERT INTO sessions (id,user_id,token_hash,csrf_token,issued_at,expires_at,auth_method)
    VALUES (?,?,?,?,?,?,'employee_pin')`).run(`${account.id}-session`, account.id, hash(account.token), account.csrf, now,
    new Date(Date.now() + 60 * 60_000).toISOString());
}

function env(db: DatabaseSync, overrides: Record<string, unknown> = {}) {
  return isolatedActualTestEnv({ PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED: "false", DB: asD1(db), ...overrides });
}

async function request(db: DatabaseSync, account: typeof owner, path: string, method = "GET", body?: unknown) {
  return worker.request(`${origin}/api/v1/admin/protected/${path}`, {
    method,
    headers: { Origin: origin, Cookie: `nonna_session=${account.token}`,
      ...(method !== "GET" ? { "Content-Type": "application/json", "X-CSRF-Token": account.csrf } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, env(db));
}

afterEach(() => { for (const db of databases.splice(0)) db.close(); });

it("preserves legacy QR stops in the shared emergency control and enforces owner-only resume", async () => {
  const db = database();
  seedIdentity(db, owner, "owner");
  seedIdentity(db, manager, "manager");
  db.prepare(`INSERT INTO users (id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
    VALUES ('synthetic-owner','synthetic@example.test','Synthetic owner','owner','active','development',?,?,1)`).run(now, now);
  db.prepare(`INSERT INTO settings_revisions
    (id,setting_key,revision,value_json,state,author_id,created_at,published_at)
    VALUES ('synthetic-qr-state','qr_ordering_emergency',1,'{"suspended":false}','published','synthetic-owner',?,?)`).run(now, now);
  db.prepare(`INSERT INTO settings_revisions
    (id,setting_key,revision,value_json,state,author_id,created_at,published_at)
    VALUES ('actual-legacy-qr-state','qr_ordering_emergency',2,'{"suspended":true}','published',?,?,?)`).run(owner.id, now, now);

  const failedClosed = await worker.request(`${origin}/api/v1/public/tables/${"0".repeat(48)}/resolve`, {
    method: "POST", headers: { Origin: origin },
  }, env(db, { PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED: "true" }));
  expect(failedClosed.status).toBe(503);
  const missing = await request(db, owner, "operational-emergency");
  expect(missing.status).toBe(200);
  expect(await missing.json()).toMatchObject({
    configured: false, revision: 0, suspendedModules: ["guest_ordering"], reasonCode: "other", updatedAt: now,
  });

  const initialized = await request(db, owner, "operational-emergency", "PATCH", {
    suspendedModules: ["guest_ordering"], reasonCode: "other", expectedRevision: 0,
  });
  expect(initialized.status).toBe(200);
  const initialState = await initialized.json() as { configured: boolean; revision: number; suspendedModules: string[] };
  expect(initialState).toMatchObject({ configured: true, revision: 1, suspendedModules: ["guest_ordering"] });
  const revisionAuthor = db.prepare("SELECT author_id FROM settings_revisions WHERE setting_key='operational_emergency_suspension' AND revision=1").get();
  expect(revisionAuthor).toEqual({ author_id: owner.id });

  const managerSuspends = await request(db, manager, "operational-emergency", "PATCH", {
    suspendedModules: ["guest_ordering", "service_day"], reasonCode: "safety_incident", expectedRevision: 1,
  });
  expect(managerSuspends.status).toBe(200);
  expect(await managerSuspends.json()).toMatchObject({
    configured: true, suspendedModules: ["guest_ordering", "service_day"], revision: 2,
  });

  const intake = await worker.request(`${origin}/api/v1/public/tables/${"0".repeat(48)}/resolve`, {
    method: "POST", headers: { Origin: origin },
  }, env(db, { PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED: "true" }));
  expect(intake.status).toBe(503);

  const legacyControl = await request(db, owner, "qr-ordering-suspension", "PATCH", { suspended: false, expectedRevision: 0 });
  expect(legacyControl.status).toBe(409);

  const managerResume = await request(db, manager, "operational-emergency", "PATCH", {
    suspendedModules: ["service_day"], reasonCode: "operational_capacity", expectedRevision: 2,
  });
  expect(managerResume.status).toBe(403);
  const ownerResumes = await request(db, owner, "operational-emergency", "PATCH", {
    suspendedModules: [], reasonCode: null, expectedRevision: 2,
  });
  expect(ownerResumes.status).toBe(200);
  expect(await ownerResumes.json()).toMatchObject({ configured: true, suspendedModules: [], revision: 3 });
  expect(db.prepare(`SELECT action FROM audit_events WHERE entity_id='operational_emergency_suspension' ORDER BY occurred_at, id`)
    .all()).toEqual([
      { action: "operational.emergency.initialized" },
      { action: "operational.emergency.updated" },
      { action: "operational.emergency.resumed" },
    ]);

  const stale = await request(db, owner, "operational-emergency", "PATCH", {
    suspendedModules: ["guest_ordering"], reasonCode: "other", expectedRevision: 2,
  });
  expect(stale.status).toBe(409);
});
