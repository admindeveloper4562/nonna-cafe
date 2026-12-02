import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { expect, test, type Page } from "@playwright/test";

const require = createRequire(import.meta.url);
const wrangler = require.resolve("wrangler");

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

function queryLocalD1(sql: string) {
  const output = execFileSync(process.execPath, [
    wrangler, "d1", "execute", "nonna-local", "--local", "--persist-to", ".local/e2e-state", "--command", sql, "--json",
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const lineStart = output.lastIndexOf("\n[");
  const jsonStart = lineStart >= 0 ? lineStart + 1 : output.indexOf("[\n");
  if (jsonStart < 0) throw new Error("Wrangler did not return local D1 JSON results.");
  return (JSON.parse(output.slice(jsonStart)) as Array<{ results?: Array<Record<string, unknown>> }>).flatMap((result) => result.results ?? []);
}

async function postStaffOrder(page: Page, sessionId: string, csrfToken: string) {
  return page.evaluate(async ({ sessionId, csrfToken }) => (await fetch(`/api/v1/staff/dining-sessions/${sessionId}/orders`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken, "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }] }),
  })).status, { sessionId, csrfToken });
}

test("authorized staff enter server-priced orders without guest device identity", async ({ page, browser }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/staff/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const csrfToken = manager.body.csrfToken!;
  const prefix = `U${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const setup = await page.evaluate(async ({ csrf, prefix }) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const zoneResponse = await fetch("/api/v1/admin/zones", {
      method: "POST", headers, body: JSON.stringify({ prefix, nameTh: "โซนรายการพนักงาน", nameEn: "Synthetic staff-order zone", capacity: 4 }),
    });
    const zone = await zoneResponse.json() as { id?: string };
    if (!zoneResponse.ok || !zone.id) return { status: zoneResponse.status, sessionId: "", locator: "", displayId: "" };
    const tableResponse = await fetch(`/api/v1/admin/zones/${zone.id}/tables`, {
      method: "POST", headers, body: JSON.stringify({ tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50 }),
    });
    if (!tableResponse.ok) return { status: tableResponse.status, sessionId: "", locator: "", displayId: "" };
    const layout = await (await fetch("/api/v1/admin/zones")).json() as { zones: Array<{ tables: Array<{ id: string; qrLocator: string; displayId: string }> }> };
    const table = layout.zones.flatMap((item) => item.tables).find((item) => item.displayId === `${prefix}-1`);
    if (!table) return { status: 500, sessionId: "", locator: "", displayId: "" };
    const sessionResponse = await fetch("/api/v1/staff/dining-sessions", {
      method: "POST", headers, body: JSON.stringify({ partySize: 2, tableIds: [table.id] }),
    });
    const dining = await sessionResponse.json() as { id?: string };
    return { status: sessionResponse.status, sessionId: dining.id ?? "", locator: table.qrLocator, displayId: table.displayId };
  }, { csrf: csrfToken, prefix });
  expect(setup.status).toBe(201);

  await page.goto("/staff/");
  await page.getByRole("button", { name: "โต๊ะและการทำความสะอาด" }).click();
  const sessionCard = page.locator(".staff-active-sessions .staff-table-card").filter({ hasText: setup.displayId });
  await expect(sessionCard).toBeVisible();
  await sessionCard.getByText("บันทึกรายการให้โต๊ะนี้").click();
  const menu = sessionCard.getByLabel("เลือกรายการเมนู");
  await expect(menu.locator('option[value="item-sample-coffee"]')).toHaveCount(1);
  await menu.selectOption("item-sample-coffee");
  await sessionCard.getByRole("button", { name: "เพิ่มรายการ" }).click();
  await sessionCard.getByRole("button", { name: "ส่งรายการเข้าคิวครัวและเครื่องดื่ม" }).click();
  await expect(sessionCard.getByRole("status")).toContainText("ส่งรายการแล้ว · 1 รายการ · ฿95.00");

  const rows = queryLocalD1(`SELECT id, entry_source AS entrySource, guest_device_session_id AS guestDeviceSessionId,
      entered_by AS enteredBy, total_satang AS totalSatang FROM orders WHERE session_id = '${setup.sessionId}'`);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ entrySource: "staff", guestDeviceSessionId: null, enteredBy: "dev-manager", totalSatang: 9500 });
  const beverageQueue = await page.evaluate(async () => {
    const response = await fetch("/api/v1/staff/beverages/orders");
    return { status: response.status, body: await response.json() as { items: Array<{ orderId: string; status: string }> } };
  });
  expect(beverageQueue.status).toBe(200);
  expect(beverageQueue.body.items).toContainEqual(expect.objectContaining({ orderId: rows[0]?.id, status: "submitted" }));
  expect(queryLocalD1(`SELECT id FROM guest_device_sessions WHERE session_id = '${setup.sessionId}'`)).toEqual([]);
  expect(queryLocalD1(`SELECT action, actor_id AS actorId FROM audit_events WHERE entity_type = 'order' AND entity_id = '${String(rows[0]?.id)}'`))
    .toEqual([{ action: "staff.order.submitted", actorId: "dev-manager" }]);

  const managerNoCsrf = await page.evaluate(async ({ sessionId }) => (await fetch(`/api/v1/staff/dining-sessions/${sessionId}/orders`, {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }] }),
  })).status, { sessionId: setup.sessionId });
  expect(managerNoCsrf).toBe(403);
  const forgedOrigin = await page.evaluate(async ({ csrf, sessionId }) => (await fetch(`/api/v1/staff/dining-sessions/${sessionId}/orders`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ locale: "th-TH", entrySource: "event_preorder", privateEventId: crypto.randomUUID(), items: [{ itemId: "item-sample-coffee", quantity: 1 }] }),
  })).status, { csrf: csrfToken, sessionId: setup.sessionId });
  expect(forgedOrigin).toBe(422);

  const key = crypto.randomUUID();
  const accepted = await page.evaluate(async ({ csrf, sessionId, key }) => {
    const response = await fetch(`/api/v1/staff/dining-sessions/${sessionId}/orders`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": key },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 2 }] }),
    });
    return { status: response.status, body: await response.json() as { id: string; totalSatang: number } };
  }, { csrf: csrfToken, sessionId: setup.sessionId, key });
  expect(accepted).toMatchObject({ status: 201, body: { totalSatang: 19000 } });
  const replay = await page.evaluate(async ({ csrf, sessionId, key }) => {
    const response = await fetch(`/api/v1/staff/dining-sessions/${sessionId}/orders`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": key },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 2 }] }),
    });
    return { status: response.status, body: await response.json() as { id: string } };
  }, { csrf: csrfToken, sessionId: setup.sessionId, key });
  expect(replay).toEqual({ status: 200, body: { id: accepted.body.id, status: "submitted", lineCount: 1, totalSatang: 19000, currency: "THB", synthetic: true } });
  const conflict = await page.evaluate(async ({ csrf, sessionId, key }) => (await fetch(`/api/v1/staff/dining-sessions/${sessionId}/orders`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": key },
    body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }] }),
  })).status, { csrf: csrfToken, sessionId: setup.sessionId, key });
  expect(conflict).toBe(409);

  const receptionistContext = await browser.newContext();
  const receptionistPage = await receptionistContext.newPage();
  await receptionistPage.goto("/staff/");
  const receptionist = await login(receptionistPage, "dev-staff");
  expect(receptionist.status).toBe(201);
  const receptionistOrder = await postStaffOrder(receptionistPage, setup.sessionId, receptionist.body.csrfToken!);
  expect(receptionistOrder).toBe(201);
  expect(queryLocalD1(`SELECT entered_by AS enteredBy, guest_device_session_id AS guestDeviceSessionId
    FROM orders WHERE session_id = '${setup.sessionId}' AND entered_by = 'dev-staff'`))
    .toEqual([{ enteredBy: "dev-staff", guestDeviceSessionId: null }]);
  await receptionistContext.close();

  for (const userId of ["dev-cook", "dev-carrier"]) {
    const deniedContext = await browser.newContext();
    const deniedPage = await deniedContext.newPage();
    await deniedPage.goto("/staff/");
    const deniedLogin = await login(deniedPage, userId);
    expect(deniedLogin.status).toBe(201);
    const denied = await postStaffOrder(deniedPage, setup.sessionId, deniedLogin.body.csrfToken!);
    expect(denied).toBe(403);
    await deniedContext.close();
  }

  const guestResolve = await page.evaluate(async ({ locator }) => {
    const response = await fetch(`/api/v1/public/tables/${locator}/resolve`, { method: "POST" });
    return response.status;
  }, { locator: setup.locator });
  expect(guestResolve).toBe(200);
  const guestCurrent = await page.evaluate(async () => {
    const response = await fetch("/api/v1/public/dining/current");
    return { status: response.status, body: await response.json() as { orders: unknown[]; totalSatang: number } };
  });
  expect(guestCurrent).toEqual({ status: 200, body: { orders: [], totalSatang: 0, currency: "THB", synthetic: true } });
});
