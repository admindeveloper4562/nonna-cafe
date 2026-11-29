import { expect, test } from "@playwright/test";

function futureBangkokDate(daysAhead = 2) {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

function requestBody() {
  return {
    locale: "en",
    businessDate: futureBangkokDate(),
    requestedTimeLocal: "11:00",
    partySize: 2,
    seatingPreference: null,
    guestName: "Synthetic Guest",
    contactType: "phone",
    contactValue: "+66812345678",
    specialRequest: null,
    consentNoticeVersion: "synthetic-development-v2",
    privacyNoticeAccepted: true,
  };
}

test("reservation API persists pending requests, returns exact retries and exposes only limited status", async ({ request }) => {
  const key = crypto.randomUUID();
  const body = requestBody();
  const created = await request.post("/api/v1/reservations", { headers: { "Idempotency-Key": key }, data: body });
  expect(created.status(), await created.text()).toBe(201);
  expect(created.headers()["cache-control"]).toBe("no-store");
  const receipt = await created.json();
  expect(receipt).toMatchObject({ status: "pending", synthetic: true });
  expect(receipt.reference).toMatch(/^NNA-[0-9A-F-]{36}$/);
  expect(receipt.statusToken).toMatch(/^[a-f0-9]{64}$/);

  const replay = await request.post("/api/v1/reservations", { headers: { "Idempotency-Key": key }, data: body });
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(receipt);

  const conflicting = await request.post("/api/v1/reservations", {
    headers: { "Idempotency-Key": key }, data: { ...body, guestName: "Different synthetic guest" },
  });
  expect(conflicting.status()).toBe(409);

  const status = await request.get(`/api/v1/reservations/${receipt.statusToken}`);
  expect(status.status()).toBe(200);
  expect(status.headers()["cache-control"]).toBe("no-store");
  expect(status.headers()["referrer-policy"]).toBe("no-referrer");
  const projection = await status.json();
  expect(projection).toMatchObject({ reference: receipt.reference, status: "pending", locale: "en", partySize: 2 });
  expect(projection).not.toHaveProperty("guestName");
  expect(projection).not.toHaveProperty("contactValue");
  expect(projection).not.toHaveProperty("id");
  const unknown = await request.get(`/api/v1/reservations/${"a".repeat(64)}`);
  const expired = await request.get(`/api/v1/reservations/${"e".repeat(64)}`);
  expect(unknown.status()).toBe(404);
  expect(expired.status()).toBe(unknown.status());
});

test("localized reservation form acknowledges pending without claiming confirmed seating", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/en/reservations");
  await expect(page).toHaveTitle(/Reservations/);
  await expect(page.getByRole("note")).toContainText(/does not send a request to the real restaurant/);
  await page.getByLabel("Contact name").fill("Browser synthetic guest");
  await page.getByLabel("Phone number or email address").fill("+66812345678");
  await page.getByLabel("Preferred date").fill(futureBangkokDate(20));
  await page.getByLabel("I acknowledge the development privacy notice").check();
  await page.route("**/api/v1/reservations", async (route) => route.continue({
    headers: { ...route.request().headers(), "cf-connecting-ip": "192.0.2.20" },
  }));
  const submitted = page.waitForResponse((response) => response.url().endsWith("/api/v1/reservations")
    && response.request().method() === "POST");
  await page.getByRole("button", { name: "Send request" }).click();
  expect((await submitted).status()).toBe(201);

  const receipt = page.locator(".reservation-receipt");
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  await expect(receipt).toContainText("The team must review and confirm. Seating is not confirmed yet.");
  await expect(receipt.locator("code")).toHaveText(/^[a-f0-9]{64}$/);
  await page.locator(".reservation-panel--lookup").getByRole("button", { name: "Check status" }).click();
  await expect(page.locator(".reservation-status-result")).toContainText("Awaiting confirmation");
  await expect(page.locator(".reservation-status-result")).toContainText("Synthetic development status");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Reservations" })).toBeVisible();
});
