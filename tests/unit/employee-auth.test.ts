import { expect, it } from "vitest";
import worker from "../../src/worker";

it("keeps employee PIN setup unavailable outside local synthetic development", async () => {
  const environment = {
    APP_ENV: "staging",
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
