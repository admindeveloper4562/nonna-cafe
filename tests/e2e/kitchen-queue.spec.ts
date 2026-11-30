import { expect, test, type Page } from "@playwright/test";

async function createSession(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

test("food orders move through the authorized kitchen queue with an audited revision", async ({ page }) => {
  await page.goto("/menu");
  const manager = await createSession(page, "dev-manager");
  expect(manager.status).toBe(201);
  const prefix = `K${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const setup = await page.evaluate(async ({ csrf, prefix }) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const zoneResponse = await fetch("/api/v1/admin/zones", { method: "POST", headers, body: JSON.stringify({ prefix, nameTh: "โซนครัวจำลอง", nameEn: "Synthetic kitchen zone", capacity: 4 }) });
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
  }, { csrf: manager.body.csrfToken!, prefix });
  expect(setup.status).toBe(201);
  const origin = new URL(page.url()).origin;
  expect((await page.request.post(`${origin}/api/v1/public/tables/${setup.locator}/resolve`, { headers: { Origin: origin } })).status()).toBe(200);
  const orders = await page.evaluate(async () => Promise.all(["item-sample-thai-dish", "item-sample-coffee"].map(async (itemId) => {
    const response = await fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId, quantity: 1 }] }),
    });
    return response.status;
  })));
  expect(orders).toEqual([201, 201]);
  const prematureClose = await page.evaluate(async ({ csrf, sessionId }) => (await fetch(`/api/v1/staff/dining-sessions/${sessionId}/close`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ expectedRevision: 1 }),
  })).status, { csrf: manager.body.csrfToken!, sessionId: setup.sessionId });
  expect(prematureClose).toBe(409);

  const staffLogin = await createSession(page, "dev-cook");
  expect(staffLogin.status).toBe(201);
  await page.goto("/staff/");
  await expect(page.getByRole("heading", { name: "รายการสำรองที่นั่ง" })).toBeVisible();
  await page.getByRole("button", { name: "คิวครัวอาหาร" }).click();
  const food = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayId }).filter({ has: page.getByRole("heading", { name: "ตัวอย่างจานอาหารไทย" }) });
  await expect(food).toBeVisible();
  await food.getByRole("button", { name: "รับรายการ" }).click();
  await expect(food.getByText("รับเข้าคิวแล้ว")).toBeVisible();
  await food.getByRole("button", { name: "เริ่มเตรียม" }).click();
  await expect(food.getByText("กำลังเตรียม")).toBeVisible();
  await food.getByRole("button", { name: "อาหารพร้อม" }).click();
  await expect(food.getByText("พร้อมส่ง")).toBeVisible();

  const receptionistLogin = await createSession(page, "dev-staff");
  expect(receptionistLogin.status).toBe(201);
  await page.goto("/staff/");
  expect(await page.evaluate(async () => (await fetch("/api/v1/staff/kitchen/orders")).status)).toBe(403);
  const receptionistCapabilities = await page.evaluate(async () => ((await (await fetch("/api/v1/auth/session")).json()) as { capabilities: string[] }).capabilities);
  expect(receptionistCapabilities).toContain("beverage:write");
  expect(receptionistCapabilities).not.toContain("menu:write");
  expect(receptionistCapabilities.some((capability) => /^(?:bill|billing|payment|payments|finance):/.test(capability))).toBe(false);
  const menuWrite = await page.evaluate(async (csrf) => (await fetch("/api/v1/admin/menu/items", {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: "{}",
  })).status, receptionistLogin.body.csrfToken!);
  expect(menuWrite).toBe(403);
  await page.getByRole("button", { name: "คิวเครื่องดื่ม" }).click();
  const beverage = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayId }).filter({ has: page.getByRole("heading", { name: "ตัวอย่างกาแฟ" }) });
  await expect(beverage).toBeVisible();
  await beverage.getByRole("button", { name: "รับรายการ" }).click();
  await beverage.getByRole("button", { name: "เริ่มเตรียม" }).click();
  await beverage.getByRole("button", { name: "เครื่องดื่มพร้อม" }).click();
  await beverage.getByRole("button", { name: "ส่งมอบเครื่องดื่ม" }).click();
  await expect(page.getByRole("status")).toContainText("บันทึกสถานะครัวแล้ว");

  const forbidden = await page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-marketing" }),
    });
    if (!response.ok) return response.status;
    return (await fetch("/api/v1/staff/kitchen/orders")).status;
  });
  expect(forbidden).toBe(403);
});
