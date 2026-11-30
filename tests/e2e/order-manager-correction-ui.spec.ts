import { expect, test } from "@playwright/test";

test("a manager reviews the complete order and applies a guarded correction from the kitchen queue", async ({ page }) => {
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
    const requireStatus = (response: { status: number; body: Json }, expected: number, label: string) => {
      if (response.status !== expected) throw new Error(`${label}: expected ${expected}, got ${response.status}: ${JSON.stringify(response.body)}`);
      return response.body;
    };
    const login = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    const csrf = String(login.csrfToken);
    const prefix = `C${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "โซนแก้คำสั่งจำลอง", nameEn: "Synthetic correction zone", capacity: 4,
    }, csrf), 201, "create synthetic zone");
    const table = requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50,
    }, csrf), 201, "create synthetic table");
    requireStatus(await call("/api/v1/staff/dining-sessions", "POST", { partySize: 2, tableIds: [table.id] }, csrf), 201, "seat synthetic guests");
    requireStatus(await call(`/api/v1/public/tables/${String(table.qrLocator)}/resolve`, "POST"), 200, "resolve occupied table QR");
    const order = requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
    }, undefined, crypto.randomUUID()), 201, "submit food order");
    const queue = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read kitchen queue");
    const item = (queue.items as Array<{ id: string; orderId: string; revision: number; tableDisplay: string }>).find((candidate) => candidate.orderId === order.id);
    if (!item) throw new Error("The submitted order was missing from the food queue.");
    const accepted = requireStatus(await call(`/api/v1/staff/kitchen/items/${item.id}/transition`, "POST", {
      expectedRevision: item.revision, action: "accept",
    }, csrf), 200, "accept food order");
    const started = requireStatus(await call(`/api/v1/staff/kitchen/items/${item.id}/transition`, "POST", {
      expectedRevision: Number(accepted.revision), action: "start",
    }, csrf), 200, "start preparation");
    requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
    const deniedContext = await call(`/api/v1/staff/orders/${String(order.id)}/correction-context`);
    if (deniedContext.status !== 403) throw new Error(`deny cook correction context: expected 403, got ${deniedContext.status}`);
    requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "restore manager login");
    const correction = requireStatus(await call(`/api/v1/staff/orders/${String(order.id)}/correction-context`), 200, "read manager correction context");
    return { displayId: String(item.tableDisplay), orderId: String(order.id), correctionStatus: correction.status,
      correctionItemCount: (correction.items as unknown[]).length, startedRevision: started.revision, deniedStatus: deniedContext.status };
  });

  expect(setup.correctionStatus).toBe("preparing");
  expect(setup.correctionItemCount).toBe(1);
  expect(setup.deniedStatus).toBe(403);
  await page.goto("/staff/");
  await page.getByRole("button", { name: "คิวครัวอาหาร" }).click();
  const food = page.locator(".staff-kitchen__card").filter({ hasText: setup.displayId });
  await expect(food).toBeVisible();
  await food.getByRole("button", { name: "แก้ไขคำสั่งโดยผู้จัดการ" }).click();
  await expect(page.getByRole("heading", { name: "แก้ไขคำสั่งซื้อหลังเริ่มเตรียม" })).toBeVisible();
  await page.getByRole("spinbutton", { name: "จำนวน ตัวอย่างจานอาหารไทย" }).fill("2");
  await page.getByLabel("เหตุผลในการแก้ไข").fill("แก้จำนวนในคำสั่งจำลองตามคำขอ");
  await page.getByLabel("ตรวจสอบรายการและยืนยันให้ใช้ราคาปัจจุบันจากเมนูที่เผยแพร่").check();
  await page.getByRole("button", { name: "ยืนยันการแก้ไข" }).click();
  await expect(page.getByRole("status").filter({ hasText: "บันทึกการแก้ไขแล้ว" })).toBeVisible();
  await expect(page.locator(".staff-kitchen__card").filter({ hasText: setup.displayId }).getByText("× 2")).toBeVisible();
});
