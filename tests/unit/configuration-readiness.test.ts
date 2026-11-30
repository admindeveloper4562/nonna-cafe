import { expect, it } from "vitest";
import worker from "../../src/worker";

it("keeps the new configuration and station-label APIs unavailable outside synthetic development", async () => {
  const environment = {
    APP_ENV: "staging",
    DEV_AUTH_ENABLED: "false",
    PUBLIC_ORIGIN: "",
    MEDIA_PUBLISHING_ENABLED: "false",
    ASSETS: { fetch: () => new Response() },
  };
  const paths = [
    "/api/v1/admin/configuration/readiness",
    "/api/v1/admin/restaurant-settings/1/verify",
    "/api/v1/admin/preparation-stations",
    "/api/v1/admin/preparation-stations/1/verify",
    "/api/v1/staff/preparation-stations",
  ];
  const statuses = await Promise.all(paths.map(async (path) => (await worker.request(`https://staging.nonna.example${path}`, {}, environment)).status));

  expect(statuses).toEqual([404, 404, 404, 404, 404]);
});
