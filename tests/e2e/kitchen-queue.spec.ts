import { expect, test, type Page } from "@playwright/test";

async function createSession(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

async function submitOrder(page: Page, itemId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId: id, quantity: 1 }] }),
    });
    return response.status;
  }, itemId);
}

async function normalizeStationControls(page: Page, csrf: string) {
  return page.evaluate(async (token) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": token };
    const foodResponse = await fetch("/api/v1/staff/kitchen/operations", { headers: { Accept: "application/json" } });
    const beverageResponse = await fetch("/api/v1/staff/beverages/operations", { headers: { Accept: "application/json" } });
    if (!foodResponse.ok || !beverageResponse.ok) return false;
    const food = await foodResponse.json() as { paused: boolean; revision: number };
    const beverage = await beverageResponse.json() as { items: Array<{ id: string; soldOut: boolean; revision: number }> };
    if (food.paused && !(await fetch("/api/v1/staff/kitchen/pause", {
      method: "PATCH", headers, body: JSON.stringify({ expectedRevision: food.revision, paused: false }),
    })).ok) return false;
    const coffee = beverage.items.find((item) => item.id === "item-sample-coffee");
    if (!coffee) return false;
    if (coffee.soldOut && !(await fetch(`/api/v1/staff/beverages/items/${coffee.id}/availability`, {
      method: "PATCH", headers, body: JSON.stringify({ expectedRevision: coffee.revision, soldOut: false }),
    })).ok) return false;
    return true;
  }, csrf);
}

test("food orders move through the authorized kitchen queue with an audited revision", async ({ page }) => {
  await page.goto("/menu");
  const manager = await createSession(page, "dev-manager");
  expect(manager.status).toBe(201);
  expect(await normalizeStationControls(page, manager.body.csrfToken!)).toBe(true);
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
  const orders = await page.evaluate(async () => Promise.all([
    fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ locale: "th-TH", items: [
        { itemId: "item-sample-thai-dish", quantity: 1 }, { itemId: "item-sample-isaan-dish", quantity: 1 },
      ] }),
    }).then((response) => response.status),
    fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }] }),
    }).then((response) => response.status),
  ]));
  expect(orders).toEqual([201, 201]);
  const prematureClose = await page.evaluate(async ({ csrf, sessionId }) => (await fetch(`/api/v1/staff/dining-sessions/${sessionId}/close`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ expectedRevision: 1 }),
  })).status, { csrf: manager.body.csrfToken!, sessionId: setup.sessionId });
  expect(prematureClose).toBe(409);

  const staffLogin = await createSession(page, "dev-cook");
  expect(staffLogin.status).toBe(201);
  await page.goto("/staff/");
  await expect(page.getByRole("heading", { name: "คิวครัวอาหาร" })).toBeVisible();
  const food = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayId }).filter({ has: page.getByRole("heading", { name: "ตัวอย่างจานอาหารไทย" }) });
  const secondFood = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayId }).filter({ has: page.getByRole("heading", { name: "ตัวอย่างจานอาหารอีสาน" }) });
  const guestCourseLeaksPreparationStatus = () => page.evaluate(async () => {
    const response = await fetch("/api/v1/public/dining/current");
    const body = await response.json() as { orders: Array<{ items: Array<{ name: string }> } & Record<string, unknown>> };
    const course = body.orders.find((order) => order.items.some((item) => item.name === "ตัวอย่างจานอาหารไทย")
      && order.items.some((item) => item.name === "ตัวอย่างจานอาหารอีสาน"));
    return Boolean(course && Object.prototype.hasOwnProperty.call(course, "status"));
  });
  await expect(food).toBeVisible();
  await expect(secondFood).toBeVisible();
  await food.getByRole("button", { name: "รับรายการ" }).click();
  await expect(food.getByText("รับเข้าคิวแล้ว")).toBeVisible();
  await expect(secondFood.getByText("รับคำสั่งใหม่")).toBeVisible();
  await food.getByRole("button", { name: "รายงานล่าช้าหรือปัญหา" }).click();
  await page.getByLabel("ประเภทปัญหา").selectOption("delay");
  await page.getByRole("button", { name: "ส่งรายงานให้ผู้จัดการ" }).click();
  await expect(page.getByRole("status")).toContainText("ส่งรายงานให้ผู้จัดการแล้ว");
  await expect(food).toHaveAttribute("data-delay-reported", "true");
  expect(await page.evaluate(async () => (await fetch("/api/v1/admin/kitchen/issues")).status)).toBe(403);

  const cookControlDenials = await page.evaluate(async ({ csrf }) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const pause = await fetch("/api/v1/staff/kitchen/pause", { method: "PATCH", headers, body: JSON.stringify({ expectedRevision: 0, paused: true }) });
    const availability = await fetch("/api/v1/staff/beverages/items/item-sample-coffee/availability", { method: "PATCH", headers, body: JSON.stringify({ expectedRevision: 0, soldOut: true }) });
    return [pause.status, availability.status];
  }, { csrf: staffLogin.body.csrfToken! });
  expect(cookControlDenials).toEqual([403, 403]);

  const managerControlLogin = await createSession(page, "dev-manager");
  expect(managerControlLogin.status).toBe(201);
  await page.goto("/staff/");
  await page.getByRole("button", { name: "คิวครัวอาหาร" }).click();
  const pendingIssue = page.locator(".staff-kitchen__issues li").filter({ hasText: "ตัวอย่างจานอาหารไทย" });
  await expect(pendingIssue).toBeVisible();
  await pendingIssue.getByRole("button", { name: "รับทราบแล้ว" }).click();
  await expect(page.getByRole("status")).toContainText("รับทราบรายงานครัวแล้ว");
  await expect(pendingIssue).toHaveCount(0);
  await expect(food).toHaveAttribute("data-delay-reported", "false");
  const pauseButton = page.getByRole("button", { name: "พักรับออเดอร์ใหม่" });
  await expect(pauseButton).toBeVisible();
  await pauseButton.click();
  await expect(page.getByText("พักรับออเดอร์ใหม่ · รายการที่รับแล้วในคิวยังคงดำเนินต่อได้")).toBeVisible();
  await expect(page.getByRole("button", { name: "เปิดรับออเดอร์ใหม่" })).toBeVisible();
  const pausedMenu = await page.request.get("/api/v1/public/menu?locale=th-TH").then((response) => response.json()) as { items: Array<{ id: string; available: boolean }> };
  expect(pausedMenu.items.find((item) => item.id === "item-sample-thai-dish")?.available).toBe(false);
  expect(await submitOrder(page, "item-sample-thai-dish")).toBe(422);

  const cookResume = await createSession(page, "dev-cook");
  expect(cookResume.status).toBe(201);
  await page.goto("/staff/");
  await page.getByRole("button", { name: "คิวครัวอาหาร" }).click();
  const pausedFood = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayId }).filter({ has: page.getByRole("heading", { name: "ตัวอย่างจานอาหารไทย" }) });
  await expect(pausedFood.getByText("รับเข้าคิวแล้ว")).toBeVisible();
  await expect(page.getByRole("button", { name: "เปิดรับออเดอร์ใหม่" })).toHaveCount(0);
  await pausedFood.getByRole("button", { name: "เริ่มเตรียม" }).click();
  await expect(pausedFood.getByText("กำลังเตรียม")).toBeVisible();
  await pausedFood.getByRole("button", { name: "อาหารพร้อม" }).click();
  await expect(pausedFood.getByText("พร้อมส่ง")).toBeVisible();
  expect(await guestCourseLeaksPreparationStatus()).toBe(false);
  await secondFood.getByRole("button", { name: "รับรายการ" }).click();
  await secondFood.getByRole("button", { name: "เริ่มเตรียม" }).click();
  await secondFood.getByRole("button", { name: "อาหารพร้อม" }).click();
  expect(await guestCourseLeaksPreparationStatus()).toBe(false);

  const resumeLogin = await createSession(page, "dev-manager");
  expect(resumeLogin.status).toBe(201);
  await page.goto("/staff/");
  await page.getByRole("button", { name: "คิวครัวอาหาร" }).click();
  await page.getByRole("button", { name: "เปิดรับออเดอร์ใหม่" }).click();
  await expect(page.getByRole("status")).toContainText("เปิดรับออเดอร์ใหม่แล้ว");
  expect(await submitOrder(page, "item-sample-thai-dish")).toBe(201);

  const rejectionLogin = await createSession(page, "dev-cook");
  expect(rejectionLogin.status).toBe(201);
  await page.goto("/staff/");
  await page.getByRole("button", { name: "คิวครัวอาหาร" }).click();
  const rejectedFood = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayId })
    .filter({ has: page.getByRole("heading", { name: "ตัวอย่างจานอาหารไทย" }) })
    .filter({ has: page.getByRole("button", { name: "รับรายการ" }) });
  await expect(rejectedFood).toHaveCount(1);
  await rejectedFood.getByRole("button", { name: "ปฏิเสธรายการ" }).click();
  await rejectedFood.getByLabel("เหตุผลที่ปฏิเสธ").fill("เตรียมวัตถุดิบจำลองไม่พร้อม");
  await rejectedFood.getByRole("button", { name: "ยืนยันปฏิเสธ" }).click();
  await expect(page.getByRole("status")).toContainText("บันทึกสถานะครัวแล้ว");
  await expect(rejectedFood).toHaveCount(0);

  const receptionistLogin = await createSession(page, "dev-staff");
  expect(receptionistLogin.status).toBe(201);
  await page.goto("/staff/");
  expect(await page.evaluate(async () => (await fetch("/api/v1/staff/kitchen/orders")).status)).toBe(403);
  const receptionistCapabilities = await page.evaluate(async () => ((await (await fetch("/api/v1/auth/session")).json()) as { capabilities: string[] }).capabilities);
  expect(receptionistCapabilities).toContain("beverage:write");
  expect(receptionistCapabilities).not.toContain("menu:write");
  expect(receptionistCapabilities).toContain("billing:read");
  expect(receptionistCapabilities).toContain("billing:request");
  expect(receptionistCapabilities).toContain("payments:submit");
  expect(receptionistCapabilities).toContain("vouchers:redeem");
  expect(receptionistCapabilities).not.toContain("billing:write");
  const menuWrite = await page.evaluate(async (csrf) => (await fetch("/api/v1/admin/menu/items", {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: "{}",
  })).status, receptionistLogin.body.csrfToken!);
  expect(menuWrite).toBe(403);
  const financeWrites = await page.evaluate(async (csrf) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const [discount, verification] = await Promise.all([
      fetch("/api/v1/staff/billing/not-a-bill/discount", { method: "POST", headers, body: "{}" }),
      fetch("/api/v1/staff/payments/not-a-payment/verify", { method: "POST", headers, body: "{}" }),
    ]);
    return [discount.status, verification.status];
  }, receptionistLogin.body.csrfToken!);
  expect(financeWrites).toEqual([403, 403]);
  await page.getByRole("button", { name: "คิวเครื่องดื่ม" }).click();
  const receptionistPause = await page.evaluate(async ({ csrf }) => (await fetch("/api/v1/staff/beverages/pause", {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ expectedRevision: 0, paused: true }),
  })).status, { csrf: receptionistLogin.body.csrfToken! });
  expect(receptionistPause).toBe(403);
  const beverage = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayId }).filter({ has: page.getByRole("heading", { name: "ตัวอย่างกาแฟ" }) });
  await expect(beverage).toBeVisible();
  await beverage.getByRole("button", { name: "รับรายการ" }).click();
  await beverage.getByRole("button", { name: "เริ่มเตรียม" }).click();
  await beverage.getByRole("button", { name: "เครื่องดื่มพร้อม" }).click();
  await beverage.getByRole("button", { name: "ส่งมอบเครื่องดื่ม" }).click();
  await expect(page.getByRole("status")).toContainText("บันทึกสถานะครัวแล้ว");
  const coffeeAvailability = page.locator(".staff-kitchen__availability li[data-item-id='item-sample-coffee']");
  await coffeeAvailability.getByRole("button", { name: "ระงับขายชั่วคราว" }).click();
  await expect(coffeeAvailability).toContainText("ขายหมดชั่วคราว");
  const soldOutMenu = await page.request.get("/api/v1/public/menu?locale=th-TH").then((response) => response.json()) as { items: Array<{ id: string; soldOut: boolean }> };
  expect(soldOutMenu.items.find((item) => item.id === "item-sample-coffee")?.soldOut).toBe(true);
  expect(await submitOrder(page, "item-sample-coffee")).toBe(422);
  await coffeeAvailability.getByRole("button", { name: "คืนสถานะขายได้" }).click();
  await expect(coffeeAvailability.getByRole("button", { name: "ระงับขายชั่วคราว" })).toBeVisible();
  const restoredMenu = await page.request.get("/api/v1/public/menu?locale=th-TH").then((response) => response.json()) as { items: Array<{ id: string; soldOut: boolean }> };
  expect(restoredMenu.items.find((item) => item.id === "item-sample-coffee")?.soldOut).toBe(false);
  expect(await submitOrder(page, "item-sample-coffee")).toBe(201);

  const forbidden = await page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-marketing" }),
    });
    if (!response.ok) return response.status;
    return (await fetch("/api/v1/staff/kitchen/orders")).status;
  });
  expect(forbidden).toBe(403);
});
