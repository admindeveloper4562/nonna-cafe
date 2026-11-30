import { expect, test, type APIRequestContext } from "@playwright/test";

type Json = Record<string, unknown>;
type TableRow = { id: string; displayId: string; qrLocator: string; status: string };

async function call(
  api: APIRequestContext,
  origin: string,
  path: string,
  expected: number,
  method = "GET",
  body?: Json,
  csrf?: string,
  key?: string,
): Promise<Json> {
  const headers: Record<string, string> = { Accept: "application/json", Origin: origin };
  if (body) headers["Content-Type"] = "application/json";
  if (csrf) headers["X-CSRF-Token"] = csrf;
  if (key) headers["Idempotency-Key"] = key;
  const response = await api.fetch(`${origin}${path}`, { method, headers, ...(body ? { data: body } : {}) });
  const payload = await response.json().catch(() => ({})) as Json;
  expect(response.status(), `${method} ${path}: ${JSON.stringify(payload)}`).toBe(expected);
  return payload;
}

test("one combined-table bill moves every allocated table through paying to paid", async ({ page }) => {
  await page.goto("/menu");
  const origin = new URL(page.url()).origin;
  const api = page.request;
  const login = async (userId: string) => call(api, origin, "/api/v1/auth/dev/session", 201, "POST", { userId });

  const manager = await login("dev-manager");
  const csrf = String(manager.csrfToken);
  const prefix = `CB${crypto.randomUUID().replaceAll("-", "").slice(0, 4).toUpperCase()}`;
  const zone = await call(api, origin, "/api/v1/admin/zones", 201, "POST", {
    prefix, nameTh: "โซนโต๊ะรวมจำลอง", nameEn: "Synthetic combined-table zone", capacity: 4,
  }, csrf);
  const first = await call(api, origin, `/api/v1/admin/zones/${String(zone.id)}/tables`, 201, "POST", {
    tableNumber: 1, capacity: 2, layoutX: 35, layoutY: 50,
  }, csrf) as TableRow;
  const second = await call(api, origin, `/api/v1/admin/zones/${String(zone.id)}/tables`, 201, "POST", {
    tableNumber: 2, capacity: 2, layoutX: 65, layoutY: 50,
  }, csrf) as TableRow;
  await call(api, origin, "/api/v1/admin/table-compatibility", 201, "POST", {
    tableId: first.id, compatibleTableId: second.id,
  }, csrf);

  const receptionist = await login("dev-staff");
  const session = await call(api, origin, "/api/v1/staff/dining-sessions", 201, "POST", {
    partySize: 3, tableIds: [first.id, second.id],
  }, String(receptionist.csrfToken));
  const readTableStates = async () => {
    const operations = await call(api, origin, "/api/v1/staff/tables/cleaning", 200);
    const rows = operations.tables as TableRow[];
    return [first, second].map((table) => rows.find((row) => row.id === table.id)?.status);
  };
  expect(await readTableStates()).toEqual(["occupied", "occupied"]);

  await call(api, origin, `/api/v1/public/tables/${first.qrLocator}/resolve`, 200, "POST");
  const order = await call(api, origin, "/api/v1/public/orders", 201, "POST", {
    locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
  }, undefined, crypto.randomUUID());
  const cook = await login("dev-cook");
  const kitchen = await call(api, origin, "/api/v1/staff/kitchen/orders", 200);
  const item = (kitchen.items as Array<{ id: string; orderId: string; revision: number }>).find((row) => row.orderId === order.id);
  expect(item).toBeTruthy();
  await call(api, origin, `/api/v1/staff/kitchen/items/${item!.id}/transition`, 200, "POST", {
    expectedRevision: item!.revision, action: "accept",
  }, String(cook.csrfToken));

  const billOperator = await login("dev-staff");
  const bill = await call(api, origin, `/api/v1/staff/billing/sessions/${String(session.id)}/request`, 201, "POST", {},
    String(billOperator.csrfToken), crypto.randomUUID());
  expect(await readTableStates()).toEqual(["paying", "paying"]);
  const detail = await call(api, origin, `/api/v1/staff/billing/${String(bill.billId)}`, 200);
  expect((detail.bill as Json).sessionId).toBe(session.id);
  const portions = detail.portions as Array<{ id: string; amountSatang: number }>;
  expect(portions).toHaveLength(1);
  const payment = await call(api, origin, `/api/v1/staff/billing/${String(bill.billId)}/payments`, 201, "POST", {
    method: "cash", claimedAmountSatang: portions[0]!.amountSatang, transactionReference: null,
  }, String(billOperator.csrfToken), crypto.randomUUID());

  const verifyingManager = await login("dev-manager");
  await call(api, origin, `/api/v1/staff/payments/${String(payment.paymentId)}/verify`, 200, "POST", {
    expectedRevision: 1, portionId: portions[0]!.id, amountSatang: portions[0]!.amountSatang,
    tipSatang: 0, receivedAmountSatang: portions[0]!.amountSatang,
  }, String(verifyingManager.csrfToken));
  const settled = await call(api, origin, `/api/v1/staff/billing/${String(bill.billId)}`, 200);
  expect((settled.bill as Json).status).toBe("settled");
  expect(await readTableStates()).toEqual(["paid", "paid"]);
});
