import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

test("manager availability and staff cleaning use guarded table transitions", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/staff/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const prefix = `T${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const created = await page.evaluate(async ({ csrf, prefix }) => {
    const zoneResponse = await fetch("/api/v1/admin/zones", {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ prefix, nameTh: "โซนทำความสะอาดจำลอง", nameEn: "Synthetic Cleaning Zone", capacity: 8 }),
    });
    const zone = await zoneResponse.json() as { id?: string };
    if (!zoneResponse.ok || !zone.id) return { status: zoneResponse.status, tableId: "", displayId: "", revision: 0 };
    const tableResponse = await fetch(`/api/v1/admin/zones/${zone.id}/tables`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ tableNumber: 1, capacity: 2, layoutX: 50, layoutY: 50 }),
    });
    const table = await tableResponse.json() as { id?: string; displayId?: string; revision?: number };
    return { status: tableResponse.status, tableId: table.id ?? "", displayId: table.displayId ?? "", revision: table.revision ?? 0 };
  }, { csrf: manager.body.csrfToken!, prefix });
  expect(created.status).toBe(201);

  await page.goto("/staff/");
  await page.getByRole("button", { name: "โต๊ะและการทำความสะอาด" }).click();
  const table = page.getByRole("heading", { name: created.displayId, exact: true }).locator("xpath=../../..");
  await expect(table).toBeVisible();
  await table.getByRole("button", { name: "ปิดโต๊ะชั่วคราว" }).click();
  await expect(table.getByText("ปิดใช้งาน")).toBeVisible();
  await table.getByRole("button", { name: "เปิดโต๊ะอีกครั้ง" }).click();
  await expect(table.getByText("ว่าง")).toBeVisible();

  const managerGuards = await page.evaluate(async ({ csrf, tableId, revision }) => {
    const response = await fetch(`/api/v1/staff/tables/${tableId}/status`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: revision, nextStatus: "occupied", reasonCode: "table_marked_dirty" }),
    });
    return response.status;
  }, { csrf: manager.body.csrfToken!, tableId: created.tableId, revision: created.revision + 2 });
  expect(managerGuards).toBe(409);

  await table.getByRole("button", { name: "ระบุว่าต้องทำความสะอาด" }).click();
  await expect(table.getByText("รอทำความสะอาด")).toBeVisible();
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await expect(page.getByRole("heading", { name: "พื้นที่ทีมงาน" })).toBeVisible();
  await page.getByRole("button", { name: "เข้าสู่ระบบในเครื่อง" }).click();
  await page.getByRole("button", { name: "โต๊ะและการทำความสะอาด" }).click();
  const staffTable = page.getByRole("heading", { name: created.displayId, exact: true }).locator("xpath=../../..");
  await expect(staffTable.getByRole("button", { name: "เริ่มทำความสะอาด" })).toBeVisible();
  const staffSession = await page.evaluate(async () => await (await fetch("/api/v1/auth/session")).json()) as { csrfToken: string };
  const skippedCleaning = await page.evaluate(async ({ csrf, tableId, revision }) => (await fetch(`/api/v1/staff/tables/${tableId}/status`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ expectedRevision: revision, nextStatus: "available", reasonCode: "cleaning_completed" }),
  })).status, { csrf: staffSession.csrfToken, tableId: created.tableId, revision: created.revision + 3 });
  expect(skippedCleaning).toBe(409);
  const denied = await page.evaluate(async ({ csrf, tableId, revision }) => {
    const response = await fetch(`/api/v1/staff/tables/${tableId}/status`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: revision, nextStatus: "unavailable", reasonCode: "temporary_closure" }),
    });
    return response.status;
  }, { csrf: staffSession.csrfToken, tableId: created.tableId, revision: created.revision + 3 });
  expect(denied).toBe(403);

  await staffTable.getByRole("button", { name: "เริ่มทำความสะอาด" }).click();
  await expect(staffTable.getByText("กำลังทำความสะอาด")).toBeVisible();
  const staleCompletion = await page.evaluate(async ({ csrf, tableId, revision }) => (await fetch(`/api/v1/staff/tables/${tableId}/status`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ expectedRevision: revision, nextStatus: "available", reasonCode: "cleaning_completed" }),
  })).status, { csrf: staffSession.csrfToken, tableId: created.tableId, revision: created.revision + 3 });
  expect(staleCompletion).toBe(409);
  await staffTable.getByRole("button", { name: "ยืนยันทำความสะอาดเสร็จ" }).click();
  await expect(staffTable.getByText("ว่าง")).toBeVisible();
  const repeatedCompletion = await page.evaluate(async ({ csrf, tableId, revision }) => (await fetch(`/api/v1/staff/tables/${tableId}/status`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ expectedRevision: revision, nextStatus: "available", reasonCode: "cleaning_completed" }),
  })).status, { csrf: staffSession.csrfToken, tableId: created.tableId, revision: created.revision + 4 });
  expect(repeatedCompletion).toBe(409);
  const status = await page.evaluate(async () => await (await fetch("/api/v1/staff/tables/cleaning")).json()) as { tables: Array<{ id: string; status: string }> };
  expect(status.tables.find((item) => item.id === created.tableId)?.status).toBe("available");
});
