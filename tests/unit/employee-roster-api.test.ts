import { describe, expect, it } from "vitest";
import { digest } from "../../src/modules/auth";
import worker from "../../src/worker";

type FixtureOptions = {
  appEnv?: "development" | "staging" | "production";
  protectedAuth?: string;
  protectedRoster?: string;
  role?: "owner" | "manager";
  employee?: Record<string, unknown> | null;
};

function employee(synthetic: boolean) {
  return {
    id: synthetic ? "synthetic-record" : "actual-record", employeeId: "R001", classification: "R",
    fullName: synthetic ? "Synthetic receptionist" : "Configured receptionist", nickname: null,
    email: synthetic ? "synthetic@example.test" : "owner-entered@example.test", phone: null, position: "Reception",
    employmentStartedOn: null, internalNotes: null, employmentStatus: "active", userId: null,
    supervisorUserId: null, accessStatus: "not_provisioned", pinSetupStatus: "not_started",
    pinSetupExpiresAt: null, profilePhotoUploadedAt: null, revision: 1,
  };
}

async function setup(options: FixtureOptions = {}) {
  const appEnv = options.appEnv ?? "staging";
  const role = options.role ?? "owner";
  const email = "owner@example.test";
  const queries: Array<{ sql: string; values: unknown[] }> = [];
  const batches: Array<Array<{ sql: string; values: unknown[] }>> = [];
  const session = {
    sessionId: "session-1", csrfToken: "csrf-token-123456789012345678901234", authMethod: "email_password",
    verifiedEmailHash: await digest(email), id: "owner-1", email, displayName: "Owner", role,
  };
  const DB = {
    prepare(sql: string) {
      const query = {
        sql, values: [] as unknown[],
        bind(...values: unknown[]) { this.values = values; return this; },
        first: async () => {
          if (sql.includes("SELECT s.id AS sessionId")) return session;
          if (sql.includes("FROM employee_id_sequences")) return { nextNumber: 1 };
          if (sql.includes("SELECT employee_id AS employeeId, released_at")) return null;
          if (sql.includes("FROM employee_records WHERE id = ?")) {
            const source = query.values.at(-1);
            return source === Number(appEnv === "development") && query.values[0] === options.employee?.id ? {
              employeeId: "R001", classification: "R", revision: 1, userId: null, email: "owner-entered@example.test", employmentStatus: "active",
            } : null;
          }
          return null;
        },
        all: async () => {
          if (sql.includes("FROM role_permissions")) return { results: [{ capability: "*" }] };
          if (sql.includes("FROM employee_records e\n")) {
            return { results: options.employee ? [options.employee] : [] };
          }
          return { results: [] };
        },
        run: async () => ({ meta: { changes: 1 } }),
      };
      queries.push(query);
      return query;
    },
    async batch(statements: Array<{ sql: string; values: unknown[] }>) {
      batches.push(statements);
      return statements.map(() => ({ meta: { changes: 1 } }));
    },
  } as unknown as D1Database;
  const env = {
    APP_ENV: appEnv,
    DEV_AUTH_ENABLED: appEnv === "development" ? "true" : "false",
    PROTECTED_AUTH_ENABLED: options.protectedAuth ?? (appEnv === "staging" ? "true" : "false"),
    PROTECTED_EMPLOYEE_ROSTER_ENABLED: options.protectedRoster ?? "false",
    PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", ASSETS: { fetch: () => new Response() }, DB,
  } as unknown as Env;
  const host = appEnv === "development" ? "http://localhost" : appEnv === "production" ? "https://nonna.example.test" : "https://staging-nonna.example.test";
  return { host, env, queries, batches };
}

const newEmployee = {
  classification: "R", fullName: "Configured receptionist", nickname: null, email: "employee@example.test",
  phone: null, position: "Reception", employmentStartedOn: null, internalNotes: null, employmentStatus: "active",
};

describe("employee roster environment boundary", () => {
  it("keeps staging and production closed unless both staging gates are enabled", async () => {
    for (const options of [
      { appEnv: "staging" as const, protectedAuth: "true", protectedRoster: "false" },
      { appEnv: "production" as const, protectedAuth: "true", protectedRoster: "true" },
    ]) {
      const fixture = await setup(options);
      const response = await worker.request(`${fixture.host}/api/v1/admin/employees`, {
        headers: { Cookie: "nonna_session=opaque-session" },
      }, fixture.env);
      expect(response.status).toBe(404);
      expect(fixture.queries).toHaveLength(0);
    }
  });

  it("reads only actual-provenance employees through the separately gated staging roster", async () => {
    const fixture = await setup({ protectedRoster: "true", employee: employee(false) });
    const response = await worker.request(`${fixture.host}/api/v1/admin/employees`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, fixture.env);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ synthetic: false, employees: [{ id: "actual-record" }] });
    const list = fixture.queries.find(({ sql }) => sql.includes("FROM employee_records e\n"));
    expect(list?.sql).toContain("e.is_synthetic = ?");
    expect(list?.sql).not.toContain("employee_auth_credentials");
    expect(list?.sql).not.toContain("employee_profile_photos");
    expect(list?.values[0]).toBe(0);
  });

  it("creates actual roster rows without synthetic PIN setup or recycled IDs", async () => {
    const fixture = await setup({ protectedRoster: "true" });
    const response = await worker.request(`${fixture.host}/api/v1/admin/employees`, {
      method: "POST",
      headers: { Cookie: "nonna_session=opaque-session", Origin: fixture.host, "X-CSRF-Token": "csrf-token-123456789012345678901234", "Content-Type": "application/json" },
      body: JSON.stringify(newEmployee),
    }, fixture.env);

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ employeeId: "R001", setupExpiresAt: null });
    const statements = fixture.batches[0];
    expect(statements.some(({ sql }) => sql.includes("INSERT INTO employee_auth_credentials"))).toBe(false);
    const insert = statements.find(({ sql }) => sql.includes("INSERT INTO employee_records"));
    expect(insert?.sql).toContain("is_synthetic");
    expect(insert?.values[14]).toBe(0);
    expect(fixture.queries.some(({ sql }) => sql.includes("employee_id_reuse_pool"))).toBe(false);
  });

  it("updates only the actual-provenance row with a revision guard", async () => {
    const fixture = await setup({ protectedRoster: "true", employee: employee(false) });
    const response = await worker.request(`${fixture.host}/api/v1/admin/employees/actual-record`, {
      method: "PATCH",
      headers: { Cookie: "nonna_session=opaque-session", Origin: fixture.host, "X-CSRF-Token": "csrf-token-123456789012345678901234", "Content-Type": "application/json" },
      body: JSON.stringify({ ...newEmployee, expectedRevision: 1 }),
    }, fixture.env);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: "actual-record", revision: 2 });
    const lookup = fixture.queries.find(({ sql }) => sql.includes("FROM employee_records WHERE id = ?"));
    expect(lookup?.sql).toContain("is_synthetic = ?");
    expect(lookup?.values.at(-1)).toBe(0);
    const update = fixture.batches[0].find(({ sql }) => sql.startsWith("UPDATE employee_records SET"));
    expect(update?.sql).toContain("existing_user.is_synthetic = ?");
    expect(update?.sql).toContain("AND is_synthetic = ?");
    expect(update?.values.at(-1)).toBe(0);
  });

  it("rejects mutations without same-origin CSRF proof and keeps synthetic PIN tooling local-only", async () => {
    const fixture = await setup({ protectedRoster: "true" });
    const mutation = await worker.request(`${fixture.host}/api/v1/admin/employees`, {
      method: "POST", headers: { Cookie: "nonna_session=opaque-session", Origin: "https://attacker.example.test", "Content-Type": "application/json" },
      body: JSON.stringify(newEmployee),
    }, fixture.env);
    expect(mutation.status).toBe(403);
    expect(await mutation.json()).toMatchObject({ code: "CSRF_REJECTED" });
    expect(fixture.batches).toHaveLength(0);

    const history = await worker.request(`${fixture.host}/api/v1/admin/employees/actual-record/history`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, fixture.env);
    expect(history.status).toBe(404);
  });

  it("preserves local synthetic employee setup", async () => {
    const fixture = await setup({ appEnv: "development", employee: employee(true) });
    const response = await worker.request(`${fixture.host}/api/v1/admin/employees`, {
      method: "POST",
      headers: { Cookie: "nonna_session=opaque-session", Origin: fixture.host, "X-CSRF-Token": "csrf-token-123456789012345678901234", "Content-Type": "application/json" },
      body: JSON.stringify(newEmployee),
    }, fixture.env);

    expect(response.status).toBe(201);
    expect((await response.json() as { setupExpiresAt: string | null }).setupExpiresAt).toBeTruthy();
    expect(fixture.batches[0].some(({ sql, values }) => sql.includes("INSERT INTO employee_auth_credentials") && values[0] !== undefined)).toBe(true);
    const insert = fixture.batches[0].find(({ sql }) => sql.includes("INSERT INTO employee_records"));
    expect(insert?.values[14]).toBe(1);
  });
});
