import { expect, test } from "@playwright/test";

test("configuration readiness reports local storage bindings without implying provider connection", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const login = await fetch("/api/v1/auth/dev/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "dev-manager" }),
    });
    const response = await fetch("/api/v1/admin/configuration/readiness");
    return {
      loginStatus: login.status,
      status: response.status,
      body: await response.json() as {
        configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
        providers: Array<{ provider: string; status: string; setupUrl: string }>;
      },
    };
  });

  expect(result.loginStatus).toBe(201);
  expect(result.status).toBe(200);
  expect(result.body.configuration.categories["infrastructure-integrations"]).toEqual({
    status: "configured", revision: null, lastVerifiedAt: null,
  });
  expect(result.body.providers.map(({ provider, status }) => ({ provider, status }))).toEqual([
    { provider: "resend", status: "not_integrated" },
    { provider: "line", status: "not_integrated" },
  ]);
  expect(result.body.providers.every((provider) => Object.keys(provider).sort().join(",") === "provider,setupUrl,status")).toBe(true);
});
