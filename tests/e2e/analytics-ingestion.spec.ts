import { expect, test } from "@playwright/test";

test("public analytics is bounded, deduplicated, privacy-safe and rate limited", async ({ page, request }) => {
  const browserEvents: Array<{ body: Record<string, unknown>; headers: Record<string, string> }> = [];
  await page.route("**/api/v1/events", async (route) => {
    browserEvents.push({ body: route.request().postDataJSON() as Record<string, unknown>, headers: await route.request().allHeaders() });
    await route.fulfill({ status: 204 });
  });
  const campaignId = crypto.randomUUID();
  await page.goto(`/en/menu?utm_campaign=${campaignId}&email=private@example.test`);
  await expect.poll(() => browserEvents.length).toBe(2);
  expect(browserEvents.map((event) => event.body.eventName).sort()).toEqual(["menu_view", "page_view"]);
  for (const event of browserEvents) {
    expect(event.body.routeId).toBe("/menu");
    expect(event.body.locale).toBe("en");
    expect(event.body.campaignId).toBe(campaignId);
    expect(JSON.stringify(event.body)).not.toContain("private@example.test");
    expect(event.headers.cookie).toBeUndefined();
    expect(event.headers.referer).toBeUndefined();
  }

  const event = {
    eventKey: crypto.randomUUID(), eventName: "page_view", routeId: "/menu", locale: "th-TH",
    occurredAt: new Date().toISOString(),
  };
  const post = (body: unknown, headers: Record<string, string> = {}) => request.post("/api/v1/events", {
    headers: { "content-type": "application/json", ...headers }, data: body,
  });

  // The limiter uses a UTC calendar-minute window. Keep the full-rate check
  // inside one window so a slow runner cannot reset the counter mid-assertion.
  const remainingWindowMs = 60_000 - (Date.now() % 60_000);
  if (remainingWindowMs < 10_000) await page.waitForTimeout(remainingWindowMs + 100);

  expect((await post(event)).status()).toBe(204);
  expect((await post(event)).status()).toBe(204);
  expect((await post({ ...event, eventName: "menu_view" })).status()).toBe(409);
  expect((await post({ ...event, eventKey: crypto.randomUUID(), email: "guest@example.com" })).status()).toBe(400);
  expect((await post({ ...event, eventKey: crypto.randomUUID(), routeId: "/menu?email=guest@example.com" })).status()).toBe(400);
  expect((await post({ ...event, eventKey: crypto.randomUUID(), eventName: "voucher_redeemed" })).status()).toBe(400);
  expect((await post("x".repeat(3000))).status()).toBe(413);
  expect((await post({ ...event, eventKey: crypto.randomUUID() }, { dnt: "1" })).status()).toBe(204);

  const withinLimit = await Promise.all(Array.from({ length: 59 }, () =>
    post({ ...event, eventKey: crypto.randomUUID(), occurredAt: new Date().toISOString() }),
  ));
  expect(withinLimit.map((response) => response.status())).toEqual(Array(59).fill(204));
  expect((await post({ ...event, eventKey: crypto.randomUUID(), occurredAt: new Date().toISOString() })).status()).toBe(429);
});
