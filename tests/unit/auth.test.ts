import { expect, it } from "vitest";
import { Hono } from "hono";
import { digest, getProtectedActor, type Actor, type RequestEnvironment } from "../../src/modules/auth";
import { deriveSecretHash, toHex } from "../../src/modules/employee-auth";
import worker from "../../src/worker";

it("keeps synthetic account discovery and sign-in confined to loopback development", async () => {
  const development = { APP_ENV: "development", DEV_AUTH_ENABLED: "true" } as never;
  const accounts = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/dev/accounts", {}, development);
  expect(accounts.status).toBe(404);
  expect(await accounts.json()).toMatchObject({ code: "NOT_FOUND" });

  const session = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/dev/session", {
    method: "POST",
    headers: { Origin: "https://staging-nonna.admin-developer4562.workers.dev", "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "dev-owner" }),
  }, development);
  expect(session.status).toBe(404);
  expect(await session.json()).toMatchObject({ code: "NOT_FOUND" });

  const production = await worker.request("http://localhost/api/v1/auth/dev/accounts", {}, {
    APP_ENV: "production", DEV_AUTH_ENABLED: "true",
  } as never);
  expect(production.status).toBe(404);
});

it("rejects an expired development session at the Worker boundary", async () => {
  const expiredAt = new Date(Date.now() - 60_000).toISOString();
  const environment = {
    APP_ENV: "development",
    DEV_AUTH_ENABLED: "true",
    PUBLIC_ORIGIN: "",
    MEDIA_PUBLISHING_ENABLED: "false",
    ASSETS: { fetch: () => new Response() },
    DB: {
      prepare: (query: string) => ({
        bind: (...values: unknown[]) => ({
          first: async () => {
            if (!query.includes("FROM sessions")) return null;
            if (!query.includes("s.expires_at > ?")) return { id: "expired-user", email: "dev@nonna.test", displayName: "Expired", role: "owner", sessionId: "expired-session", csrfToken: "token" };
            return expiredAt > String(values[1]) ? { id: "expired-user", email: "dev@nonna.test", displayName: "Expired", role: "owner", sessionId: "expired-session", csrfToken: "token" } : null;
          },
          all: async () => ({ results: [] }),
        }),
      }),
    } as unknown as D1Database,
  };
  const response = await worker.request("http://localhost/api/v1/auth/session", {
    headers: { cookie: "nonna_session=expired-token" },
  }, environment);

  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ code: "UNAUTHORIZED" });
});

type SessionFixture = {
  issuedAt: string;
  expiresAt: string;
  lastSeenAt: string;
};

async function requestSession(session: SessionFixture) {
  let filters: unknown[] | undefined;
  const activityUpdates: unknown[][] = [];
  const queries: string[] = [];
  const environment = {
    APP_ENV: "development",
    DEV_AUTH_ENABLED: "true",
    PUBLIC_ORIGIN: "",
    MEDIA_PUBLISHING_ENABLED: "false",
    ASSETS: { fetch: () => new Response() },
    DB: {
      prepare: (query: string) => {
        queries.push(query);
        return { bind: (...values: unknown[]) => ({
          first: async () => {
            if (!query.includes("FROM sessions s")) return null;
            filters = values;
            const now = Date.parse(String(values[1]));
            const absoluteCutoff = Date.parse(String(values[2]));
            const idleCutoff = Date.parse(String(values[3]));
            if (
              Date.parse(session.expiresAt) <= now
              || Date.parse(session.issuedAt) <= absoluteCutoff
              || Date.parse(session.lastSeenAt) <= idleCutoff
            ) return null;
            return {
              id: "dev-user",
              email: "dev@nonna.test",
              displayName: "Synthetic owner",
              role: "owner",
              sessionId: "session-1",
              csrfToken: "synthetic-csrf-token-value-32-chars",
            };
          },
          all: async () => ({ results: [] }),
          run: async () => {
            activityUpdates.push(values);
            return { meta: { changes: 1 } };
          },
        }) };
      },
    } as unknown as D1Database,
  };
  const response = await worker.request("http://localhost/api/v1/auth/session", {
    headers: { cookie: "nonna_session=synthetic-session-token" },
  }, environment);
  return { response, filters, activityUpdates, queries };
}

it("enforces the 12-hour absolute and 30-minute idle bounds and refreshes activity", async () => {
  const now = Date.now();
  const { response, filters, activityUpdates, queries } = await requestSession({
    issuedAt: new Date(now - 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(now + 11 * 60 * 60 * 1000).toISOString(),
    lastSeenAt: new Date(now - 29 * 60 * 1000).toISOString(),
  });

  expect(response.status).toBe(200);
  expect(queries[0]).not.toContain("account_auth_credentials");
  expect(filters).toHaveLength(4);
  const absoluteAgeMs = now - Date.parse(String(filters?.[2]));
  const idleAgeMs = now - Date.parse(String(filters?.[3]));
  expect(absoluteAgeMs).toBeGreaterThanOrEqual(12 * 60 * 60 * 1000 - 1_000);
  expect(absoluteAgeMs).toBeLessThanOrEqual(12 * 60 * 60 * 1000 + 1_000);
  expect(idleAgeMs).toBeGreaterThanOrEqual(30 * 60 * 1000 - 1_000);
  expect(idleAgeMs).toBeLessThanOrEqual(30 * 60 * 1000 + 1_000);
  expect(activityUpdates).toHaveLength(1);
  expect(activityUpdates[0]).toHaveLength(2);
  expect(activityUpdates[0]?.[1]).toBe("session-1");
});

it("rejects a session after 30 minutes without activity", async () => {
  const now = Date.now();
  const { response, activityUpdates } = await requestSession({
    issuedAt: new Date(now - 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(now + 11 * 60 * 60 * 1000).toISOString(),
    lastSeenAt: new Date(now - 31 * 60 * 1000).toISOString(),
  });

  expect(response.status).toBe(401);
  expect(activityUpdates).toHaveLength(0);
});

it("rejects a session beyond the 12-hour absolute age even if its stored expiry is later", async () => {
  const now = Date.now();
  const { response, activityUpdates } = await requestSession({
    issuedAt: new Date(now - 12 * 60 * 60 * 1000 - 1_000).toISOString(),
    expiresAt: new Date(now + 60 * 60 * 1000).toISOString(),
    lastSeenAt: new Date(now - 60 * 1000).toISOString(),
  });

  expect(response.status).toBe(401);
  expect(activityUpdates).toHaveLength(0);
});

async function protectedAuthEnvironment(options: {
  enabled: boolean; production?: boolean; productionAuthorized?: boolean; identity?: boolean; role?: Actor["user"]["role"]; verifiedEmailHash?: string;
}) {
  const queries: string[] = [];
  const email = "owner@example.invalid";
  const role = options.role ?? "owner";
  const identity = {
    id: "owner-protected-test",
    email,
    displayName: "Synthetic protected owner",
    role,
    authMethod: role === "manager" || role === "staff" ? "employee_pin" : "email_password",
    verifiedEmailHash: options.verifiedEmailHash ?? await digest(email),
    sessionId: "protected-session",
    csrfToken: "protected-csrf-token-value-32-chars",
  };
  const DB = {
    prepare: (sql: string) => {
      queries.push(sql);
      return {
        bind: () => ({
          first: async () => sql.includes("FROM sessions s") && options.identity && sql.includes("protected_auth_identities") ? identity : null,
          all: async () => ({ results: [] }),
          run: async () => ({ meta: { changes: 1 } }),
        }),
      };
    },
  } as unknown as D1Database;
  return {
    queries,
    env: {
      APP_ENV: options.production ? "production" : "staging",
      APP_LIFECYCLE: options.production ? "unconfigured" : "maintenance",
      DATA_PROVENANCE: options.production ? "actual" : "isolated",
      RESOURCE_SCOPE: options.production ? "production" : "staging",
      DEV_AUTH_ENABLED: "false",
      PROTECTED_AUTH_ENABLED: options.enabled ? "true" : "false",
      ...(options.productionAuthorized ? {
        PROTECTED_OWNER_EMAIL: "owner@example.invalid",
        PRODUCTION_AUTH_ENABLED: "true", PRODUCTION_OWNER_ACCESS_APPROVED: "true",
        PRODUCTION_SECURITY_REVIEW_APPROVED: "true", PRODUCTION_OPERATION_ENABLED: "false",
        PRODUCTION_RELEASE_APPROVED: "false",
      } : {}),
      PUBLIC_ORIGIN: "",
      MEDIA_PUBLISHING_ENABLED: "false",
      ASSETS: { fetch: () => new Response() },
      DB,
    } as unknown as Env,
  };
}

it("resolves only an activated non-synthetic identity in explicitly enabled staging", async () => {
  const { env, queries } = await protectedAuthEnvironment({ enabled: true, identity: true });
  const host = "https://staging-nonna.admin-developer4562.workers.dev";
  const response = await worker.request(`${host}/api/v1/auth/session`, {
    headers: { cookie: "nonna_session=opaque-protected-session" },
  }, env);

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ user: { id: "owner-protected-test", role: "owner" } });
  expect(queries[0]).toContain("identity.is_synthetic = 0");
  expect(queries[0]).toContain("u.is_synthetic = 0");
  expect(queries[0]).toContain("identity.activated_at IS NOT NULL");
  expect(queries[0]).toContain("identity.auth_method = s.auth_method");
  expect(queries[0]).toContain("u.is_synthetic = 0");
  expect(queries[0]).toContain("credential.email_verified_at IS NOT NULL");
  expect(queries[0]).toContain("s.expires_at > ?");
  expect(queries[0]).toContain("s.issued_at > ?");

  const sessionQueries = queries.length;
  const unqualifiedAdmin = await worker.request(`${host}/api/v1/admin/pages`, {
    headers: { cookie: "nonna_session=opaque-protected-session" },
  }, env);
  expect(unqualifiedAdmin.status).toBe(401);
  expect(queries).toHaveLength(sessionQueries);
});

it("requires protected manager PIN sessions to retain verified recovery email and active M classification", async () => {
  const { env, queries } = await protectedAuthEnvironment({ enabled: true, identity: true, role: "manager" });
  const response = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/session", {
    headers: { cookie: "nonna_session=opaque-protected-session" },
  }, env);

  expect(response.status).toBe(200);
  expect(queries[0]).toContain("employee.classification = 'M'");
  expect(queries[0]).toContain("credential.pin_hash IS NOT NULL");
  expect(queries[0]).toContain("recovery.email_verified_at IS NOT NULL");
});

it("rejects development identities without a protected identity and keeps production disabled", async () => {
  const staging = await protectedAuthEnvironment({ enabled: true, identity: false });
  const stagingResponse = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/session", {
    headers: { cookie: "nonna_session=development-session-token" },
  }, staging.env);
  expect(stagingResponse.status).toBe(401);
  expect(staging.queries[0]).toContain("protected_auth_identities");
  expect(staging.queries[0]).toContain("identity.is_synthetic = 0");

  const production = await protectedAuthEnvironment({ enabled: true, production: true, identity: true });
  const productionResponse = await worker.request("https://nonna.example/api/v1/auth/session", {
    headers: { cookie: "nonna_session=protected-session-token" },
  }, production.env);
  expect(productionResponse.status).toBe(401);
  expect(production.queries).toHaveLength(0);
});

it("keeps protected staging session resolution off unless explicitly enabled", async () => {
  const disabled = await protectedAuthEnvironment({ enabled: false, identity: true });
  const response = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/session", {
    headers: { cookie: "nonna_session=protected-session-token" },
  }, disabled.env);
  expect(response.status).toBe(401);
  expect(disabled.queries).toHaveLength(0);
});

it("accepts non-synthetic production owner identity for setup without authorizing restaurant operation", async () => {
  const { env, queries } = await protectedAuthEnvironment({
    enabled: true, production: true, productionAuthorized: true, identity: true,
  });
  const response = await worker.request("https://nonna.example/api/v1/auth/session", {
    headers: { cookie: "nonna_session=protected-session-token" },
  }, env);

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ user: { id: "owner-protected-test", role: "owner" } });
  expect(queries[0]).toContain("u.is_synthetic = 0");
  expect(queries[0]).toContain("identity.is_synthetic = 0");
});

it("rejects a protected session when the verified email no longer matches the account address", async () => {
  const { env } = await protectedAuthEnvironment({ enabled: true, identity: true, verifiedEmailHash: "f".repeat(64) });
  const response = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/session", {
    headers: { cookie: "nonna_session=stale-email-session" },
  }, env);

  expect(response.status).toBe(401);
});

it("creates a protected owner password session only for an activated non-synthetic staging identity", async () => {
  const email = "owner@example.invalid";
  const password = "synthetic-test-password";
  const salt = new Uint8Array(16).fill(7);
  const passwordHash = await deriveSecretHash(password, salt, 100_000);
  const queries: string[] = [];
  const statements: string[] = [];
  const account = {
    id: "owner-protected-test", email, displayName: "Test Owner", role: "owner", revision: 3,
    passwordSalt: toHex(salt), passwordHash, passwordIterations: 100_000,
    verifiedEmailHash: await digest(email), emailVerifiedAt: new Date().toISOString(),
    failedAttempts: 0, lockedUntil: null,
  };
  const DB = {
    prepare: (sql: string) => {
      queries.push(sql);
      return {
        sql,
        bind: (...values: unknown[]) => {
          void values;
          return {
            sql,
            first: async () => sql.includes("FROM users user JOIN account_auth_credentials") ? account : null,
            all: async () => ({ results: [{ capability: "*" }] }),
            run: async () => ({ meta: { changes: 1 } }),
          };
        },
      };
    },
    batch: async (batchStatements: Array<{ sql: string }>) => {
      statements.push(...batchStatements.map(({ sql }) => sql));
      return batchStatements.map(() => ({ meta: { changes: 1 } }));
    },
  } as unknown as D1Database;
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
    PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", ASSETS: { fetch: () => new Response() }, DB,
  } as unknown as Env;

  const response = await worker.request("https://staging-nonna.admin-developer4562.workers.dev/api/v1/auth/protected/password/session", {
    method: "POST",
    headers: {
      Origin: "https://staging-nonna.admin-developer4562.workers.dev",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  }, env);

  expect(response.status).toBe(201);
  expect(await response.json()).toMatchObject({ user: { id: account.id, role: "owner" }, capabilities: ["*"] });
  expect(response.headers.get("set-cookie")).toContain("HttpOnly; SameSite=Strict");
  expect(response.headers.get("set-cookie")).toContain("Secure");
  expect(queries[0]).toContain("user.is_synthetic = 0");
  expect(queries[0]).toContain("identity.auth_method = 'email_password'");
  expect(queries[0]).toContain("identity.activated_at IS NOT NULL");
  expect(statements[0]).toContain("protected_auth_identities");
  expect(statements[0]).toContain("user.is_synthetic = 0");
});

it("keeps protected password sign-in unavailable when disabled or in production", async () => {
  for (const [appEnv, enabled] of [["staging", "false"], ["production", "true"]]) {
    const env = {
      APP_ENV: appEnv, DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: enabled,
      PUBLIC_ORIGIN: "", MEDIA_PUBLISHING_ENABLED: "false", ASSETS: { fetch: () => new Response() },
      DB: { prepare: () => { throw new Error("disabled auth must not query D1"); } },
    } as unknown as Env;
    const host = appEnv === "production" ? "nonna.example.invalid" : "staging-nonna.admin-developer4562.workers.dev";
    const response = await worker.request(`https://${host}/api/v1/auth/protected/password/session`, {
      method: "POST",
      headers: { Origin: `https://${host}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "owner@example.invalid", password: "synthetic-test-password" }),
    }, env);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "NOT_FOUND" });
  }
});

function protectedActorTestApp() {
  const app = new Hono<RequestEnvironment>();
  app.use("*", async (context, next) => {
    context.set("requestId", "protected-actor-test");
    await next();
  });
  app.all("/scope", async (context) => {
    const featureEnabled = (context.env as unknown as Record<string, unknown>).PROTECTED_TEST_FEATURE_ENABLED === "true";
    const scope = await getProtectedActor(context, featureEnabled, "reports:read", context.req.method === "POST");
    if (scope instanceof Response) return scope;
    return context.json({ executionScope: scope.executionScope, userId: scope.user.id });
  });
  return app;
}

function protectedActorDb(options: { actor?: Record<string, unknown> | null; capabilities?: string[] } = {}) {
  let queries = 0;
  const email = "owner@example.invalid";
  const actor = options.actor === undefined ? {
    sessionId: "protected-session", csrfToken: "protected-csrf-token", authMethod: "email_password",
    verifiedEmailHash: undefined, id: "actual-owner", email, displayName: "Owner", role: "owner",
  } : options.actor;
  const DB = {
    prepare: (sql: string) => {
      queries += 1;
      return { bind: () => ({
        first: async () => sql.includes("FROM sessions s") ? actor : null,
        all: async () => ({ results: sql.includes("role_permissions") ? (options.capabilities ?? ["reports:read"]).map((capability) => ({ capability })) : [] }),
        run: async () => ({ meta: { changes: 1 } }),
      }) };
    },
  } as unknown as D1Database;
  return { DB, queries: () => queries, email };
}

async function protectedActorRequest(options: {
  appEnv?: string; devAuthEnabled?: string; protectedAuthEnabled?: string; featureEnabled?: string;
  db?: D1Database; noDb?: boolean; actor?: Record<string, unknown> | null; capabilities?: string[];
  method?: "GET" | "POST"; csrf?: string; cookie?: boolean;
}) {
  const fakeDb = options.db || options.noDb ? null : protectedActorDb({ actor: options.actor, capabilities: options.capabilities });
  const origin = "https://staging.example.test";
  const headers = new Headers({ Origin: origin });
  if (options.cookie !== false) headers.set("Cookie", "nonna_session=protected-test-token");
  if (options.csrf !== undefined) headers.set("X-CSRF-Token", options.csrf);
  const env = {
    APP_ENV: options.appEnv ?? "staging",
    ...(options.appEnv === undefined || options.appEnv === "staging"
      ? { APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging" }
      : {}),
    DEV_AUTH_ENABLED: options.devAuthEnabled ?? "false",
    PROTECTED_AUTH_ENABLED: options.protectedAuthEnabled ?? "true",
    PROTECTED_TEST_FEATURE_ENABLED: options.featureEnabled ?? "true",
    DB: options.noDb ? undefined : options.db ?? fakeDb?.DB,
  } as unknown as Env;
  const response = await protectedActorTestApp().request(`${origin}/scope`, { method: options.method ?? "GET", headers }, env);
  return { response, fakeDb };
}

it("fails protected actor access closed for non-staging, local-auth, disabled-feature, and missing-D1 environments", async () => {
  for (const options of [
    { appEnv: "development" },
    { appEnv: "production" },
    { devAuthEnabled: "true" },
    { protectedAuthEnabled: "false" },
    { featureEnabled: "false" },
    { noDb: true },
  ]) {
    const requestOptions = { ...options } as Parameters<typeof protectedActorRequest>[0];
    const { response, fakeDb } = await protectedActorRequest(requestOptions);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "NOT_FOUND" });
    expect(fakeDb?.queries() ?? 0).toBe(0);
  }
});

it("returns an explicitly protected_actual actor only after protected session and capability checks", async () => {
  const email = "owner@example.invalid";
  const actor = {
    sessionId: "protected-session", csrfToken: "protected-csrf-token", authMethod: "email_password",
    verifiedEmailHash: await digest(email), id: "actual-owner", email, displayName: "Owner", role: "owner",
  };
  const { response } = await protectedActorRequest({ actor });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ executionScope: "protected_actual", userId: "actual-owner" });

  const unauthorized = await protectedActorRequest({ actor: null });
  expect(unauthorized.response.status).toBe(401);
  const forbidden = await protectedActorRequest({ actor, capabilities: ["menu:read"] });
  expect(forbidden.response.status).toBe(403);
});

it("requires valid same-origin CSRF for protected mutations", async () => {
  const email = "owner@example.invalid";
  const actor = {
    sessionId: "protected-session", csrfToken: "protected-csrf-token", authMethod: "email_password",
    verifiedEmailHash: await digest(email), id: "actual-owner", email, displayName: "Owner", role: "owner",
  };
  const rejected = await protectedActorRequest({ actor, method: "POST", csrf: "wrong-token" });
  expect(rejected.response.status).toBe(403);
  expect(await rejected.response.json()).toMatchObject({ code: "CSRF_REJECTED" });

  const accepted = await protectedActorRequest({ actor, method: "POST", csrf: "protected-csrf-token" });
  expect(accepted.response.status).toBe(200);
  expect(await accepted.response.json()).toMatchObject({ executionScope: "protected_actual" });
});
