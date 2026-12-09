import { describe, expect, it } from "vitest";
import { assumeAttestedProductOwner } from "./helpers/assume-attested-product-owner";
import { digest } from "../../src/modules/auth";
import worker from "../../src/worker";

type FixtureOptions = {
  appEnv?: "development" | "staging" | "production";
  protectedAuth?: string;
  protectedRoster?: string;
  protectedPhotoWrite?: string;
  role?: "owner" | "manager" | "marketing";
  capabilities?: string[];
  employee?: Record<string, unknown> | null;
  photo?: { isSynthetic: number; objectKey: string; contentType: string; byteSize: number } | null;
  photoHistory?: Array<Record<string, unknown>>;
};

function employee(synthetic: boolean, supervisorUserId: string | null = null) {
  return {
    id: synthetic ? "synthetic-record" : "actual-record", employeeId: "R001", classification: "R",
    fullName: synthetic ? "Synthetic receptionist" : "Configured receptionist", nickname: null,
    email: synthetic ? "synthetic@example.test" : "owner-entered@example.test", phone: null, position: "Reception",
    employmentStartedOn: null, internalNotes: null, employmentStatus: "active", userId: null,
    supervisorUserId, isSynthetic: Number(synthetic), accessStatus: "not_provisioned", pinSetupStatus: "not_started",
    pinSetupExpiresAt: null, profilePhotoUploadedAt: null, revision: 1,
  };
}

async function setup(options: FixtureOptions = {}) {
  const appEnv = options.appEnv ?? "staging";
  const role = options.role ?? "owner";
  const actorId = role === "manager" ? "manager-1" : role === "marketing" ? "marketing-1" : "owner-1";
  const email = `${role}@example.test`;
  const queries: Array<{ sql: string; values: unknown[] }> = [];
  const batches: Array<Array<{ sql: string; values: unknown[] }>> = [];
  const photoReads: string[] = [];
  const photoPuts: string[] = [];
  const photoDeletes: string[] = [];
  const photo = options.photo === undefined ? {
    isSynthetic: Number(appEnv === "development"), objectKey: "private/employee-media/v1/photo-1/image.png", contentType: "image/png", byteSize: 1,
  } : options.photo;
  const session = {
    sessionId: "session-1", csrfToken: "csrf-token-123456789012345678901234", authMethod: "email_password",
    verifiedEmailHash: await digest(email), id: actorId, email, displayName: role === "owner" ? "Owner" : role === "manager" ? "Manager" : "Marketing", role,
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
          if (sql.includes("SELECT 1 AS allowed FROM employee_records employee")) {
            const candidate = options.employee;
            if (!candidate) return null;
            const [id, scopeRole, supervisorId, classificationRole, source] = query.values;
            const inRoleScope = scopeRole === "owner" || (candidate.supervisorUserId === supervisorId
              && classificationRole !== "owner" && ["S", "R", "C"].includes(String(candidate.classification)));
            return candidate.id === id && inRoleScope
              && !["resigned", "suspended"].includes(String(candidate.employmentStatus))
              && candidate.isSynthetic === source ? { allowed: 1 } : null;
          }
          if (sql.includes("SELECT employee.employee_id AS employeeId FROM employee_records employee")) {
            const candidate = options.employee;
            if (!candidate) return null;
            const [id, source, scopeRole, supervisorId, classificationRole] = query.values;
            const inRoleScope = scopeRole === "owner" || (candidate.supervisorUserId === supervisorId
              && classificationRole !== "owner" && ["S", "R", "C"].includes(String(candidate.classification)));
            return candidate.id === id && candidate.isSynthetic === source && inRoleScope
              ? { employeeId: candidate.employeeId } : null;
          }
          if (sql.includes("SELECT photo.object_key AS objectKey")) {
            const candidate = options.employee;
            if (!candidate) return null;
            const [id, photoSource, scopeRole, supervisorId, classificationRole, employeeSource] = query.values;
            const inRoleScope = scopeRole === "owner" || (candidate.supervisorUserId === supervisorId
              && classificationRole !== "owner" && ["S", "R", "C"].includes(String(candidate.classification)));
            return candidate.id === id && inRoleScope && candidate.isSynthetic === employeeSource
              && photo && photo.isSynthetic === photoSource ? photo : null;
          }
          if (sql.includes("FROM employee_records WHERE id = ?")) {
            const source = query.values.at(-1);
            return source === Number(appEnv === "development") && query.values[0] === options.employee?.id ? {
              employeeId: "R001", classification: "R", revision: 1, userId: null, email: "owner-entered@example.test", employmentStatus: "active",
            } : null;
          }
          return null;
        },
        all: async () => {
          if (sql.includes("FROM role_permissions")) return { results: (options.capabilities ?? ["*"]).map((capability) => ({ capability })) };
          if (sql.includes("FROM employee_id_history history JOIN employee_records employee")) {
            return { results: [{ displayId: "R001", classification: "R", assignedAt: "2026-01-01T00:00:00.000Z", retiredAt: null, retiredReason: null }] };
          }
          if (sql.includes("FROM employee_profile_photos photo JOIN employee_records employee")) {
            return { results: options.photoHistory ?? [] };
          }
          if (sql.includes("FROM employee_records e\n")) {
            if (!options.employee) return { results: [] };
            const row = { ...options.employee };
            delete row.isSynthetic;
            return { results: [row] };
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
  const PRIVATE_MEDIA = {
    get: async (key: string) => { photoReads.push(key); return { body: new Response(Uint8Array.from([1, 2, 3])).body! }; },
    put: async (key: string) => { photoPuts.push(key); },
    delete: async (key: string) => { photoDeletes.push(key); },
  } as unknown as R2Bucket;
  if (role === "owner") assumeAttestedProductOwner(DB, session);
  const env = {
    APP_ENV: appEnv,
    ...(appEnv === "staging" ? { APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging" } : {}),
    DEV_AUTH_ENABLED: appEnv === "development" ? "true" : "false",
    PROTECTED_AUTH_ENABLED: options.protectedAuth ?? (appEnv === "staging" ? "true" : "false"),
    PROTECTED_EMPLOYEE_ROSTER_ENABLED: options.protectedRoster ?? "false",
    PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED: options.protectedPhotoWrite ?? "false",
    PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", ASSETS: { fetch: () => new Response() }, DB, PRIVATE_MEDIA,
  } as unknown as Env;
  const host = appEnv === "development" ? "http://localhost" : appEnv === "production" ? "https://nonna.example.test" : "https://staging-nonna.example.test";
  return { host, env, queries, batches, photoReads, photoPuts, photoDeletes, photo };
}

const onePixelPng = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg=="), (character) => character.charCodeAt(0));

function photoHeaders(fixture: Awaited<ReturnType<typeof setup>>): Record<string, string> {
  return { Cookie: "nonna_session=opaque-session", Origin: fixture.host,
    "X-CSRF-Token": "csrf-token-123456789012345678901234", "X-Employee-Photo-Consent": "confirmed", "Content-Type": "image/png" };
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
    const payload = await response.json() as { employees: Array<Record<string, unknown>> };
    expect(payload).toMatchObject({ synthetic: false, photoWriteEnabled: false, employees: [{ id: "actual-record", pinSetupStatus: "not_started", pinSetupExpiresAt: null }] });
    expect(payload.employees).toHaveLength(1);
    const list = fixture.queries.find(({ sql }) => sql.includes("FROM employee_records e\n"));
    expect(list).toBeDefined();
    const sql = list?.sql ?? "";
    expect(sql).toContain("e.is_synthetic = ?");
    expect(sql).toContain("LEFT JOIN employee_auth_credentials credential ON credential.employee_record_id = e.id");
    expect(sql).toContain("credential.setup_expires_at <= ?");
    expect(sql).toContain("AS pinSetupStatus");
    expect(sql).toContain("credential.setup_expires_at AS pinSetupExpiresAt");
    expect(sql).toContain("photo.is_synthetic = e.is_synthetic");
    expect([...new Set([...sql.matchAll(/\bcredential\.([a-z_]+)/g)].map((match) => match[1]))].sort())
      .toEqual(["activated_at", "employee_record_id", "setup_expires_at"]);
    expect(sql).not.toMatch(/\b(?:pin_hash|pin_salt|pin_iterations|setup_token_hash|password_hash|password_salt|verified_email_hash|token_hash)\b/i);
    expect(list?.values).toEqual([expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/), 0, "owner", "owner-1"]);
    for (const key of ["pinHash", "pinSalt", "pinIterations", "setupTokenHash", "passwordHash", "passwordSalt", "verifiedEmailHash", "tokenHash", "pin_hash", "pin_salt", "setup_token_hash"]) {
      expect(payload.employees[0]).not.toHaveProperty(key);
    }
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

  it("lets a manager read and replace an actual photo using the protected roster scope", async () => {
    const fixture = await setup({ protectedRoster: "true", protectedPhotoWrite: "true", role: "manager", employee: employee(false, "manager-1") });
    const read = await worker.request(`${fixture.host}/api/v1/admin/employees/actual-record/photo`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, fixture.env);
    const upload = await worker.request(`${fixture.host}/api/v1/admin/employees/actual-record/photo`, {
      method: "PUT", headers: photoHeaders(fixture), body: onePixelPng,
    }, fixture.env);

    expect(read.status).toBe(200);
    const roster = await worker.request(`${fixture.host}/api/v1/admin/employees`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, fixture.env);
    expect(await roster.json()).toMatchObject({ synthetic: false, photoWriteEnabled: true });
    expect(fixture.photoReads).toEqual([fixture.photo!.objectKey]);
    expect(upload.status).toBe(201);
    expect(fixture.photoPuts[0]).toMatch(/^private\/employee-media\/v1\//);
    expect(fixture.photoDeletes).toHaveLength(0);
    const [replace, insert] = fixture.batches[0]!;
    expect(fixture.batches[0]).toHaveLength(3);
    expect(replace?.sql).toContain("UPDATE employee_profile_photos SET replaced_by = ?, replaced_at = ?");
    expect(fixture.batches[0]?.some(({ sql }) => /^\s*DELETE\b/i.test(sql))).toBe(false);
    expect(fixture.batches[0]?.some(({ sql }) => sql.includes("employee_retention_dispositions"))).toBe(false);
    expect(replace?.values[0]).toBe("manager-1");
    expect(replace?.values[1]).toEqual(expect.any(String));
    expect(replace?.values[3]).toBe(0);
    expect(replace?.values.at(-1)).toBe(0);
    expect(insert?.sql).toContain("INSERT INTO employee_profile_photos");
    expect(insert?.values[2]).not.toBe(fixture.photo!.objectKey);
    expect(insert?.values[8]).toBe(0);
    expect(insert?.values.at(-1)).toBe(0);
  });

  it("returns protected photo lifecycle history without exposing private object keys or bypassing holds", async () => {
    const oldReplacement = new Date(Date.now() - 40 * 86_400_000).toISOString();
    const terminated = new Date(Date.now() - 100 * 86_400_000).toISOString();
    const fixture = await setup({ protectedRoster: "true", employee: employee(false), photoHistory: [
      { photoId: "actual-photo-replaced", contentType: "image/png", byteSize: 1, uploadedAt: oldReplacement, replacedAt: oldReplacement, terminatedAt: null, dispositionStatus: "retained", activeLegalHold: 0, activeException: 0, objectKey: "private/secret" },
      { photoId: "actual-photo-held", contentType: "image/jpeg", byteSize: 2, uploadedAt: terminated, replacedAt: null, terminatedAt: terminated, dispositionStatus: "retained", activeLegalHold: 1, activeException: 0, objectKey: "private/held" },
    ] });
    const response = await worker.request(`${fixture.host}/api/v1/admin/employees/actual-record/history`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, fixture.env);

    expect(response.status).toBe(200);
    const body = await response.json() as { employeeId: string; profilePhotos: Array<Record<string, unknown>> };
    expect(body.employeeId).toBe("R001");
    expect(body.profilePhotos[0]).toMatchObject({
      reasonCode: "photo_replaced_30_days", eligible: true, activeLegalHold: false, dispositionStatus: "retained",
    });
    expect(body.profilePhotos[1]).toMatchObject({
      reasonCode: "former_employee_photo_90_days", eligible: false, activeLegalHold: true,
    });
    expect(JSON.stringify(body)).not.toContain("private/");
    const historyQuery = fixture.queries.find(({ sql }) => sql.includes("FROM employee_id_history history JOIN employee_records employee"));
    const photoQuery = fixture.queries.find(({ sql }) => sql.includes("FROM employee_profile_photos photo JOIN employee_records employee"));
    expect(historyQuery?.sql).toContain("employee.is_synthetic = ?");
    expect(photoQuery?.sql).toContain("photo.is_synthetic = ? AND employee.is_synthetic = ?");
    expect(photoQuery?.sql).toContain("hold.is_synthetic = employee.is_synthetic");
    expect(photoQuery?.sql).toContain("exception.is_synthetic = employee.is_synthetic");
    expect(photoQuery?.values[2]).toBe(0);
    expect(photoQuery?.values[3]).toBe(0);
  });

  it("denies protected employee history to roles outside owner and manager", async () => {
    const fixture = await setup({ protectedRoster: "true", role: "marketing", capabilities: ["employees:read"], employee: employee(false) });
    const response = await worker.request(`${fixture.host}/api/v1/admin/employees/actual-record/history`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, fixture.env);
    const photo = await worker.request(`${fixture.host}/api/v1/admin/employees/actual-record/photo`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, fixture.env);

    expect(response.status).toBe(403);
    expect(photo.status).toBe(403);
    expect(fixture.queries.some(({ sql }) => sql.includes("FROM employee_profile_photos"))).toBe(false);

    const outsideManager = await setup({ protectedRoster: "true", role: "manager", employee: employee(false, "another-manager") });
    const scoped = await worker.request(`${outsideManager.host}/api/v1/admin/employees/actual-record/history`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, outsideManager.env);
    expect(scoped.status).toBe(404);
    expect(outsideManager.queries.some(({ sql }) => sql.includes("FROM employee_profile_photos"))).toBe(false);
  });

  it("keeps actual photo replacement disabled by default even with the roster gate enabled", async () => {
    const fixture = await setup({ protectedRoster: "true", role: "manager", employee: employee(false, "manager-1") });
    const response = await worker.request(`${fixture.host}/api/v1/admin/employees/actual-record/photo`, {
      method: "PUT", headers: photoHeaders(fixture), body: onePixelPng,
    }, fixture.env);

    expect(response.status).toBe(404);
    expect(fixture.photoPuts).toHaveLength(0);
    expect(fixture.batches).toHaveLength(0);
  });

  it("denies cross-scope photo access and gates writes on CSRF, capability, consent and roster opt-in", async () => {
    const crossScope = await setup({ protectedRoster: "true", role: "manager", employee: employee(true, "manager-1") });
    const read = await worker.request(`${crossScope.host}/api/v1/admin/employees/synthetic-record/photo`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, crossScope.env);
    const upload = await worker.request(`${crossScope.host}/api/v1/admin/employees/synthetic-record/photo`, {
      method: "PUT", headers: photoHeaders(crossScope), body: onePixelPng,
    }, crossScope.env);
    expect(read.status).toBe(404);
    expect(upload.status).toBe(404);
    expect(crossScope.photoReads).toHaveLength(0);
    expect(crossScope.photoPuts).toHaveLength(0);
    expect(crossScope.batches).toHaveLength(0);

    const noCsrf = await setup({ protectedRoster: "true", role: "manager", employee: employee(false, "manager-1") });
    const csrfResponse = await worker.request(`${noCsrf.host}/api/v1/admin/employees/actual-record/photo`, {
      method: "PUT", headers: { ...photoHeaders(noCsrf), "X-CSRF-Token": "wrong" }, body: onePixelPng,
    }, noCsrf.env);
    expect(csrfResponse.status).toBe(403);
    expect(noCsrf.photoPuts).toHaveLength(0);

    const noCapability = await setup({ protectedRoster: "true", role: "manager", capabilities: ["employees:read"], employee: employee(false, "manager-1") });
    const capabilityResponse = await worker.request(`${noCapability.host}/api/v1/admin/employees/actual-record/photo`, {
      method: "PUT", headers: photoHeaders(noCapability), body: onePixelPng,
    }, noCapability.env);
    expect(capabilityResponse.status).toBe(403);
    expect(noCapability.photoPuts).toHaveLength(0);

    const noConsent = await setup({ protectedRoster: "true", protectedPhotoWrite: "true", role: "manager", employee: employee(false, "manager-1") });
    const consentHeaders = { ...photoHeaders(noConsent) };
    delete consentHeaders["X-Employee-Photo-Consent"];
    const consentResponse = await worker.request(`${noConsent.host}/api/v1/admin/employees/actual-record/photo`, {
      method: "PUT", headers: consentHeaders, body: onePixelPng,
    }, noConsent.env);
    expect(consentResponse.status).toBe(422);
    expect(noConsent.photoPuts).toHaveLength(0);

    const disabled = await setup({ protectedRoster: "false", role: "manager", employee: employee(false, "manager-1") });
    const disabledResponse = await worker.request(`${disabled.host}/api/v1/admin/employees/actual-record/photo`, {
      headers: { Cookie: "nonna_session=opaque-session" },
    }, disabled.env);
    expect(disabledResponse.status).toBe(404);
    expect(disabled.queries).toHaveLength(0);
    expect(disabled.photoReads).toHaveLength(0);
  });
});
