import { expect, test } from "@playwright/test";

test("guests can edit or cancel only their own eligible submitted orders", async ({ page, browser }) => {
  await page.goto("/menu");
  const setup = await page.evaluate(async () => {
    type Json = Record<string, unknown>;
    const call = async (path: string, method = "GET", body?: Json, headers: Record<string, string> = {}) => {
      const response = await fetch(path, {
        method, credentials: "same-origin",
        headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, body: await response.json().catch(() => ({})) as Json };
    };
    const must = (result: { status: number; body: Json }, expected: number, label: string) => {
      if (result.status !== expected) throw new Error(`${label}: expected ${expected}, got ${result.status}: ${JSON.stringify(result.body)}`);
      return result.body;
    };
    const manager = must(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    const csrf = String(manager.csrfToken);
    const staffHeaders = { "X-CSRF-Token": csrf };
    const foodOps = must(await call("/api/v1/staff/kitchen/operations"), 200, "food station status");
    const beverageOps = must(await call("/api/v1/staff/beverages/operations"), 200, "beverage station status");
    for (const [path, state] of [["kitchen", foodOps], ["beverages", beverageOps]] as const) {
      if (state.paused) must(await call(`/api/v1/staff/${path}/pause`, "PATCH", { expectedRevision: state.revision, paused: false }, staffHeaders), 200, `${path} station resume`);
    }
    const beverageItem = (beverageOps.items as Array<{ id: string; revision: number; soldOut: boolean }>).find((item) => item.id === "item-sample-coffee");
    if (!beverageItem) throw new Error("The synthetic beverage item is not configured.");
    if (beverageItem.soldOut) must(await call(`/api/v1/staff/beverages/items/${beverageItem.id}/availability`, "PATCH",
      { expectedRevision: beverageItem.revision, soldOut: false }, staffHeaders), 200, "restore synthetic beverage");

    const prefix = `U${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = must(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "โซนแก้รายการจำลอง", nameEn: "Synthetic order-change zone", capacity: 4,
    }, staffHeaders), 201, "create zone");
    const tables = [] as Array<{ id: string; qrLocator: string; displayId: string }>;
    for (const tableNumber of [1, 2]) {
      must(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
        tableNumber, capacity: 2, layoutX: 45 + tableNumber * 5, layoutY: 50,
      }, staffHeaders), 201, "create table");
    }
    const layout = must(await call("/api/v1/admin/zones"), 200, "load table QR locators");
    const zones = layout.zones as Array<{ tables: Array<{ id: string; qrLocator: string; displayId: string }> }>;
    for (const table of zones.flatMap((entry) => entry.tables).filter((entry) => entry.displayId.startsWith(`${prefix}-`))) tables.push(table);
    const firstTable = tables.find((table) => table.displayId === `${prefix}-1`);
    const secondTable = tables.find((table) => table.displayId === `${prefix}-2`);
    if (!firstTable || !secondTable) throw new Error("Both synthetic tables were not created.");
    must(await call("/api/v1/staff/dining-sessions", "POST", { partySize: 2, tableIds: [firstTable.id] }, staffHeaders), 201, "open first table session");
    must(await call(`/api/v1/public/tables/${firstTable.qrLocator}/resolve`, "POST"), 200, "resolve guest table session");
    const submit = async (itemId: string) => {
      const result = must(await call("/api/v1/public/orders", "POST", { locale: "th-TH", items: [{ itemId, quantity: 1 }] }, { "Idempotency-Key": crypto.randomUUID() }), 201, "submit synthetic order");
      return String(result.id);
    };
    const foodOrderId = await submit("item-sample-thai-dish");
    const beverageOrderId = await submit("item-sample-coffee");
    must(await call("/api/v1/staff/dining-sessions", "POST", { partySize: 2, tableIds: [secondTable.id] }, staffHeaders), 201, "open second table session");
    return {
      firstLocator: firstTable.qrLocator, secondLocator: secondTable.qrLocator, foodOrderId, beverageOrderId,
    };
  });

  await page.goto(`/order/${setup.firstLocator}`);
  const summary = page.locator(".guest-order__summary");
  await expect(summary.locator(".guest-order__submitted-order")).toHaveCount(2);
  const foodOrder = summary.locator(`.guest-order__submitted-order[data-order-id="${setup.foodOrderId}"]`);
  const beverageOrder = summary.locator(`.guest-order__submitted-order[data-order-id="${setup.beverageOrderId}"]`);
  await expect(foodOrder.getByRole("button", { name: "แก้ไขรายการ" })).toBeVisible();
  await foodOrder.getByRole("button", { name: "แก้ไขรายการ" }).click();
  await foodOrder.getByRole("button", { name: "เพิ่มจำนวน ตัวอย่างจานอาหารไทย" }).click();
  await foodOrder.getByRole("button", { name: "บันทึกการแก้ไข" }).click();

  const replacementOrder = summary.locator(".guest-order__submitted-order").filter({ hasText: "ตัวอย่างจานอาหารไทย" });
  await expect(replacementOrder.getByText("2 × ตัวอย่างจานอาหารไทย")).toBeVisible();
  await expect(foodOrder).toHaveCount(0);
  const replacementOrderId = await replacementOrder.getAttribute("data-order-id");
  expect(replacementOrderId).toBeTruthy();
  expect(replacementOrderId).not.toBe(setup.foodOrderId);

  await beverageOrder.getByRole("button", { name: "ยกเลิกรายการ" }).click();
  await expect(beverageOrder.getByRole("group", { name: "ยืนยันยกเลิกรายการ" })).toBeVisible();
  await beverageOrder.getByRole("button", { name: "ยืนยันยกเลิก" }).click();
  await expect(beverageOrder).toHaveCount(0);
  await expect(summary.locator(".guest-order__submitted-order")).toHaveCount(1);
  const ownSummary = await page.evaluate(async () => await (await fetch("/api/v1/public/dining/current")).json() as {
    orders: Array<{ orderId: string; canChange: boolean; items: Array<{ quantity: number }> }>;
  });
  expect(ownSummary.orders).toHaveLength(1);
  expect(ownSummary.orders[0]!.orderId).toBe(replacementOrderId);
  expect(ownSummary.orders[0]!.canChange).toBe(true);
  expect(ownSummary.orders[0]!.items).toHaveLength(1);
  expect(ownSummary.orders[0]!.items[0]!.quantity).toBe(2);

  const otherContext = await browser.newContext();
  try {
    const otherPage = await otherContext.newPage();
    await otherPage.goto("/menu");
    const origin = new URL(otherPage.url()).origin;
    const resolution = await otherPage.request.post(`${origin}/api/v1/public/tables/${setup.secondLocator}/resolve`, { headers: { Origin: origin } });
    expect(resolution.status()).toBe(200);
    await otherPage.goto(`/order/${setup.secondLocator}`);
    const otherSummary = await otherPage.evaluate(async () => await (await fetch("/api/v1/public/dining/current")).json() as { orders: unknown[]; totalSatang: number });
    expect(otherSummary.orders).toHaveLength(0);
    expect(otherSummary.totalSatang).toBe(0);
    await expect(otherPage.getByRole("button", { name: "แก้ไขรายการ" })).toHaveCount(0);
    await expect(otherPage.getByRole("button", { name: "ยกเลิกรายการ" })).toHaveCount(0);
  } finally { await otherContext.close(); }
});
