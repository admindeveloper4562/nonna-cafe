import { expect, request, test, type APIRequestContext } from "@playwright/test";

type Json = Record<string, unknown>;

async function call(api: APIRequestContext, origin: string, path: string, expected: number, method = "GET",
  body?: Json, csrf?: string, key?: string): Promise<Json> {
  const headers: Record<string, string> = { Accept: "application/json", Origin: origin };
  if (body) headers["Content-Type"] = "application/json";
  if (csrf) headers["X-CSRF-Token"] = csrf;
  if (key) headers["Idempotency-Key"] = key;
  const response = await api.fetch(`${origin}${path}`, { method, headers, ...(body ? { data: body } : {}) });
  const payload = await response.json().catch(() => ({})) as Json;
  expect(response.status(), `${method} ${path}: ${JSON.stringify(payload)}`).toBe(expected);
  return payload;
}

test("food queue announces new orders, keeps sound opt-in, and keeps the alert visible while scrolling", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/menu");
  const origin = new URL(page.url()).origin;
  const api = page.request;
  const login = async (userId: string) => call(api, origin, "/api/v1/auth/dev/session", 201, "POST", { userId });

  const manager = await login("dev-manager");
  const managerCsrf = String(manager.csrfToken);
  const currentDay = await call(api, origin, "/api/v1/staff/service-days/current", 200);
  const activeDay = currentDay.serviceDay as { status?: string } | null;
  if (activeDay?.status !== "open") {
    await call(api, origin, "/api/v1/staff/service-days/open", 201, "POST", {}, managerCsrf);
  }
  const station = await call(api, origin, "/api/v1/staff/kitchen/operations", 200);
  if (station.paused) await call(api, origin, "/api/v1/staff/kitchen/pause", 200, "PATCH",
    { expectedRevision: station.revision, paused: false }, managerCsrf);

  const prefix = `KN${crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase()}`;
  const zone = await call(api, origin, "/api/v1/admin/zones", 201, "POST", {
    prefix, nameTh: "โซนครัวแจ้งเตือนจำลอง", nameEn: "Synthetic kitchen alert zone", capacity: 4,
  }, managerCsrf);
  const table = await call(api, origin, `/api/v1/admin/zones/${String(zone.id)}/tables`, 201, "POST", {
    tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50,
  }, managerCsrf);
  await call(api, origin, "/api/v1/staff/dining-sessions", 201, "POST", {
    partySize: 2, tableIds: [String(table.id)],
  }, managerCsrf);
  await call(api, origin, `/api/v1/public/tables/${String(table.qrLocator)}/resolve`, 200, "POST");

  await login("dev-cook");
  await page.goto("/staff/");
  await page.getByRole("button", { name: "คิวครัวอาหาร" }).click();
  await expect(page.locator(".staff-kitchen")).toBeVisible();
  await expect(page.getByRole("button", { name: "โหลดคิวใหม่" })).toBeVisible();
  await expect(page.getByText("กำลังโหลดคิว…")).toHaveCount(0);

  const soundButton = page.getByRole("button", { name: /เสียงแจ้งเตือน/ });
  await expect(soundButton).toHaveAttribute("aria-pressed", "false");
  await soundButton.click();
  await expect(page.getByRole("button", { name: "ปิดเสียงแจ้งเตือน" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status").filter({ hasText: "เปิดเสียงแจ้งเตือนแล้ว" })).toBeVisible();

  const order = await call(api, origin, "/api/v1/public/orders", 201, "POST", {
    locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
  }, undefined, crypto.randomUUID());
  const announcement = page.locator(".staff-kitchen__new-order").getByRole("status");
  await expect(announcement).toContainText("มีคำสั่งซื้ออาหารใหม่ 1 รายการ", { timeout: 15_000 });
  await expect(announcement).toHaveCSS("animation-name", "none");
  const card = page.locator(".staff-kitchen__card").filter({ hasText: `${prefix}-1` })
    .filter({ has: page.getByRole("heading", { name: "ตัวอย่างจานอาหารไทย" }) });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "รับรายการ" }).click();
  await expect(card.getByText("รับเข้าคิวแล้ว")).toBeVisible();
  await card.getByRole("button", { name: "เริ่มเตรียม" }).click();
  await expect(card.locator(".staff-kitchen__elapsed")).toContainText("00:00");
  await card.getByRole("button", { name: "รายงานล่าช้าหรือปัญหา" }).click();
  await card.getByLabel("ประเภทปัญหา").selectOption("delay");
  await card.getByRole("button", { name: "ส่งรายงานให้ผู้จัดการ" }).click();
  await expect(card).toHaveAttribute("data-delay-reported", "true", { timeout: 15_000 });
  await expect(card.getByText("รายงานล่าช้า · รอผู้จัดการรับทราบ")).toBeVisible();
  const queue = await call(api, origin, "/api/v1/staff/kitchen/orders", 200);
  expect((queue.items as Array<{ orderId: string }>).some((item) => item.orderId === order.id)).toBe(true);

  const receptionistApi = await request.newContext();
  try {
    await call(receptionistApi, origin, "/api/v1/auth/dev/session", 201, "POST", { userId: "dev-staff" });
    await call(receptionistApi, origin, "/api/v1/admin/kitchen/issues", 403);
  } finally {
    await receptionistApi.dispose();
  }

  const managerApi = await request.newContext();
  try {
    const manager = await call(managerApi, origin, "/api/v1/auth/dev/session", 201, "POST", { userId: "dev-manager" });
    const issues = await call(managerApi, origin, "/api/v1/admin/kitchen/issues", 200);
    const reported = (issues.issues as Array<{ id: string; itemId: string }>).find((issue) =>
      (queue.items as Array<{ id: string; orderId: string }>).some((item) => item.id === issue.itemId && item.orderId === order.id));
    expect(reported).toBeDefined();
    await call(managerApi, origin, `/api/v1/admin/kitchen/issues/${reported!.id}/acknowledge`, 201, "POST", {},
      String(manager.csrfToken), crypto.randomUUID());
    await expect(card).toHaveAttribute("data-delay-reported", "false", { timeout: 15_000 });
    await expect(card.locator(".staff-kitchen__delay-reported")).toHaveCount(0);
  } finally {
    await managerApi.dispose();
  }

  await page.locator(".staff-kitchen__new-order").getByRole("button", { name: "ปิดการแจ้งเตือน" }).click();
  const testTableCards = page.locator(".staff-kitchen__card").filter({ hasText: `${prefix}-1` });
  for (let index = 0; index < 11; index += 1) {
    await call(api, origin, "/api/v1/public/orders", 201, "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
    }, undefined, crypto.randomUUID());
  }
  await page.getByRole("button", { name: "โหลดคิวใหม่" }).click();
  await expect(testTableCards).toHaveCount(12, { timeout: 15_000 });
  await expect(announcement).toContainText("มีคำสั่งซื้ออาหารใหม่ 11 รายการ", { timeout: 15_000 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(testTableCards.first()).not.toBeInViewport();
  await expect(page.locator(".staff-kitchen__new-order")).toBeInViewport();
  const alertPosition = await page.evaluate(() => {
    const alert = document.querySelector(".staff-kitchen__new-order")?.getBoundingClientRect();
    const topbar = document.querySelector(".staff-topbar")?.getBoundingClientRect();
    return alert && topbar ? { top: alert.top, bottom: alert.bottom, topbarBottom: topbar.bottom, viewportHeight: window.innerHeight } : null;
  });
  expect(alertPosition).not.toBeNull();
  expect(alertPosition!.top).toBeGreaterThanOrEqual(alertPosition!.topbarBottom);
  expect(alertPosition!.bottom).toBeLessThanOrEqual(alertPosition!.viewportHeight);
});
