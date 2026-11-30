import { expect, test, type APIRequestContext } from "@playwright/test";

type Json = Record<string, unknown>;

async function call(api: APIRequestContext, origin: string, path: string, expected: number, method = "GET",
  body?: Json, csrf?: string, key?: string): Promise<Json> {
  const headers: Record<string, string> = { Accept: "application/json", Origin: origin };
  if (body) headers["Content-Type"] = "application/json";
  if (csrf) headers["X-CSRF-Token"] = csrf;
  if (key) headers["Idempotency-Key"] = key;
  const response = await api.fetch(`${origin}${path}`, { method, headers, ...(body ? { data: body } : {}) });
  const payload = await response.json().catch(() => ({})) as Json;
  expect(response.status(), `${method} ${path}: ${JSON.stringify(payload)}`).toBe(expected);
  return payload;
}

test("synthetic restaurant day serves a walk-in, settles one bill, and cleans the table", async ({ page, browser }) => {
  await page.goto("/menu");
  const origin = new URL(page.url()).origin;
  const api = page.request;
  const login = async (userId: string) => call(api, origin, "/api/v1/auth/dev/session", 201, "POST", { userId });
  const manager = await login("dev-manager");
  const currentDay = await call(api, origin, "/api/v1/staff/service-days/current", 200);
  const activeDay = currentDay.serviceDay as { id: string; status: string } | null;
  const serviceDay = activeDay?.status === "open" ? currentDay
    : await call(api, origin, "/api/v1/staff/service-days/open", 201, "POST", {}, String(manager.csrfToken));
  const serviceDayId = String((serviceDay.serviceDay as Json).id);

  const prefix = `RD${crypto.randomUUID().replaceAll("-", "").slice(0, 4).toUpperCase()}`;
  const zone = await call(api, origin, "/api/v1/admin/zones", 201, "POST", {
    prefix, nameTh: "โซนวันบริการจำลอง", nameEn: "Synthetic restaurant day", capacity: 4,
  }, String(manager.csrfToken));
  await call(api, origin, `/api/v1/admin/zones/${String(zone.id)}/tables`, 201, "POST", {
    tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50,
  }, String(manager.csrfToken));
  const layout = await call(api, origin, "/api/v1/admin/zones", 200);
  const zones = layout.zones as Array<{ tables: Array<{ id: string; displayId: string; qrLocator: string }> }>;
  const table = zones.flatMap((item) => item.tables).find((item) => item.displayId === `${prefix}-1`);
  expect(table).toBeTruthy();
  const readTableStatus = async () => {
    const current = await call(api, origin, "/api/v1/staff/tables/cleaning", 200);
    const currentTables = current.tables as Array<{ id: string; status: string }>;
    return currentTables.find((item) => item.id === table!.id)?.status;
  };
  const session = await call(api, origin, "/api/v1/staff/dining-sessions", 201, "POST", {
    partySize: 3, tableIds: [table!.id],
  }, String(manager.csrfToken));
  const sessions = await call(api, origin, "/api/v1/staff/dining-sessions", 200);
  const walkIn = (sessions.sessions as Array<{ id: string; partySize: number }>).find((item) => item.id === session.id);
  expect(walkIn?.partySize).toBe(3); // Headcount only; the session contract contains no customer identity fields.

  await call(api, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 200, "POST");
  const order = await call(api, origin, "/api/v1/public/orders", 201, "POST", {
    locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }, { itemId: "item-sample-coffee", quantity: 1 }],
  }, undefined, crypto.randomUUID());

  const secondGuest = await browser.newContext();
  try {
    await call(secondGuest.request, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 200, "POST");
    const shared = await call(secondGuest.request, origin, "/api/v1/public/dining/current", 200);
    expect((shared.orders as Array<{ orderId: string }>).some((item) => item.orderId === order.id)).toBe(true);
  } finally { await secondGuest.close(); }

  await page.goto(`/order/${table!.qrLocator}`);
  await expect(page.getByRole("heading", { name: `โต๊ะ ${table!.displayId}` })).toBeVisible();
  const serviceArea = page.locator(".guest-order__services");
  await serviceArea.getByRole("button", { name: "ขอความช่วยเหลือ" }).click();
  await expect(serviceArea.getByRole("status")).toContainText("ส่งคำขอให้พนักงานแล้ว");
  await serviceArea.getByRole("button", { name: "ขอเรียกเก็บเงิน" }).click();
  await expect(serviceArea.getByRole("status")).toContainText("ส่งคำขอให้พนักงานแล้ว");
  const guestRequests = await call(api, origin, "/api/v1/public/service-requests", 200);
  const guestRequestRows = guestRequests.requests as Array<{ id: string; type: string }>;
  const assistance = guestRequestRows.find((item) => item.type === "assistance")!;
  const billRequest = guestRequestRows.find((item) => item.type === "bill")!;

  const cook = await login("dev-cook");
  const kitchen = await call(api, origin, "/api/v1/staff/kitchen/orders", 200);
  const food = (kitchen.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
  expect(food).toBeTruthy();
  let foodRevision = food!.revision;
  for (const action of ["accept", "start", "ready"] as const) {
    const updated = await call(api, origin, `/api/v1/staff/kitchen/items/${food!.id}/transition`, 200, "POST",
      { expectedRevision: foodRevision, action }, String(cook.csrfToken));
    foodRevision = Number(updated.revision);
  }
  const carrier = await login("dev-carrier");
  const fulfillment = await call(api, origin, "/api/v1/staff/fulfillment/orders", 200);
  const readyFood = (fulfillment.items as Array<{ id: string; revision: number }>).find((item) => item.id === food!.id);
  expect(readyFood).toBeTruthy();
  const pickup = await call(api, origin, `/api/v1/staff/fulfillment/items/${readyFood!.id}/action`, 200, "POST",
    { expectedRevision: readyFood!.revision, action: "pickup", quantity: 1 }, String(carrier.csrfToken));
  await call(api, origin, `/api/v1/staff/fulfillment/items/${readyFood!.id}/action`, 200, "POST",
    { expectedRevision: Number(pickup.revision), action: "deliver", quantity: 1 }, String(carrier.csrfToken));

  const receptionist = await login("dev-staff");
  const beverageQueue = await call(api, origin, "/api/v1/staff/beverages/orders", 200);
  const beverage = (beverageQueue.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
  expect(beverage).toBeTruthy();
  let beverageRevision = beverage!.revision;
  for (const action of ["accept", "start", "ready", "delivered"] as const) {
    const updated = await call(api, origin, `/api/v1/staff/beverages/items/${beverage!.id}/transition`, 200, "POST",
      { expectedRevision: beverageRevision, action }, String(receptionist.csrfToken));
    beverageRevision = Number(updated.revision);
  }

  const queue = await call(api, origin, "/api/v1/staff/service-requests", 200);
  const requests = queue.requests as Array<{ id: string; status: string; revision: number }>;
  const assistanceRow = requests.find((item) => item.id === assistance.id)!;
  const billRow = requests.find((item) => item.id === billRequest.id)!;
  const ackAssistance = await call(api, origin, `/api/v1/staff/service-requests/${assistance.id}/action`, 200, "POST",
    { action: "acknowledge", expectedRevision: assistanceRow.revision }, String(receptionist.csrfToken), crypto.randomUUID());
  await call(api, origin, `/api/v1/staff/service-requests/${assistance.id}/action`, 200, "POST",
    { action: "complete", expectedRevision: Number(ackAssistance.revision) }, String(receptionist.csrfToken), crypto.randomUUID());
  const ackBill = await call(api, origin, `/api/v1/staff/service-requests/${billRequest.id}/action`, 200, "POST",
    { action: "acknowledge", expectedRevision: billRow.revision }, String(receptionist.csrfToken), crypto.randomUUID());
  const bill = await call(api, origin, `/api/v1/staff/billing/sessions/${String(session.id)}/request`, 201, "POST", {},
    String(receptionist.csrfToken), crypto.randomUUID());
  expect(await readTableStatus()).toBe("paying");
  await call(api, origin, "/api/v1/public/orders", 404, "POST", {
    locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
  }, undefined, crypto.randomUUID());
  await call(api, origin, `/api/v1/staff/service-requests/${billRequest.id}/action`, 200, "POST",
    { action: "complete", expectedRevision: Number(ackBill.revision) }, String(receptionist.csrfToken), crypto.randomUUID());

  const billId = String(bill.billId);
  const beforePayment = await call(api, origin, `/api/v1/staff/billing/${billId}`, 200);
  const billDetail = beforePayment.bill as { totalSatang: number };
  const payment = await call(api, origin, `/api/v1/staff/billing/${billId}/payments`, 201, "POST", {
    method: "cash", claimedAmountSatang: billDetail.totalSatang, transactionReference: null,
  }, String(receptionist.csrfToken), crypto.randomUUID());
  const portions = beforePayment.portions as Array<{ id: string; amountSatang: number }>;
  expect(portions).toHaveLength(1);
  const managerVerifier = await login("dev-manager");
  await call(api, origin, `/api/v1/staff/payments/${String(payment.paymentId)}/verify`, 200, "POST", {
    expectedRevision: 1, portionId: portions[0]!.id, amountSatang: portions[0]!.amountSatang,
    tipSatang: 0, receivedAmountSatang: portions[0]!.amountSatang,
  }, String(managerVerifier.csrfToken));
  const settled = await call(api, origin, `/api/v1/staff/billing/${billId}`, 200);
  expect((settled.bill as { status: string }).status).toBe("settled");
  expect(await readTableStatus()).toBe("paid");
  expect((settled.payments as Array<{ id: string; status: string }>).find((item) => item.id === payment.paymentId)?.status).toBe("verified");
  const requestHistory = await call(api, origin, "/api/v1/staff/service-requests", 200);
  expect((requestHistory.requests as Array<{ id: string; status: string }>).find((item) => item.id === assistance.id)?.status).toBe("completed");
  expect((requestHistory.requests as Array<{ id: string; status: string }>).find((item) => item.id === billRequest.id)?.status).toBe("completed");

  const departureStaff = await login("dev-staff");
  await call(api, origin, `/api/v1/staff/dining-sessions/${String(session.id)}/close`, 200, "POST",
    { expectedRevision: 1 }, String(departureStaff.csrfToken));
  const cleaning = await call(api, origin, "/api/v1/staff/tables/cleaning", 200);
  const dirty = (cleaning.tables as Array<{ id: string; status: string; revision: number }>).find((item) => item.id === table!.id);
  expect(dirty?.status).toBe("needs_cleaning");
  const started = await call(api, origin, `/api/v1/staff/tables/${table!.id}/status`, 200, "POST",
    { expectedRevision: dirty!.revision, nextStatus: "cleaning", reasonCode: "cleaning_started" }, String(departureStaff.csrfToken));
  await call(api, origin, `/api/v1/staff/tables/${table!.id}/status`, 200, "POST",
    { expectedRevision: Number(started.revision), nextStatus: "available", reasonCode: "cleaning_completed" }, String(departureStaff.csrfToken));
  const managerAtClose = await login("dev-manager");
  const finalLayout = await call(api, origin, "/api/v1/admin/zones", 200, "GET", undefined, String(managerAtClose.csrfToken));
  const finalTable = (finalLayout.zones as Array<{ tables: Array<{ id: string; status: string }> }>).flatMap((item) => item.tables).find((item) => item.id === table!.id);
  expect(finalTable?.status).toBe("available");
  const finalDay = await call(api, origin, "/api/v1/staff/service-days/current", 200);
  expect((finalDay.serviceDay as Json).id).toBe(serviceDayId);
});
