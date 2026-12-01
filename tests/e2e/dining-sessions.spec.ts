import { expect, test, type Page } from "@playwright/test";

async function login(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-manager" }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  });
}

test("walk-in sessions allocate compatible tables atomically without customer contact data", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/staff/");
  const manager = await login(page);
  expect(manager.status).toBe(201);
  const prefix = `D${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const setup = await page.evaluate(async ({ csrf, prefix }) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const zoneResponse = await fetch("/api/v1/admin/zones", { method: "POST", headers, body: JSON.stringify({ prefix, nameTh: "โซนรับแขกจำลอง", nameEn: "Synthetic Guest Zone", capacity: 20 }) });
    const zone = await zoneResponse.json() as { id?: string };
    if (!zoneResponse.ok || !zone.id) return { status: zoneResponse.status, tables: [] as Array<{ id: string; displayId: string }> };
    const tables = [];
    for (const number of [1, 2, 3, 4, 5, 6]) {
      const response = await fetch(`/api/v1/admin/zones/${zone.id}/tables`, { method: "POST", headers, body: JSON.stringify({ tableNumber: number, capacity: 2, layoutX: (number - 1) * 16, layoutY: 50 }) });
      const table = await response.json() as { id?: string; displayId?: string };
      if (!response.ok || !table.id || !table.displayId) return { status: response.status, tables };
      tables.push({ id: table.id, displayId: table.displayId });
    }
    return { status: 201, tables };
  }, { csrf: manager.body.csrfToken!, prefix });
  expect(setup.status).toBe(201);

  const outcomes = await page.evaluate(async ({ csrf, tables }) => {
    const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
    const create = (partySize: number, tableIds: string[]) => fetch("/api/v1/staff/dining-sessions", {
      method: "POST", headers, body: JSON.stringify({ partySize, tableIds }),
    });
    const underCapacity = await create(3, [tables[0]!.id]);
    const unpaired = await create(4, [tables[1]!.id, tables[2]!.id]);
    const pairing = await fetch("/api/v1/admin/table-compatibility", {
      method: "POST", headers, body: JSON.stringify({ tableId: tables[1]!.id, compatibleTableId: tables[2]!.id }),
    });
    const combinedResponse = await create(4, [tables[1]!.id, tables[2]!.id]);
    const combined = await combinedResponse.json() as { id?: string };
    const attempts = await Promise.all([create(2, [tables[0]!.id]), create(2, [tables[0]!.id])]);
    const activeSessionMerge = await create(2, [tables[0]!.id, tables[1]!.id]);
    const layout = await (await fetch("/api/v1/admin/zones")).json() as { zones: Array<{ tables: Array<{ id: string; status: string; revision: number; qrLocator: string }> }> };
    const current = layout.zones.flatMap((zone) => zone.tables).find((table) => table.id === tables[1]!.id)!;
    const resolution = await fetch(`/api/v1/public/tables/${current.qrLocator}/resolve`, { method: "POST" });
    if (!resolution.ok) throw new Error("Could not resolve the occupied combined-table QR.");
    const orderResponse = await fetch("/api/v1/public/orders", {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }] }),
    });
    const order = await orderResponse.json() as { id?: string };
    if (orderResponse.status !== 201 || !order.id) throw new Error("Could not create an order before moving the combined session.");
    const bypass = await fetch(`/api/v1/staff/tables/${tables[1]!.id}/status`, {
      method: "POST", headers, body: JSON.stringify({ expectedRevision: current.revision, nextStatus: "needs_cleaning", reasonCode: "table_marked_dirty" }),
    });
    const movePair = await fetch("/api/v1/admin/table-compatibility", {
      method: "POST", headers, body: JSON.stringify({ tableId: tables[4]!.id, compatibleTableId: tables[5]!.id }),
    });
    const moveResponse = await fetch(`/api/v1/staff/dining-sessions/${combined.id}/move`, {
      method: "POST", headers, body: JSON.stringify({ expectedRevision: 1, tableIds: [tables[4]!.id, tables[5]!.id] }),
    });
    const moved = await moveResponse.json() as { id?: string; revision?: number };
    const staleMove = await fetch(`/api/v1/staff/dining-sessions/${combined.id}/move`, {
      method: "POST", headers, body: JSON.stringify({ expectedRevision: 1, tableIds: [tables[3]!.id] }),
    });
    const splitMove = await fetch(`/api/v1/staff/dining-sessions/${combined.id}/move`, {
      method: "POST", headers, body: JSON.stringify({ expectedRevision: 2, tableIds: [tables[3]!.id] }),
    });
    const staleClose = await fetch(`/api/v1/staff/dining-sessions/${combined.id}/close`, {
      method: "POST", headers, body: JSON.stringify({ expectedRevision: 1 }),
    });
    const afterMoveLayout = await (await fetch("/api/v1/admin/zones")).json() as { zones: Array<{ tables: Array<{ id: string; status: string }> }> };
    const response = await fetch("/api/v1/staff/dining-sessions");
    const guestSummary = await fetch("/api/v1/public/dining/current").then((item) => item.json()) as { orders: Array<{ orderId: string }> };
    const cancelOrder = await fetch(`/api/v1/public/orders/${order.id}/cancel`, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ expectedRevision: 1 }),
    });
    const cleaning = await (await fetch("/api/v1/staff/tables/cleaning")).json() as { tables: Array<{ id: string; status: string }> };
    return {
      underCapacity: underCapacity.status,
      unpaired: unpaired.status,
      pairing: pairing.status,
      combined: combinedResponse.status,
      combinedId: combined.id,
      concurrent: attempts.map((item) => item.status).sort(),
      activeSessionMerge: activeSessionMerge.status,
      occupiedStatus: current.status,
      bypass: bypass.status,
      movePair: movePair.status,
      move: moveResponse.status,
      moveId: moved.id,
      moveRevision: moved.revision,
      orderId: order.id,
      orderPresentAfterMove: guestSummary.orders.some((item) => item.orderId === order.id),
      cancelOrder: cancelOrder.status,
      staleMove: staleMove.status,
      splitMove: splitMove.status,
      staleClose: staleClose.status,
      oldTableStatus: cleaning.tables.find((table) => table.id === tables[1]!.id)?.status,
      newTableStatus: afterMoveLayout.zones.flatMap((zone) => zone.tables).find((table) => table.id === tables[4]!.id)?.status,
      sessions: await response.json() as { sessions: Array<{ id: string; partySize: number; tables: Array<{ displayId: string }> }> },
    };
  }, { csrf: manager.body.csrfToken!, tables: setup.tables });

  expect(outcomes.underCapacity).toBe(422);
  expect(outcomes.unpaired).toBe(422);
  expect(outcomes.pairing).toBe(201);
  expect(outcomes.combined).toBe(201);
  expect(outcomes.activeSessionMerge).toBe(409);
  expect(outcomes.movePair).toBe(201);
  expect(outcomes.move).toBe(200);
  expect(outcomes.moveId).toBe(outcomes.combinedId);
  expect(outcomes.moveRevision).toBe(2);
  expect(outcomes.orderId).toMatch(/^[a-f0-9-]{36}$/i);
  expect(outcomes.orderPresentAfterMove).toBe(true);
  expect(outcomes.cancelOrder).toBe(201);
  expect(outcomes.staleMove).toBe(409);
  expect(outcomes.splitMove).toBe(422);
  expect(outcomes.staleClose).toBe(409);
  expect(outcomes.concurrent).toEqual([201, 409]);
  expect(outcomes.occupiedStatus).toBe("occupied");
  expect(outcomes.bypass).toBe(409);
  expect(outcomes.oldTableStatus).toBe("needs_cleaning");
  expect(outcomes.newTableStatus).toBe("occupied");
  const combinedSession = outcomes.sessions.sessions.find((session) => session.id === outcomes.combinedId);
  expect(combinedSession).toMatchObject({ partySize: 4, tables: [{ displayId: `${prefix}-5` }, { displayId: `${prefix}-6` }] });
  expect(combinedSession).not.toHaveProperty("guestName");
  expect(combinedSession).not.toHaveProperty("contactValue");
  await page.goto("/staff/");
  await page.getByRole("button", { name: "โต๊ะและการทำความสะอาด" }).click();
  await expect(page.getByRole("heading", { name: "เซสชันที่กำลังให้บริการ" })).toBeVisible();
  await expect(page.getByText(`${prefix}-5 · โซนรับแขกจำลอง`)).toBeVisible();
  const sessionCard = page.locator(".staff-active-sessions .staff-table-card").filter({ hasText: `${prefix}-5 · โซนรับแขกจำลอง` });
  page.once("dialog", (dialog) => void dialog.accept());
  await sessionCard.getByRole("button", { name: "บันทึกว่าแขกออกแล้ว · ส่งทำความสะอาด" }).click();
  await expect(page.getByText("บันทึกแขกออกแล้ว · โต๊ะ 2 โต๊ะรอทำความสะอาด")).toBeVisible();
  const closed = await page.evaluate(async ({ sessionId, prefix }) => {
    const sessions = await (await fetch("/api/v1/staff/dining-sessions")).json() as { sessions: Array<{ id: string }> };
    const tables = await (await fetch("/api/v1/staff/tables/cleaning")).json() as { tables: Array<{ displayId: string; status: string }> };
    return { stillActive: sessions.sessions.some((session) => session.id === sessionId), statuses: tables.tables.filter((table) => [5, 6].some((number) => table.displayId === `${prefix}-${number}`)).map((table) => table.status).sort() };
  }, { sessionId: outcomes.combinedId, prefix });
  expect(closed.stillActive).toBe(false);
  expect(closed.statuses).toEqual(["needs_cleaning", "needs_cleaning"]);
  await expect(sessionCard).toHaveCount(0);
});
