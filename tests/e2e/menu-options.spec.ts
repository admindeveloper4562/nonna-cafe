import { expect, test } from "@playwright/test";

test("published menu options remain server-priced in guest, kitchen, and billing records", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/menu");
  const setup = await page.evaluate(async () => {
    type Json = Record<string, unknown>;
    const call = async (path: string, method = "GET", body?: Json, csrf?: string, key?: string) => {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (body) headers["Content-Type"] = "application/json";
      if (csrf) headers["X-CSRF-Token"] = csrf;
      if (key) headers["Idempotency-Key"] = key;
      const response = await fetch(path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, body: await response.json().catch(() => ({})) as Json };
    };
    const requireStatus = (result: { status: number; body: Json }, expected: number, label: string) => {
      if (result.status !== expected) throw new Error(`${label}: expected ${expected}, got ${result.status}: ${JSON.stringify(result.body)}`);
      return result.body;
    };
    const owner = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-owner" }), 201, "owner login");
    const csrf = String(owner.csrfToken);
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const itemNameTh = `รายการสังเคราะห์ ${suffix} พร้อมตัวเลือก`;
    const item = requireStatus(await call("/api/v1/admin/menu/items", "POST", {
      slug: `option-${suffix}`, categoryId: "cat-thai-food", price: "100.00", preparationStation: "food",
      available: true, soldOut: false, imageId: null,
      optionChoices: [{ id: "synthetic-extra", nameTh: "ตัวเลือกสังเคราะห์", nameEn: "Synthetic option", addPriceSatang: 1525 }],
      translations: [
        { locale: "th-TH", name: itemNameTh, description: "ข้อมูลสังเคราะห์", allergenNote: null },
        { locale: "en", name: "Synthetic option test item", description: "Synthetic data", allergenNote: null },
      ],
    }, csrf), 201, "create menu draft");
    for (const action of ["review", "approve", "publish"]) {
      requireStatus(await call(`/api/v1/admin/menu/items/${String(item.id)}/${action}`, "POST", { expectedRevision: 1 }, csrf), 200, `menu ${action}`);
    }
    const prefix = `X${suffix.slice(0, 5).toUpperCase()}`;
    const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "โซนตัวเลือกจำลอง", nameEn: "Synthetic options zone", capacity: 4,
    }, csrf), 201, "create zone");
    requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50,
    }, csrf), 201, "create table");
    const layout = await call("/api/v1/admin/zones");
    const table = (layout.body.zones as Array<{ tables: Array<{ id: string; qrLocator: string; displayId: string }> }>)
      .flatMap((currentZone) => currentZone.tables).find((candidate) => candidate.displayId === `${prefix}-1`);
    if (!table) throw new Error("Created synthetic table was not returned by the layout.");
    const session = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", {
      partySize: 2, tableIds: [table.id],
    }, csrf), 201, "seat synthetic guests");
    requireStatus(await call(`/api/v1/public/tables/${String(table.qrLocator)}/resolve`, "POST"), 200, "resolve occupied table");
    return { itemId: String(item.id), itemNameTh, locator: String(table.qrLocator), displayId: String(table.displayId), sessionId: String(session.id) };
  });

  await page.goto(`/order/${setup.locator}`);
  await expect(page.getByRole("heading", { name: `โต๊ะ ${setup.displayId}` })).toBeVisible();
  const item = page.locator(".guest-order__item").filter({ has: page.getByRole("heading", { name: setup.itemNameTh }) });
  await item.getByRole("button", { name: "เพิ่มรายการ" }).click();
  await item.getByRole("checkbox", { name: /ตัวเลือกสังเคราะห์/ }).check();
  await item.getByRole("button", { name: /เพิ่มจำนวน/ }).click();
  await expect(page.locator(".guest-order__checkout")).toContainText("230.50");
  await page.getByRole("button", { name: "ส่งรายการให้พนักงาน" }).click();
  await expect(page.getByRole("status")).toContainText("230.50");
  const orderId = await page.locator(".guest-order__submitted-order").getAttribute("data-order-id");
  expect(orderId).toBeTruthy();
  await expect(page.locator(".guest-order__submitted-order li")).toContainText("ตัวเลือกสังเคราะห์");

  const invalidChoice = await page.evaluate(async ({ itemId }) => {
    const response = await fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId, quantity: 1, optionChoiceIds: ["not-published"] }] }),
    });
    return response.status;
  }, { itemId: setup.itemId });
  expect(invalidChoice).toBe(422);

  const kitchen = await page.evaluate(async ({ orderId }) => {
    const login = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-cook" }),
    });
    const cook = await login.json() as { csrfToken: string };
    const queue = await fetch("/api/v1/staff/kitchen/orders").then((response) => response.json()) as {
      items: Array<{ id: string; orderId: string; revision: number; optionChoices: Array<{ id: string; name: string }> }>;
    };
    const line = queue.items.find((candidate) => candidate.orderId === orderId);
    if (!line) throw new Error("The option order was not routed to the kitchen.");
    const response = await fetch(`/api/v1/staff/kitchen/items/${line.id}/transition`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": cook.csrfToken },
      body: JSON.stringify({ expectedRevision: line.revision, action: "accept" }),
    });
    return { status: response.status, optionChoices: line.optionChoices };
  }, { orderId: orderId! });
  expect(kitchen.status).toBe(200);
  expect(kitchen.optionChoices).toEqual([{ id: "synthetic-extra", name: "ตัวเลือกสังเคราะห์", addPriceSatang: 1525 }]);

  const bill = await page.evaluate(async ({ sessionId }) => {
    const login = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-owner" }),
    });
    const owner = await login.json() as { csrfToken: string };
    const response = await fetch(`/api/v1/staff/billing/sessions/${sessionId}/request`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": owner.csrfToken, "Idempotency-Key": crypto.randomUUID() }, body: "{}",
    });
    const result = await response.json() as { billId: string };
    if (!response.ok) throw new Error(`Request bill failed (${response.status}): ${JSON.stringify(result)}`);
    const detailResponse = await fetch(`/api/v1/staff/billing/${result.billId}`);
    return { status: detailResponse.status, detail: await detailResponse.json() as {
      bill: { subtotalSatang: number; totalSatang: number };
      lines: Array<{ quantity: number; unitPriceSatang: number; totalSatang: number; optionChoices: Array<{ id: string; addPriceSatang: number }> }>;
    } };
  }, { sessionId: setup.sessionId });
  expect(bill.status).toBe(200);
  expect(bill.detail.bill).toMatchObject({ subtotalSatang: 23050, totalSatang: 23050 });
  expect(bill.detail.lines).toHaveLength(1);
  expect(bill.detail.lines[0]).toMatchObject({
    quantity: 2, unitPriceSatang: 11525, totalSatang: 23050,
    optionChoices: [{ id: "synthetic-extra", name: "ตัวเลือกสังเคราะห์", addPriceSatang: 1525 }],
  });
});
