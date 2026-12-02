import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

test("food carrier can see and complete cleaning after guest departure", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/staff/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);

  const table = await page.evaluate(async (csrf) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const prefix = `C${crypto.randomUUID().slice(0, 5).toUpperCase()}`;
    const zoneResponse = await fetch("/api/v1/admin/zones", {
      method: "POST", headers,
      body: JSON.stringify({ prefix, nameTh: "โซนทำความสะอาด", nameEn: "Cleaning Zone", capacity: 2 }),
    });
    const zone = await zoneResponse.json() as { id?: string };
    if (!zoneResponse.ok || !zone.id) throw new Error("Could not create synthetic cleaning zone");
    const tableResponse = await fetch(`/api/v1/admin/zones/${zone.id}/tables`, {
      method: "POST", headers, body: JSON.stringify({ tableNumber: 1, capacity: 2, layoutX: 50, layoutY: 50 }),
    });
    const createdTable = await tableResponse.json() as { id?: string; displayId?: string };
    if (!tableResponse.ok || !createdTable.id || !createdTable.displayId) throw new Error("Could not create synthetic cleaning table");
    const sessionResponse = await fetch("/api/v1/staff/dining-sessions", {
      method: "POST", headers, body: JSON.stringify({ partySize: 2, tableIds: [createdTable.id] }),
    });
    const session = await sessionResponse.json() as { id?: string; revision?: number };
    if (!sessionResponse.ok || !session.id || !session.revision) throw new Error("Could not seat synthetic guests");
    const closeResponse = await fetch(`/api/v1/staff/dining-sessions/${session.id}/close`, {
      method: "POST", headers, body: JSON.stringify({ expectedRevision: session.revision }),
    });
    if (!closeResponse.ok) throw new Error("Could not record guest departure");
    return createdTable;
  }, manager.body.csrfToken!);

  const cook = await login(page, "dev-cook");
  expect(cook.status).toBe(201);
  const denied = await page.evaluate(async ({ csrf, tableId }) => {
    const read = await fetch("/api/v1/staff/tables/cleaning");
    const mutate = await fetch(`/api/v1/staff/tables/${tableId}/status`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: 2, nextStatus: "cleaning", reasonCode: "cleaning_started" }),
    });
    return [read.status, mutate.status];
  }, { csrf: cook.body.csrfToken!, tableId: table.id });
  expect(denied).toEqual([403, 403]);

  const carrier = await login(page, "dev-carrier");
  expect(carrier.status).toBe(201);
  const profile = await page.evaluate(async () => await (await fetch("/api/v1/auth/session")).json()) as { capabilities: string[] };
  expect(profile.capabilities).toContain("tables:clean");

  await page.goto("/staff/");
  await page.getByRole("button", { name: "โต๊ะและการทำความสะอาด" }).click();
  const card = page.getByRole("heading", { name: table.displayId, exact: true }).locator("xpath=../../..");
  await expect(card).toContainText("รอทำความสะอาด", { timeout: 15_000 });
  await card.getByRole("button", { name: "เริ่มทำความสะอาด" }).click();
  await expect(card).toContainText("กำลังทำความสะอาด");
  await card.getByRole("button", { name: "ยืนยันทำความสะอาดเสร็จ" }).click();
  await expect(card).toContainText("ว่าง");
  const persisted = await page.evaluate(async () => await (await fetch("/api/v1/staff/tables/cleaning")).json()) as {
    tables: Array<{ displayId: string; status: string }>;
  };
  expect(persisted.tables.find((row) => row.displayId === table.displayId)?.status).toBe("available");
});
