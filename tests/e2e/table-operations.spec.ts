import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

async function apiMutation(page: Page, url: string, method: string, body: unknown, csrf: string) {
  return page.evaluate(async ({ path, methodName, payload, token }) => {
    const response = await fetch(path, {
      method: methodName,
      headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
      body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() as unknown };
  }, { path: url, methodName: method, payload: body, token: csrf });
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

test("staff floor map uses saved positions and falls back to the accessible list on collisions", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/staff/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const zones = await page.evaluate(async ({ csrf, suffix }) => {
    async function createZone(prefix: string, zoneName: string, positions: Array<[number, number]>) {
      const zoneResponse = await fetch("/api/v1/admin/zones", {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ prefix, nameTh: zoneName, nameEn: zoneName, capacity: 100 }),
      });
      const zone = await zoneResponse.json() as { id?: string };
      if (!zoneResponse.ok || !zone.id) throw new Error("Could not create synthetic floor-map zone");
      const tables = await Promise.all(positions.map(async ([layoutX, layoutY], index) => {
        const response = await fetch("/api/v1/admin/zones/" + zone.id + "/tables", {
          method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
          body: JSON.stringify({ tableNumber: index + 1, capacity: 2, layoutX, layoutY }),
        });
        const table = await response.json() as { id?: string; displayId?: string };
        if (!response.ok || !table.id || !table.displayId) throw new Error("Could not create synthetic floor-map table");
        return table;
      }));
      return { zoneName, tables };
    }
    return {
      positioned: await createZone("M" + suffix.slice(0, 3), "โซนผัง " + suffix, [[24, 32], [72, 70]]),
      colliding: await createZone("C" + suffix.slice(0, 3), "โซนชน " + suffix, [[50, 50], [50, 50]]),
    };
  }, { csrf: manager.body.csrfToken!, suffix });
  await page.goto("/staff/");
  await page.getByRole("button", { name: "โต๊ะและการทำความสะอาด" }).click();

  const floor = page.getByRole("group", { name: "ผังโต๊ะ " + zones.positioned.zoneName });
  const pin = floor.getByRole("button", { name: new RegExp(zones.positioned.tables[0].displayId!) });
  await expect(pin).toBeVisible();
  expect(await pin.evaluate((element) => (element as HTMLButtonElement).style.left)).toBe("24%");
  expect(await pin.evaluate((element) => (element as HTMLButtonElement).style.top)).toBe("32%");
  expect(await pin.evaluate((element) => (element as HTMLButtonElement).offsetHeight)).toBeGreaterThanOrEqual(80);
  await pin.focus();
  await pin.press("Enter");
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  const tableList = page.getByRole("list", { name: "รายการโต๊ะและการดำเนินการ" });
  await expect(tableList.getByRole("heading", { name: zones.positioned.tables[0].displayId!, exact: true })).toBeVisible();
  await expect(page.locator("#staff-table-record-" + zones.positioned.tables[0].id)).toHaveAttribute("data-selected", "true");

  const fallbackZone = page.getByRole("region", { name: zones.colliding.zoneName });
  await expect(fallbackZone.getByText("ตำแหน่งโต๊ะทับกันหรือใกล้กันเกินไป จึงใช้รายการโต๊ะด้านล่างแทนผัง")).toBeVisible();
  await expect(fallbackZone.getByRole("group", { name: "ผังโต๊ะ " + zones.colliding.zoneName })).toHaveCount(0);
  await expect(tableList.getByRole("heading", { name: zones.colliding.tables[0].displayId!, exact: true })).toBeVisible();
});

test("guest departure notifies eligible cleaners and keeps table return guarded", async ({ page, browser }) => {
  await page.goto("/staff/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const csrf = manager.body.csrfToken!;
  const prefix = `N${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const zone = await apiMutation(page, "/api/v1/admin/zones", "POST", {
    prefix, nameTh: "โซนทำความสะอาดสังเคราะห์", nameEn: "Synthetic Cleaning Zone", capacity: 2,
  }, csrf);
  expect(zone.status).toBe(201);
  const zoneId = (zone.body as { id: string }).id;
  const created = await apiMutation(page, `/api/v1/admin/zones/${zoneId}/tables`, "POST", {
    tableNumber: 1, capacity: 2, layoutX: 50, layoutY: 50,
  }, csrf);
  expect(created.status).toBe(201);
  const table = created.body as { id: string; displayId: string };

  const opened = await apiMutation(page, "/api/v1/staff/dining-sessions", "POST", {
    partySize: 2, tableIds: [table.id],
  }, csrf);
  expect(opened.status).toBe(201);
  const session = opened.body as { id: string };

  const cleanerPage = await browser.newPage();
  await cleanerPage.clock.install();
  await cleanerPage.goto("/staff/");
  const cleaner = await login(cleanerPage, "dev-staff");
  expect(cleaner.status).toBe(201);
  await cleanerPage.goto("/staff/");
  await cleanerPage.getByRole("button", { name: "โต๊ะและการทำความสะอาด" }).click();
  const cleanerTable = cleanerPage.getByRole("heading", { name: table.displayId, exact: true }).locator("xpath=../../..");
  await expect(cleanerTable.getByText("กำลังใช้บริการ")).toBeVisible();

  const closed = await apiMutation(page, `/api/v1/staff/dining-sessions/${session.id}/close`, "POST", { expectedRevision: 1 }, csrf);
  expect(closed.status).toBe(200);
  await cleanerPage.clock.fastForward(30_000);
  const notice = cleanerPage.locator('.staff-notice[role="status"]').first();
  await expect(notice).toContainText(`แจ้งเตือนงานใหม่: ${table.displayId} รอทำความสะอาด`);
  await expect(cleanerTable.getByText("รอทำความสะอาด")).toBeVisible();

  const operations = await cleanerPage.evaluate(async () => await (await fetch("/api/v1/staff/tables/cleaning")).json()) as {
    tables: Array<{ id: string; revision: number }>;
  };
  const pendingTable = operations.tables.find((entry) => entry.id === table.id)!;
  const skipCleaning = await apiMutation(cleanerPage, `/api/v1/staff/tables/${table.id}/status`, "POST", {
    expectedRevision: pendingTable.revision, nextStatus: "available", reasonCode: "cleaning_completed",
  }, cleaner.body.csrfToken!);
  expect(skipCleaning.status).toBe(409);

  await cleanerTable.getByRole("button", { name: "เริ่มทำความสะอาด" }).click();
  await expect(cleanerTable.getByText("กำลังทำความสะอาด")).toBeVisible();
  await cleanerTable.getByRole("button", { name: "ยืนยันทำความสะอาดเสร็จ" }).click();
  await expect(cleanerTable.getByText("ว่าง")).toBeVisible();
  await cleanerPage.close();
});
