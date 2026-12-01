import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

test("food carrier receives ready-food alerts and records partial pickup/delivery with employee-scoped access", async ({ page, browser }) => {
  await page.goto("/menu");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const prefix = `F${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const setup = await page.evaluate(async ({ csrf, prefix }) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const zoneResponse = await fetch("/api/v1/admin/zones", { method: "POST", headers, body: JSON.stringify({ prefix, nameTh: "โซนส่งอาหารจำลอง", nameEn: "Synthetic fulfillment zone", capacity: 4 }) });
    const zone = await zoneResponse.json() as { id?: string };
    if (!zoneResponse.ok || !zone.id) return { status: zoneResponse.status, locator: "", displayIds: [] as string[] };
    const tableResponses = await Promise.all([1, 2].map((tableNumber) => fetch(`/api/v1/admin/zones/${zone.id}/tables`, {
      method: "POST", headers, body: JSON.stringify({ tableNumber, capacity: 4, layoutX: 50, layoutY: 50 }),
    })));
    const failedTable = tableResponses.find((response) => !response.ok);
    if (failedTable) return { status: failedTable.status, locator: "", displayIds: [] as string[] };
    const layout = await (await fetch("/api/v1/admin/zones")).json() as { zones: Array<{ tables: Array<{ id: string; qrLocator: string; displayId: string }> }> };
    const tables = [`${prefix}-1`, `${prefix}-2`].map((displayId) => layout.zones.flatMap((item) => item.tables).find((item) => item.displayId === displayId));
    if (tables.some((table) => !table)) return { status: 500, locator: "", displayIds: [] as string[] };
    const compatibility = await fetch("/api/v1/admin/table-compatibility", {
      method: "POST", headers, body: JSON.stringify({ tableId: tables[0]!.id, compatibleTableId: tables[1]!.id }),
    });
    if (!compatibility.ok) return { status: compatibility.status, locator: "", displayIds: [] as string[] };
    const session = await fetch("/api/v1/staff/dining-sessions", { method: "POST", headers, body: JSON.stringify({ partySize: 2, tableIds: tables.map((table) => table!.id) }) });
    return { status: session.status, locator: tables[0]!.qrLocator, displayIds: tables.map((table) => table!.displayId) };
  }, { csrf: manager.body.csrfToken!, prefix });
  expect(setup.status).toBe(201);
  const origin = new URL(page.url()).origin;
  expect((await page.request.post(`${origin}/api/v1/public/tables/${setup.locator}/resolve`, { headers: { Origin: origin } })).status()).toBe(200);
  const order = await page.evaluate(async () => {
    const response = await fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 2, specialInstructions: "ไม่เผ็ด แยกน้ำจิ้ม", takeaway: true }] }),
    });
    return response.status;
  });
  expect(order).toBe(201);

  const carrierContext = await browser.newContext();
  const carrierPage = await carrierContext.newPage();
  try {
    await carrierPage.goto(`${origin}/menu`);
    expect((await login(carrierPage, "dev-carrier")).status).toBe(201);
    await carrierPage.goto(`${origin}/staff/`);
    const initialQueue = carrierPage.waitForResponse((response) => response.url().endsWith("/api/v1/staff/fulfillment/orders"));
    await carrierPage.getByRole("button", { name: "คิวนำส่งอาหาร" }).click();
    expect((await initialQueue).status()).toBe(200);
    const carrierCard = carrierPage.locator(".staff-kitchen__card")
      .filter({ hasText: setup.displayIds[0]! }).filter({ hasText: setup.displayIds[1]! })
      .filter({ has: carrierPage.getByRole("heading", { name: "ตัวอย่างจานอาหารไทย" }) });
    await expect(carrierCard).toHaveCount(0);
    await expect(carrierPage.getByText("กำลังโหลดคิว…")).toHaveCount(0);

    expect((await login(page, "dev-cook")).status).toBe(201);
    await page.goto("/staff/");
    expect(await page.evaluate(async () => (await fetch("/api/v1/staff/fulfillment/orders")).status)).toBe(403);
    await page.getByRole("button", { name: "คิวครัวอาหาร" }).click();
    const food = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayIds[0]! }).filter({ hasText: setup.displayIds[1]! })
      .filter({ has: page.getByRole("heading", { name: "ตัวอย่างจานอาหารไทย" }) });
    await expect(food).toBeVisible();
    await food.getByRole("button", { name: "รับรายการ" }).click();
    await food.getByRole("button", { name: "เริ่มเตรียม" }).click();
    await food.getByRole("button", { name: "อาหารพร้อม" }).click();

    await expect(carrierPage.getByRole("status").filter({ hasText: "มีอาหารพร้อมนำส่ง" })).toBeVisible({ timeout: 15_000 });
    await expect(carrierCard).toBeVisible();
    await carrierPage.reload();
    await carrierPage.getByRole("button", { name: "คิวนำส่งอาหาร" }).click();
    await expect(carrierCard).toBeVisible();
    const carrierQueue = await carrierPage.evaluate(async () => (await fetch("/api/v1/staff/fulfillment/orders")).json()) as {
      items: Array<Record<string, unknown>>;
    };
    const projectedItem = carrierQueue.items.find((item) => item["itemName"] === "ตัวอย่างจานอาหารไทย"
      && setup.displayIds.every((id) => String(item["tableDisplay"]).includes(id)));
    if (!projectedItem) throw new Error("The carrier API omitted the ready combined-table item.");
    expect(Object.keys(projectedItem).sort()).toEqual([
      "createdAt", "deliveredQuantity", "id", "itemName", "optionChoices", "pickedUpQuantity", "quantity",
      "revision", "specialInstructions", "status", "tableDisplay", "takeaway", "zoneNames",
    ].sort());
    await expect(carrierCard).toContainText("ไม่เผ็ด แยกน้ำจิ้ม");
    await expect(carrierCard).toContainText("นำกลับ");
  } finally {
    await carrierContext.close();
  }

  expect((await login(page, "dev-staff")).status).toBe(201);
  const denied = await page.evaluate(async () => { const response = await fetch("/api/v1/staff/fulfillment/orders"); return { status: response.status, body: await response.text() }; });
  expect(denied.status, denied.body).toBe(403);
  expect(await page.evaluate(async () => (await fetch("/api/v1/staff/kitchen/orders")).status)).toBe(403);

  const carrier = await login(page, "dev-carrier");
  expect(carrier.status).toBe(201);
  await page.goto("/staff/");
  await page.getByRole("button", { name: "คิวนำส่งอาหาร" }).click();
  const delivery = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayIds[0]! }).filter({ hasText: setup.displayIds[1]! })
    .filter({ has: page.getByRole("heading", { name: "ตัวอย่างจานอาหารไทย" }) });
  await expect(delivery).toBeVisible();
  await expect(delivery).toContainText(setup.displayIds[0]!);
  await expect(delivery).toContainText(setup.displayIds[1]!);
  await expect(delivery).toContainText("0/2");
  await expect(delivery.getByText(/@/)).toHaveCount(0);
  await delivery.getByRole("button", { name: "บันทึกปัญหา" }).click();
  await expect(delivery).toBeVisible();
  await expect(page.getByRole("status")).toContainText("บันทึกรายงานปัญหาแล้ว");

  const stale = await page.evaluate(async ({ item, csrf }) => {
    const response = await fetch(`/api/v1/staff/fulfillment/items/${item}/action`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: 0, action: "pickup", quantity: 1 }),
    });
    return response.status;
  }, { item: await delivery.getAttribute("data-item-id"), csrf: carrier.body.csrfToken! });
  expect(stale).toBe(409);

  const quantity = delivery.getByRole("spinbutton", { name: "จำนวน ตัวอย่างจานอาหารไทย" });
  await quantity.fill("1");
  await delivery.getByRole("button", { name: "รับจากครัว" }).click();
  await expect(delivery).toContainText("รับจากครัว 1/2");
  await delivery.getByRole("button", { name: "ยืนยันส่งถึงโต๊ะ" }).click();
  await expect(delivery).toContainText("ส่งแล้ว 1/2");
  await quantity.fill("1");
  await delivery.getByRole("button", { name: "รับจากครัว" }).click();
  await delivery.getByRole("button", { name: "ยืนยันส่งถึงโต๊ะ" }).click();
  await expect(delivery).toHaveCount(0);
});
