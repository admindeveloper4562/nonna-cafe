import { expect, test } from "@playwright/test";

test("BillingDesk custom and item splits conserve a synthetic bill", async ({ page }) => {
  await page.goto("/staff/");
  const billSeed = await page.evaluate(async () => {
    type Json = Record<string, unknown>;
    const call = async (path: string, method = "GET", body?: Json, csrf?: string, key?: string) => {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (body) headers["Content-Type"] = "application/json";
      if (csrf) headers["X-CSRF-Token"] = csrf;
      if (key) headers["Idempotency-Key"] = key;
      const response = await fetch(path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, body: await response.json().catch(() => ({})) as Json };
    };
    const requireStatus = (response: { status: number; body: Json }, expected: number, label: string) => {
      if (response.status !== expected) throw new Error(`${label}: expected ${expected}, received ${response.status}: ${JSON.stringify(response.body)}`);
      return response.body;
    };

    const manager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    let csrf = String(manager.csrfToken);
    const prefix = `S${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "โซนแบ่งยอดจำลอง", nameEn: "Synthetic split zone", capacity: 4,
    }, csrf), 201, "create zone");
    const table = requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50,
    }, csrf), 201, "create table");
    const session = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", {
      partySize: 2, tableIds: [table.id],
    }, csrf), 201, "seat synthetic guests");
    requireStatus(await call(`/api/v1/public/tables/${String(table.qrLocator)}/resolve`, "POST"), 200, "resolve occupied table QR");
    const order = requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [
        { itemId: "item-sample-thai-dish", quantity: 1 },
        { itemId: "item-sample-coffee", quantity: 1 },
      ],
    }, undefined, crypto.randomUUID()), 201, "submit synthetic order");

    const cook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
    const kitchen = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read kitchen queue");
    const food = (kitchen.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!food) throw new Error("The synthetic food item was not routed to the kitchen.");
    requireStatus(await call(`/api/v1/staff/kitchen/items/${food.id}/transition`, "POST", {
      expectedRevision: food.revision, action: "accept",
    }, String(cook.csrfToken)), 200, "accept food item");

    const staff = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "beverage staff login");
    const beverages = requireStatus(await call("/api/v1/staff/beverages/orders"), 200, "read beverage queue");
    const beverage = (beverages.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!beverage) throw new Error("The synthetic beverage item was not routed to the beverage queue.");
    requireStatus(await call(`/api/v1/staff/beverages/items/${beverage.id}/transition`, "POST", {
      expectedRevision: beverage.revision, action: "accept",
    }, String(staff.csrfToken)), 200, "accept beverage item");

    const readyManager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login before bill");
    csrf = String(readyManager.csrfToken);
    const bill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, csrf, crypto.randomUUID()), 201, "request bill");
    const detail = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read synthetic bill");
    const layout = requireStatus(await call("/api/v1/admin/zones"), 200, "read synthetic table label");
    const tableRecord = (layout.zones as Array<{ tables: Array<{ id: string; displayId: string }> }>).flatMap((entry) => entry.tables)
      .find((entry) => entry.id === table.id);
    if (!tableRecord) throw new Error("The synthetic table label could not be resolved.");
    const detailBill = detail.bill as { totalSatang: number };
    return {
      billId: String(bill.billId), displayId: tableRecord.displayId, totalSatang: detailBill.totalSatang,
      lines: detail.lines as Array<{ id: string; name: string; quantity: number; unitPriceSatang: number; totalSatang: number }>,
    };
  });

  expect(billSeed.totalSatang).toBeGreaterThan(10_000);
  expect(billSeed.lines).toHaveLength(2);

  await page.goto("/staff/");
  await page.getByRole("button", { name: "ใบแจ้งยอด" }).click();
  await expect(page.getByRole("heading", { name: "ใบแจ้งยอดและการชำระเงิน" })).toBeVisible();
  await page.locator(".staff-billing__session").filter({ hasText: billSeed.displayId }).click();
  await expect(page.locator(".staff-billing__line")).toHaveCount(2);

  const readBill = async () => page.evaluate(async (billId) => {
    const response = await fetch(`/api/v1/staff/billing/${encodeURIComponent(billId)}`, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Read bill failed with status ${response.status}.`);
    return await response.json() as { bill: { totalSatang: number }; portions: Array<{ amountSatang: number }> };
  }, billSeed.billId);
  const portionSection = page.locator(".staff-billing__items").filter({ has: page.getByRole("heading", { name: "ส่วนแบ่งยอด" }) });
  const formatMoney = (satang: number) => new Intl.NumberFormat("th-TH", {
    style: "currency", currency: "THB", minimumFractionDigits: 2,
  }).format(satang / 100);
  const expectVisiblePortions = async (amounts: number[]) => {
    await expect(portionSection.locator("p")).toHaveText(amounts.map((amount, index) =>
      `ส่วนที่ ${index + 1}: ${formatMoney(amount)} · คงเหลือ ${formatMoney(amount)}`));
  };

  const customFirstSatang = 10_000;
  const customSecondSatang = billSeed.totalSatang - customFirstSatang;
  const asBaht = (satang: number) => `${Math.floor(satang / 100)}.${String(satang % 100).padStart(2, "0")}`;
  await page.getByLabel("รูปแบบการแบ่ง").selectOption("custom");
  await page.getByLabel("ยอดต่อส่วน (บาท คั่นด้วย ,)").fill(`${asBaht(customFirstSatang)}, ${asBaht(customSecondSatang)}`);
  await page.getByRole("button", { name: "บันทึกการแบ่งยอด" }).click();
  await expect(page.getByRole("heading", { name: "ส่วนแบ่งยอด" })).toBeVisible();

  const customBill = await readBill();
  const customAmounts = customBill.portions.map((portion) => portion.amountSatang);
  expect(customAmounts).toEqual([customFirstSatang, customSecondSatang]);
  expect(customAmounts.reduce((sum, amount) => sum + amount, 0)).toBe(billSeed.totalSatang);
  await expectVisiblePortions(customAmounts);

  await page.getByLabel("รูปแบบการแบ่ง").selectOption("items");
  await page.getByRole("spinbutton", { name: `จำนวน ${billSeed.lines[0]!.name} ในส่วนที่ 1` }).fill("0");
  await page.getByRole("spinbutton", { name: `จำนวน ${billSeed.lines[1]!.name} ในส่วนที่ 1` }).fill(String(billSeed.lines[1]!.quantity));
  await page.getByRole("button", { name: "บันทึกการแบ่งยอด" }).click();

  const itemBill = await readBill();
  const itemAmounts = itemBill.portions.map((portion) => portion.amountSatang);
  const expectedItemAmounts = [
    billSeed.lines[1]!.unitPriceSatang * billSeed.lines[1]!.quantity,
    billSeed.lines[0]!.unitPriceSatang * billSeed.lines[0]!.quantity,
  ];
  expect(itemAmounts).toEqual(expectedItemAmounts);
  expect(itemAmounts.reduce((sum, amount) => sum + amount, 0)).toBe(billSeed.totalSatang);
  await expectVisiblePortions(itemAmounts);
});
