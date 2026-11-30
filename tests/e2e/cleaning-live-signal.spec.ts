import { expect, test, type Browser, type Page } from "@playwright/test";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

async function seatSyntheticGuests(page: Page, csrf: string) {
  return page.evaluate(async (token) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": token };
    const prefix = `L${crypto.randomUUID().slice(0, 5).toUpperCase()}`;
    const zoneResponse = await fetch("/api/v1/admin/zones", {
      method: "POST", headers,
      body: JSON.stringify({ prefix, nameTh: "โซนแจ้งเตือน", nameEn: "Signal Zone", capacity: 2 }),
    });
    const zone = await zoneResponse.json() as { id?: string };
    if (!zoneResponse.ok || !zone.id) throw new Error("Could not create synthetic signal zone");
    const tableResponse = await fetch(`/api/v1/admin/zones/${zone.id}/tables`, {
      method: "POST", headers, body: JSON.stringify({ tableNumber: 1, capacity: 2, layoutX: 50, layoutY: 50 }),
    });
    const table = await tableResponse.json() as { id?: string; displayId?: string };
    if (!tableResponse.ok || !table.id || !table.displayId) throw new Error("Could not create synthetic signal table");
    const sessionResponse = await fetch("/api/v1/staff/dining-sessions", {
      method: "POST", headers, body: JSON.stringify({ partySize: 2, tableIds: [table.id] }),
    });
    const session = await sessionResponse.json() as { id?: string; revision?: number };
    if (!sessionResponse.ok || !session.id || !session.revision) throw new Error("Could not seat synthetic guests");
    return { table, session };
  }, csrf);
}

async function openSeparatePage(browser: Browser, origin: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto(`${origin}/staff/`);
  return { context, page };
}

test("cleaning queue announces guest departure to the open carrier screen", async ({ page, browser }) => {
  test.setTimeout(65_000);
  await page.goto("/staff/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const { table, session } = await seatSyntheticGuests(page, manager.body.csrfToken!);

  const carrier = await openSeparatePage(browser, new URL(page.url()).origin);
  try {
    expect((await login(carrier.page, "dev-carrier")).status).toBe(201);
    await carrier.page.goto(`${new URL(page.url()).origin}/staff/`);
    await carrier.page.getByRole("button", { name: "โต๊ะและการทำความสะอาด" }).click();
    const card = carrier.page.getByRole("heading", { name: table.displayId, exact: true }).locator("xpath=../../..");
    await expect(card).toContainText("กำลังใช้บริการ");

    const closeStatus = await page.evaluate(async ({ csrf, id, expectedRevision }) => (await fetch(`/api/v1/staff/dining-sessions/${id}/close`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision }),
    })).status, { csrf: manager.body.csrfToken!, id: session.id!, expectedRevision: session.revision! });
    expect(closeStatus).toBe(200);

    const queue = carrier.page.getByRole("status").filter({ hasText: "คิวทำความสะอาด" });
    await expect(queue).toContainText(table.displayId!, { timeout: 45_000 });
    await expect(card).toContainText("รอทำความสะอาด");
  } finally {
    await carrier.context.close();
  }
});
