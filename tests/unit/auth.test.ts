import { expect, it } from "vitest";
import worker from "../../src/worker";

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
