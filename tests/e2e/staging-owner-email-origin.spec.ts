import { expect, test } from "@playwright/test";
import { stagingOwnerEmailRequest } from "../../src/client/staging-owner-email-api";

test("the browser sends its staging Origin on owner email code POSTs without Referer", async ({ page }) => {
  const origin = "https://staging-nonna.admin-developer4562.workers.dev";
  const routePath = "/api/v1/auth/protected/owner/email-code/enrollment/request";
  // Every staging request is intercepted. No live binding, data, or email is used.
  await page.route(origin + "/**", async route => {
    if (route.request().url() === origin + "/admin/") {
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Owner verification header fixture</title>" });
    }
    if (route.request().url() === origin + routePath && route.request().method() === "POST") {
      const headers = await route.request().allHeaders();
      return route.fulfill({ status: headers.origin === origin && !headers.referer ? 202 : 400 });
    }
    return route.abort();
  });
  await page.goto(origin + "/admin/");
  const status = await page.evaluate(async ({ path, options }) => (await fetch(path, options)).status,
    { path: routePath, options: stagingOwnerEmailRequest({}) });
  expect(status).toBe(202);
});
