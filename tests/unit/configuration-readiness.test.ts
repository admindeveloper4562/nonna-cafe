import { expect, it } from "vitest";
import worker from "../../src/worker";
import { maskedProviderStatus } from "../../src/modules/business-settings";

it("reports only masked provider configuration states", () => {
  const required = ["API_KEY", "REPLY_TO"];
  expect(maskedProviderStatus({}, ["ENABLED"], required)).toBe("missing");
  expect(maskedProviderStatus({ ENABLED: "true" }, ["ENABLED"], required)).toBe("externally_blocked");
  expect(maskedProviderStatus({ API_KEY: "synthetic" }, ["ENABLED"], required)).toBe("externally_blocked");
  expect(maskedProviderStatus({ API_KEY: "synthetic", REPLY_TO: "synthetic@example.test" }, ["ENABLED"], required)).toBe("configured");
  expect(maskedProviderStatus({ API_KEY: "synthetic", REPLY_TO: "synthetic@example.test", ENABLED: "true" }, ["ENABLED"], required)).toBe("pending_verification");
  expect(maskedProviderStatus({ API_KEY: "synthetic", REPLY_TO: "synthetic@example.test", RESERVATION_EMAIL_DELIVERY_ENABLED: "true" },
    ["ENABLED", "RESERVATION_EMAIL_DELIVERY_ENABLED"], required)).toBe("pending_verification");
});

it("keeps the new configuration and station-label APIs unavailable outside synthetic development", async () => {
  const environment = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
    DEV_AUTH_ENABLED: "false",
    PROTECTED_AUTH_ENABLED: "false",
    PROTECTED_CMS_ENABLED: "false",
    PUBLIC_ORIGIN: "",
    MEDIA_PUBLISHING_ENABLED: "false",
    ASSETS: { fetch: () => new Response() },
  };
  const paths = [
    "/api/v1/admin/configuration/readiness",
    "/api/v1/admin/site-navigation",
    "/api/v1/admin/site-navigation/drafts",
    "/api/v1/admin/site-navigation/1/verify",
    "/api/v1/admin/site-navigation/1/approve",
    "/api/v1/admin/restaurant-settings/1/verify",
    "/api/v1/admin/preparation-stations",
    "/api/v1/admin/preparation-stations/1/verify",
    "/api/v1/staff/preparation-stations",
  ];
  const statuses = await Promise.all(paths.map(async (path) => (await worker.request(`https://staging.nonna.example${path}`, {}, environment)).status));

  expect(statuses).toEqual([404, 404, 404, 404, 404, 404, 404, 404, 404]);
});
