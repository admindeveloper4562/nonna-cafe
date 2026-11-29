import { expect, test, type Page } from "@playwright/test";

async function login(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-manager" }),
    });
    return await response.json() as { csrfToken: string };
  });
}

test("occupied table guests submit server-priced shared orders with safe retries", async ({ page, browser }) => {
  await page.goto("/menu");
  const { csrfToken } = await login(page);
  const prefix = `O${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const setup = await page.evaluate(async ({ csrf, prefix }) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const zoneResponse = await fetch("/api/v1/admin/zones", { method: "POST", headers, body: JSON.stringify({ prefix, nameTh: "โซนสั่งอาหารจำลอง", nameEn: "Synthetic ordering zone", capacity: 4 }) });
    const zone = await zoneResponse.json() as { id?: string };
    if (!zoneResponse.ok || !zone.id) return { status: zoneResponse.status, tableId: "", locator: "", displayId: "", sessionId: "" };
    const tableResponse = await fetch(`/api/v1/admin/zones/${zone.id}/tables`, { method: "POST", headers, body: JSON.stringify({ tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50 }) });
    if (!tableResponse.ok) return { status: tableResponse.status, tableId: "", locator: "", displayId: "", sessionId: "" };
    const layout = await (await fetch("/api/v1/admin/zones")).json() as { zones: Array<{ tables: Array<{ id: string; qrLocator: string; displayId: string }> }> };
    const table = layout.zones.flatMap((item) => item.tables).find((item) => item.displayId === `${prefix}-1`);
    if (!table) return { status: 500, tableId: "", locator: "", displayId: "", sessionId: "" };
    const sessionResponse = await fetch("/api/v1/staff/dining-sessions", { method: "POST", headers, body: JSON.stringify({ partySize: 2, tableIds: [table.id] }) });
    const session = await sessionResponse.json() as { id?: string };
    return { status: sessionResponse.status, tableId: table.id, locator: table.qrLocator, displayId: table.displayId, sessionId: session.id ?? "" };
  }, { csrf: csrfToken, prefix });
  expect(setup.status).toBe(201);
  const origin = new URL(page.url()).origin;
  const resolution = await page.request.post(`${origin}/api/v1/public/tables/${setup.locator}/resolve`, { headers: { Origin: origin } });
  expect(resolution.status()).toBe(200);

  await page.goto(`/order/${setup.locator}`);
  await expect(page.getByRole("heading", { name: `โต๊ะ ${setup.displayId}` })).toBeVisible();
  const coffee = page.locator(".guest-order__item").filter({ has: page.getByRole("heading", { name: "ตัวอย่างกาแฟ" }) });
  await coffee.getByRole("button", { name: "เพิ่มรายการ" }).click();
  await page.getByRole("button", { name: "ส่งรายการให้พนักงาน" }).click();
  await expect(page.getByRole("status")).toContainText("ส่งรายการแล้ว");

  const key = crypto.randomUUID();
  const forged = await page.evaluate(async ({ key, itemId }) => {
    const response = await fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId, quantity: 2 }], totalSatang: 1 }),
    });
    return response.status;
  }, { key, itemId: "item-sample-coffee" });
  expect(forged).toBe(422);

  const accepted = await page.evaluate(async ({ key }) => {
    const response = await fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 2 }] }),
    });
    return { status: response.status, body: await response.json() as { id: string; totalSatang: number } };
  }, { key });
  expect(accepted.status).toBe(201);
  expect(accepted.body.totalSatang).toBe(19_000);
  const replay = await page.evaluate(async ({ key }) => {
    const response = await fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 2 }] }),
    });
    return { status: response.status, body: await response.json() as { id: string } };
  }, { key });
  expect(replay.status).toBe(200);
  expect(replay.body.id).toBe(accepted.body.id);
  const conflict = await page.evaluate(async ({ key }) => {
    const response = await fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }] }),
    });
    return response.status;
  }, { key });
  expect(conflict).toBe(409);

  const guest = await browser.newContext();
  try {
    const secondResolution = await guest.request.post(`${origin}/api/v1/public/tables/${setup.locator}/resolve`, { headers: { Origin: origin } });
    expect(secondResolution.status()).toBe(200);
    const shared = await guest.request.get(`${origin}/api/v1/public/dining/current`);
    expect(shared.status()).toBe(200);
    const body = await shared.json() as { totalSatang: number; orders: unknown[] };
    expect(body.totalSatang).toBe(28_500);
    expect(body.orders).toHaveLength(2);
  } finally { await guest.close(); }

  const closed = await page.evaluate(async ({ csrf, sessionId }) => {
    const response = await fetch(`/api/v1/staff/dining-sessions/${sessionId}/close`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ expectedRevision: 1 }),
    });
    return response.status;
  }, { csrf: csrfToken, sessionId: setup.sessionId });
  expect(closed).toBe(409);
  expect((await page.request.get(`${origin}/api/v1/public/dining/current`)).status()).toBe(200);
});
