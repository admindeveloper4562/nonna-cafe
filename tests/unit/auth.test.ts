import { expect, it } from "vitest";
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
        }),
      }),
    } as unknown as D1Database,
  };
  const response = await worker.request("http://localhost/api/v1/auth/session", {
    headers: { cookie: "nonna_session=synthetic-session-token" },
  }, environment);
  return { response, filters, activityUpdates };
}

it("enforces the 12-hour absolute and 30-minute idle bounds and refreshes activity", async () => {
  const now = Date.now();
  const { response, filters, activityUpdates } = await requestSession({
    issuedAt: new Date(now - 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(now + 11 * 60 * 60 * 1000).toISOString(),
    lastSeenAt: new Date(now - 29 * 60 * 1000).toISOString(),
  });

  expect(response.status).toBe(200);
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
