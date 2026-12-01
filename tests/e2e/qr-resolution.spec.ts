import { expect, test, type BrowserContext, type Page } from "@playwright/test";

async function login(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-manager" }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  });
}

test("permanent table QR resolves only an occupied session and enforces the device cap", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/menu");
  const manager = await login(page);
  expect(manager.status).toBe(201);
  const prefix = `Q${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const setup = await page.evaluate(async ({ csrf, prefix }) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const zoneResponse = await fetch("/api/v1/admin/zones", { method: "POST", headers, body: JSON.stringify({ prefix, nameTh: "โซนสั่งอาหารจำลอง", nameEn: "Synthetic QR Zone", capacity: 4 }) });
    const zone = await zoneResponse.json() as { id?: string };
    if (!zoneResponse.ok || !zone.id) return { zoneStatus: zoneResponse.status, csrf, tableId: "", locator: "", displayId: "" };
    const tableResponse = await fetch(`/api/v1/admin/zones/${zone.id}/tables`, { method: "POST", headers, body: JSON.stringify({ tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50 }) });
    if (!tableResponse.ok) return { zoneStatus: tableResponse.status, csrf, tableId: "", locator: "", displayId: "" };
    const layout = await (await fetch("/api/v1/admin/zones")).json() as { zones: Array<{ tables: Array<{ id: string; qrLocator: string; displayId: string }> }> };
    const table = layout.zones.flatMap((item) => item.tables).find((item) => item.displayId === `${prefix}-1`);
    return { zoneStatus: 201, csrf, tableId: table?.id ?? "", locator: table?.qrLocator ?? "", displayId: table?.displayId ?? "" };
  }, { csrf: manager.body.csrfToken!, prefix });
  expect(setup.zoneStatus).toBe(201);
  expect(setup.locator).toMatch(/^[a-f0-9]{48}$/);

  const inactive = await page.evaluate(async (locator) => {
    const response = await fetch(`/api/v1/public/tables/${locator}/resolve`, { method: "POST" });
    return response.status;
  }, setup.locator);
  expect(inactive).toBe(404);

  const closedForService = await page.evaluate(async ({ csrf, tableId }) => {
    const response = await fetch(`/api/v1/staff/tables/${tableId}/status`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: 1, nextStatus: "unavailable", reasonCode: "temporary_closure" }),
    });
    return response.status;
  }, { csrf: manager.body.csrfToken!, tableId: setup.tableId });
  expect(closedForService).toBe(200);
  expect(await page.evaluate(async (locator) => (await fetch(`/api/v1/public/tables/${locator}/resolve`, { method: "POST" })).status, setup.locator)).toBe(404);
  const reopened = await page.evaluate(async ({ csrf, tableId }) => {
    const response = await fetch(`/api/v1/staff/tables/${tableId}/status`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: 2, nextStatus: "available", reasonCode: "reopened" }),
    });
    return response.status;
  }, { csrf: manager.body.csrfToken!, tableId: setup.tableId });
  expect(reopened).toBe(200);

  const seated = await page.evaluate(async ({ csrf, tableId }) => {
    const response = await fetch("/api/v1/staff/dining-sessions", {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ partySize: 3, tableIds: [tableId] }),
    });
    return { status: response.status, body: await response.json() as { id?: string } };
  }, { csrf: setup.csrf, tableId: setup.tableId });
  expect(seated.status).toBe(201);
  expect(seated.body.id).toBeTruthy();

  await page.goto(`/order/${setup.locator}`);
  await expect(page.getByRole("heading", { name: `โต๊ะ ${setup.displayId}` })).toBeVisible();
  await expect(page.getByText("นี่คือระบบสาธิตในเครื่อง ไม่ส่งรายการไปยังร้านจริง")).toBeVisible();

  const origin = new URL(page.url()).origin;
  const guests: BrowserContext[] = [];
  try {
    const results = [];
    for (let index = 0; index < 19; index++) {
      const guest = await browser.newContext();
      guests.push(guest);
      results.push(await guest.request.post(`${origin}/api/v1/public/tables/${setup.locator}/resolve`, { headers: { Origin: origin } }));
    }
    expect(results.map((response) => response.status()).every((status) => status === 200)).toBe(true);
    expect((await guests[0]!.request.post(`${origin}/api/v1/public/tables/${setup.locator}/resolve`, { headers: { Origin: origin } })).status()).toBe(200);
    const overflow = await browser.newContext();
    guests.push(overflow);
    const limited = await overflow.request.post(`${origin}/api/v1/public/tables/${setup.locator}/resolve`, { headers: { Origin: origin } });
    expect(limited.status()).toBe(429);
    const closed = await page.evaluate(async ({ csrf, sessionId }) => {
      const response = await fetch(`/api/v1/staff/dining-sessions/${sessionId}/close`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ expectedRevision: 1 }),
      });
      return response.status;
    }, { csrf: setup.csrf, sessionId: seated.body.id! });
    expect(closed).toBe(200);
    expect((await guests[0]!.request.post(`${origin}/api/v1/public/tables/${setup.locator}/resolve`, { headers: { Origin: origin } })).status()).toBe(404);
  } finally {
    await Promise.all(guests.map((guest) => guest.close()));
  }
});
