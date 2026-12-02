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
  const owner = await login("dev-owner");
  const waterSuffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8);
  const waterNameTh = `น้ำดื่มจำลอง ${waterSuffix}`;
  const waterNameEn = `Synthetic bottled water ${waterSuffix}`;
  const waterDraft = await call(api, origin, "/api/v1/admin/menu/items", 201, "POST", {
    slug: `synthetic-water-${waterSuffix}`, categoryId: "cat-non-coffee", price: "38.00", preparationStation: "beverage",
    available: true, soldOut: false, imageId: null, optionChoices: [],
    translations: [
      { locale: "th-TH", name: waterNameTh, description: "รายการน้ำดื่มสังเคราะห์", allergenNote: null },
      { locale: "en", name: waterNameEn, description: "Synthetic water menu item", allergenNote: null },
    ],
  }, String(owner.csrfToken));
  for (const action of ["review", "approve", "publish"]) {
    await call(api, origin, `/api/v1/admin/menu/items/${String(waterDraft.id)}/${action}`, 200, "POST",
      { expectedRevision: 1 }, String(owner.csrfToken));
  }
  const settingsSnapshot = await call(api, origin, "/api/v1/admin/restaurant-settings", 200);
  const latestSettings = (settingsSnapshot.latest as { settings: Json } | null)?.settings ?? {
    displayNameTh: null, displayNameEn: null, phone: null, email: null, addressTh: null, addressEn: null, directionsUrl: null,
    openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown", opensAt: null, closesAt: null })),
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null }, enabledLanguages: ["th", "en"],
    orderingDeviceLimit: 20, reservationRequestsEnabled: false, paymentPolicy: { acceptedMethods: ["cash"], officialQrMediaAssetId: null, vatRatePercent: null }, emailNotificationsEnabled: false, lineNotificationsEnabled: false,
    privacyContact: null, privacyNoticeUrl: null, icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  };
  const openingHours = Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "closed", opensAt: null, closesAt: null }));
  const serviceProfile = {
    ...latestSettings,
    displayNameTh: "ร้านจำลองสำหรับทดสอบ",
    openingHours,
    icePolicy: { mode: "included" },
    takeawayPackagingPolicy: { mode: "menu_item", menuItemId: "item-sample-coffee" },
  };
  const profileDraft = await call(api, origin, "/api/v1/admin/restaurant-settings/drafts", 201, "POST", {
    expectedRevision: Number(settingsSnapshot.latestRevision), settings: serviceProfile,
  }, String(owner.csrfToken));
  const profileRevision = Number(profileDraft.revision);
  await call(api, origin, `/api/v1/admin/restaurant-settings/${profileRevision}/verify`, 200, "POST",
    { expectedRevision: profileRevision }, String(owner.csrfToken));
  await call(api, origin, `/api/v1/admin/restaurant-settings/${profileRevision}/approve`, 200, "POST",
    { expectedRevision: profileRevision }, String(owner.csrfToken));
  await call(api, origin, `/api/v1/admin/restaurant-settings/${profileRevision}/publish`, 200, "POST",
    { expectedRevision: profileRevision }, String(owner.csrfToken));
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
  const menu = await call(api, origin, "/api/v1/public/menu?locale=th-TH", 200);
  const coffee = (menu.items as Array<{ id: string; name: string; priceSatang: number }>).find((item) => item.id === "item-sample-coffee");
  expect(coffee).toBeTruthy();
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
  const staffOrder = await call(api, origin, `/api/v1/staff/dining-sessions/${String(session.id)}/orders`, 201, "POST", {
    locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }],
  }, String(manager.csrfToken), crypto.randomUUID());
  expect(staffOrder.totalSatang).toBe(coffee!.priceSatang);

  await call(api, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 200, "POST");
  const customerBeforeOrder = await call(api, origin, "/api/v1/public/dining/current", 200);
  expect((customerBeforeOrder.orders as Array<{ orderId: string }>).some((item) => item.orderId === staffOrder.id)).toBe(false);
  expect(customerBeforeOrder.totalSatang).toBe(0);
  const order = await call(api, origin, "/api/v1/public/orders", 201, "POST", {
    locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }, { itemId: "item-sample-coffee", quantity: 1 }],
  }, undefined, crypto.randomUUID());

  const secondGuest = await browser.newContext();
  await call(secondGuest.request, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 200, "POST");
  const shared = await call(secondGuest.request, origin, "/api/v1/public/dining/current", 200);
  expect((shared.orders as Array<{ orderId: string }>).some((item) => item.orderId === order.id)).toBe(true);
  expect((shared.orders as Array<{ orderId: string }>).some((item) => item.orderId === staffOrder.id)).toBe(false);
  expect(shared.totalSatang).toBe(order.totalSatang);

  await page.goto(`/order/${table!.qrLocator}`);
  await expect(page.getByRole("heading", { name: `โต๊ะ ${table!.displayId}` })).toBeVisible();
  const serviceArea = page.locator(".guest-order__services");
  await serviceArea.getByRole("button", { name: "ขอความช่วยเหลือ" }).click();
  await expect(serviceArea.getByRole("status")).toContainText("ส่งคำขอให้พนักงานแล้ว");
  await serviceArea.getByRole("button", { name: "ขอจานเพิ่ม" }).click();
  await expect(serviceArea.getByRole("status")).toContainText("ส่งคำขอให้พนักงานแล้ว");
  await serviceArea.getByRole("button", { name: "ขอช้อนส้อมเพิ่ม" }).click();
  await expect(serviceArea.getByRole("status")).toContainText("ส่งคำขอให้พนักงานแล้ว");
  await expect(serviceArea.getByRole("button", { name: "ขอน้ำแข็ง · รวมแล้ว" })).toBeEnabled();
  await serviceArea.getByRole("button", { name: "ขอน้ำแข็ง · รวมแล้ว" }).click();
  await expect(serviceArea.getByRole("status")).toContainText("ส่งคำขอให้พนักงานแล้ว");
  await serviceArea.getByRole("button", { name: new RegExp(`เพิ่ม ${coffee!.name}`) }).click();
  await expect(serviceArea.getByRole("status")).toContainText("เพิ่มรายการแล้ว");
  const waterItem = page.locator(".guest-order__item").filter({ has: page.getByRole("heading", { name: waterNameTh }) });
  await waterItem.getByRole("button", { name: "เพิ่มรายการ" }).click();
  await expect(page.locator(".guest-order__checkout")).toContainText("133.00");
  await page.getByRole("button", { name: "ส่งรายการให้พนักงาน" }).click();
  await expect(page.getByRole("status").filter({ hasText: /ส่งรายการแล้ว/ })).toBeVisible();
  const currentAfterPolicyOrder = await call(api, origin, "/api/v1/public/dining/current", 200);
  const policyOrder = (currentAfterPolicyOrder.orders as Array<{ orderId: string; items: Array<{ menuItemId: string; lineTotalSatang: number }> }>).find((candidate) =>
    candidate.orderId !== String(order.id) && candidate.items.some((line) => line.menuItemId === coffee!.id));
  expect(policyOrder?.items.find((line) => line.menuItemId === coffee!.id)?.lineTotalSatang).toBe(coffee!.priceSatang);
  expect(policyOrder?.items.find((line) => line.menuItemId === waterDraft.id)?.lineTotalSatang).toBe(3800);

  const packagingOwner = await login("dev-owner");
  const includedPackaging = await call(api, origin, "/api/v1/admin/restaurant-settings/drafts", 201, "POST", {
    expectedRevision: profileRevision,
    settings: { ...serviceProfile, takeawayPackagingPolicy: { mode: "included" } },
  }, String(packagingOwner.csrfToken));
  const includedPackagingRevision = Number(includedPackaging.revision);
  await call(api, origin, `/api/v1/admin/restaurant-settings/${includedPackagingRevision}/verify`, 200, "POST",
    { expectedRevision: includedPackagingRevision }, String(packagingOwner.csrfToken));
  await call(api, origin, `/api/v1/admin/restaurant-settings/${includedPackagingRevision}/approve`, 200, "POST",
    { expectedRevision: includedPackagingRevision }, String(packagingOwner.csrfToken));
  await call(api, origin, `/api/v1/admin/restaurant-settings/${includedPackagingRevision}/publish`, 200, "POST",
    { expectedRevision: includedPackagingRevision }, String(packagingOwner.csrfToken));
  await page.reload();
  await serviceArea.getByRole("button", { name: "ขอบรรจุภัณฑ์กลับบ้าน · รวมแล้ว" }).click();
  await expect(serviceArea.getByRole("status")).toContainText("ส่งคำขอให้พนักงานแล้ว");
  await serviceArea.getByRole("button", { name: "ขอเรียกเก็บเงิน" }).click();
  await expect(serviceArea.getByRole("status")).toContainText("ส่งคำขอให้พนักงานแล้ว");
  const guestRequests = await call(api, origin, "/api/v1/public/service-requests", 200);
  const guestRequestRows = guestRequests.requests as Array<{ id: string; type: string; pricingState: string }>;
  const assistance = guestRequestRows.find((item) => item.type === "assistance")!;
  const plates = guestRequestRows.find((item) => item.type === "plates")!;
  const utensils = guestRequestRows.find((item) => item.type === "utensils")!;
  const iceRequest = guestRequestRows.find((item) => item.type === "ice")!;
  const packaging = guestRequestRows.find((item) => item.type === "takeaway_packaging")!;
  const billRequest = guestRequestRows.find((item) => item.type === "bill")!;
  expect(iceRequest.pricingState).toBe("no_charge");
  expect(packaging.pricingState).toBe("no_charge");

  await page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-staff" }),
    });
    if (!response.ok) throw new Error(`Could not sign in the synthetic receptionist (${response.status}).`);
  });
  await page.goto("/staff/");
  await page.getByRole("button", { name: "คำขอที่โต๊ะ" }).click();
  await expect(page.getByRole("heading", { name: "คำขอบริการที่โต๊ะ" })).toBeVisible();
  for (const label of ["ขอจานเพิ่ม", "ขอช้อนส้อมเพิ่ม", "ขอบรรจุภัณฑ์กลับบ้าน"]) {
    const card = page.locator(".staff-service-request").filter({ has: page.getByRole("heading", { name: label, exact: true }) });
    await expect(card).toHaveCount(1);
    await card.getByRole("button", { name: "รับทราบ", exact: true }).click();
    await expect(card).toContainText("รับทราบแล้ว");
    await card.getByRole("button", { name: "ทำเครื่องหมายว่าเสร็จ", exact: true }).click();
    await expect(card).toContainText("เสร็จแล้ว");
  }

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
  const staffBeverage = (beverageQueue.items as Array<{ id: string; orderId: string; revision: number }>)
    .find((item) => item.orderId === staffOrder.id);
  expect(staffBeverage).toBeTruthy();
  let staffBeverageRevision = staffBeverage!.revision;
  for (const action of ["accept", "start", "ready", "delivered"] as const) {
    const updated = await call(api, origin, `/api/v1/staff/beverages/items/${staffBeverage!.id}/transition`, 200, "POST",
      { expectedRevision: staffBeverageRevision, action }, String(receptionist.csrfToken));
    staffBeverageRevision = Number(updated.revision);
  }
  let beverageRevision = beverage!.revision;
  for (const action of ["accept", "start", "ready", "delivered"] as const) {
    const updated = await call(api, origin, `/api/v1/staff/beverages/items/${beverage!.id}/transition`, 200, "POST",
      { expectedRevision: beverageRevision, action }, String(receptionist.csrfToken));
    beverageRevision = Number(updated.revision);
  }
  const policyBeverageQueue = await call(api, origin, "/api/v1/staff/beverages/orders", 200);
  const policyBeverages = (policyBeverageQueue.items as Array<{ id: string; orderId: string; revision: number }>)
    .filter((item) => item.orderId === policyOrder!.orderId);
  expect(policyBeverages).toHaveLength(2);
  for (const policyBeverage of policyBeverages) {
    let revision = policyBeverage.revision;
    for (const action of ["accept", "start", "ready", "delivered"] as const) {
      const updated = await call(api, origin, `/api/v1/staff/beverages/items/${policyBeverage.id}/transition`, 200, "POST",
        { expectedRevision: revision, action }, String(receptionist.csrfToken));
      revision = Number(updated.revision);
    }
  }

  const queue = await call(api, origin, "/api/v1/staff/service-requests", 200);
  const requests = queue.requests as Array<{ id: string; status: string; revision: number }>;
  const assistanceRow = requests.find((item) => item.id === assistance.id)!;
  const iceRow = requests.find((item) => item.id === iceRequest.id)!;
  const billRow = requests.find((item) => item.id === billRequest.id)!;
  const ackAssistance = await call(api, origin, `/api/v1/staff/service-requests/${assistance.id}/action`, 200, "POST",
    { action: "acknowledge", expectedRevision: assistanceRow.revision }, String(receptionist.csrfToken), crypto.randomUUID());
  await call(api, origin, `/api/v1/staff/service-requests/${assistance.id}/action`, 200, "POST",
    { action: "complete", expectedRevision: Number(ackAssistance.revision) }, String(receptionist.csrfToken), crypto.randomUUID());
  const ackIce = await call(api, origin, `/api/v1/staff/service-requests/${iceRequest.id}/action`, 200, "POST",
    { action: "acknowledge", expectedRevision: iceRow.revision }, String(receptionist.csrfToken), crypto.randomUUID());
  await call(api, origin, `/api/v1/staff/service-requests/${iceRequest.id}/action`, 200, "POST",
    { action: "complete", expectedRevision: Number(ackIce.revision) }, String(receptionist.csrfToken), crypto.randomUUID());
  const ackBill = await call(api, origin, `/api/v1/staff/service-requests/${billRequest.id}/action`, 200, "POST",
    { action: "acknowledge", expectedRevision: billRow.revision }, String(receptionist.csrfToken), crypto.randomUUID());
  const bill = await call(api, origin, `/api/v1/staff/billing/sessions/${String(session.id)}/request`, 201, "POST", {},
    String(receptionist.csrfToken), crypto.randomUUID());
  expect(await readTableStatus()).toBe("paying");
  await call(api, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 404, "POST");
  await call(api, origin, "/api/v1/public/orders", 404, "POST", {
    locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
  }, undefined, crypto.randomUUID());
  await call(api, origin, `/api/v1/staff/service-requests/${billRequest.id}/action`, 200, "POST",
    { action: "complete", expectedRevision: Number(ackBill.revision) }, String(receptionist.csrfToken), crypto.randomUUID());

  const billId = String(bill.billId);
  const beforePayment = await call(api, origin, `/api/v1/staff/billing/${billId}`, 200);
  const billDetail = beforePayment.bill as { subtotalSatang: number; discountSatang: number; totalSatang: number };
  const billLines = beforePayment.lines as Array<{ totalSatang: number }>;
  expect(billLines.reduce((sum, line) => sum + line.totalSatang, 0)).toBe(billDetail.subtotalSatang);
  expect(billDetail.subtotalSatang - billDetail.discountSatang).toBe(billDetail.totalSatang);
  await call(secondGuest.request, origin, `/api/v1/staff/billing/${billId}`, 401);
  const staffBillLine = (beforePayment.lines as Array<{ id: string; totalSatang: number }>).find((line) => line.id === staffBeverage!.id);
  expect(staffBillLine?.totalSatang).toBe(coffee!.priceSatang);
  const payment = await call(api, origin, `/api/v1/staff/billing/${billId}/payments`, 201, "POST", {
    method: "cash", claimedAmountSatang: billDetail.totalSatang, transactionReference: null,
  }, String(receptionist.csrfToken), crypto.randomUUID());
  const portions = beforePayment.portions as Array<{ id: string; amountSatang: number }>;
  expect(portions).toHaveLength(1);
  const managerVerifier = await login("dev-manager");
  const verification = await call(api, origin, `/api/v1/staff/payments/${String(payment.paymentId)}/verify`, 200, "POST", {
    expectedRevision: 1, portionId: portions[0]!.id, amountSatang: portions[0]!.amountSatang,
    tipSatang: 0, receivedAmountSatang: portions[0]!.amountSatang,
  }, String(managerVerifier.csrfToken));
  const receipt = await call(api, origin, `/api/v1/staff/payments/${String(payment.paymentId)}/receipt`, 200);
  const receiptSnapshot = receipt.snapshot as {
    schemaVersion: number; documentType: string; isTaxDocument: boolean; timezone: string;
    bill: { reference: string; currency: string; subtotalSatang: number; discountSatang: number; totalSatang: number };
    lines: Array<{ name: string; quantity: number; unitPriceSatang: number; totalSatang: number }>;
    payment: { method: string; billAmountSatang: number; tipSatang: number; receivedAmountSatang: number; changeSatang: number };
  };
  await call(secondGuest.request, origin, `/api/v1/staff/payments/${String(payment.paymentId)}/receipt`, 401);
  expect(receipt.receiptReference).toMatch(/^REC-[0-9]{8}-[0-9]{4}$/);
  expect(verification.receiptReference).toBe(receipt.receiptReference);
  expect(receiptSnapshot).toMatchObject({
    schemaVersion: 1, documentType: "ordinary_receipt", isTaxDocument: false, timezone: "Asia/Bangkok",
    bill: { reference: bill.reference, currency: "THB", totalSatang: billDetail.totalSatang },
    payment: { method: "cash", billAmountSatang: portions[0]!.amountSatang, tipSatang: 0,
      receivedAmountSatang: portions[0]!.amountSatang, changeSatang: 0 },
  });
  expect(receiptSnapshot.lines.reduce((sum, line) => sum + line.totalSatang, 0))
    .toBe(receiptSnapshot.bill.subtotalSatang);
  expect(receiptSnapshot.bill.subtotalSatang - receiptSnapshot.bill.discountSatang)
    .toBe(receiptSnapshot.bill.totalSatang);
  expect(receiptSnapshot.payment.billAmountSatang + receiptSnapshot.payment.changeSatang)
    .toBe(receiptSnapshot.payment.receivedAmountSatang);
  const settled = await call(api, origin, `/api/v1/staff/billing/${billId}`, 200);
  expect((settled.bill as { status: string }).status).toBe("settled");
  expect(await readTableStatus()).toBe("paid");
  await call(api, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 404, "POST");
  expect((settled.payments as Array<{ id: string; status: string }>).find((item) => item.id === payment.paymentId)?.status).toBe("verified");
  const requestHistory = await call(api, origin, "/api/v1/staff/service-requests", 200);
  const completedRequests = requestHistory.requests as Array<{ id: string; status: string }>;
  for (const request of [assistance, plates, utensils, iceRequest, packaging, billRequest]) {
    expect(completedRequests.find((item) => item.id === request.id)?.status).toBe("completed");
  }

  const departureStaff = await login("dev-staff");
  await call(api, origin, `/api/v1/staff/dining-sessions/${String(session.id)}/close`, 200, "POST",
    { expectedRevision: 1 }, String(departureStaff.csrfToken));
  await call(secondGuest.request, origin, "/api/v1/public/dining/current", 404);
  await call(secondGuest.request, origin, "/api/v1/public/orders", 404, "POST", {
    locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
  }, undefined, crypto.randomUUID());
  const cleaning = await call(api, origin, "/api/v1/staff/tables/cleaning", 200);
  const dirty = (cleaning.tables as Array<{ id: string; status: string; revision: number }>).find((item) => item.id === table!.id);
  expect(dirty?.status).toBe("needs_cleaning");
  await call(api, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 404, "POST");
  const started = await call(api, origin, `/api/v1/staff/tables/${table!.id}/status`, 200, "POST",
    { expectedRevision: dirty!.revision, nextStatus: "cleaning", reasonCode: "cleaning_started" }, String(departureStaff.csrfToken));
  await call(api, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 404, "POST");
  await call(api, origin, `/api/v1/staff/tables/${table!.id}/status`, 200, "POST",
    { expectedRevision: Number(started.revision), nextStatus: "available", reasonCode: "cleaning_completed" }, String(departureStaff.csrfToken));
  await call(api, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 404, "POST");
  const managerAtClose = await login("dev-manager");
  const replacementSession = await call(api, origin, "/api/v1/staff/dining-sessions", 201, "POST", {
    partySize: 2, tableIds: [table!.id],
  }, String(managerAtClose.csrfToken));
  await call(secondGuest.request, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 200, "POST");
  const replacementSummary = await call(secondGuest.request, origin, "/api/v1/public/dining/current", 200);
  expect((replacementSummary.orders as Array<{ orderId: string }>).some((item) => item.orderId === order.id)).toBe(false);
  expect(replacementSummary.totalSatang).toBe(0);
  expect(replacementSession.id).not.toBe(session.id);
  await call(api, origin, `/api/v1/staff/dining-sessions/${String(replacementSession.id)}/close`, 200, "POST",
    { expectedRevision: 1 }, String(managerAtClose.csrfToken));
  const replacementCleaning = await call(api, origin, "/api/v1/staff/tables/cleaning", 200);
  const replacementDirty = (replacementCleaning.tables as Array<{ id: string; status: string; revision: number }>).find((item) => item.id === table!.id)!;
  expect(replacementDirty.status).toBe("needs_cleaning");
  const replacementStarted = await call(api, origin, `/api/v1/staff/tables/${table!.id}/status`, 200, "POST",
    { expectedRevision: replacementDirty.revision, nextStatus: "cleaning", reasonCode: "cleaning_started" }, String(managerAtClose.csrfToken));
  await call(api, origin, `/api/v1/staff/tables/${table!.id}/status`, 200, "POST",
    { expectedRevision: Number(replacementStarted.revision), nextStatus: "available", reasonCode: "cleaning_completed" }, String(managerAtClose.csrfToken));
  await call(api, origin, `/api/v1/public/tables/${table!.qrLocator}/resolve`, 404, "POST");
  await secondGuest.close();
  const finalLayout = await call(api, origin, "/api/v1/admin/zones", 200, "GET", undefined, String(managerAtClose.csrfToken));
  const finalTable = (finalLayout.zones as Array<{ tables: Array<{ id: string; status: string }> }>).flatMap((item) => item.tables).find((item) => item.id === table!.id);
  expect(finalTable?.status).toBe("available");
  const finalDay = await call(api, origin, "/api/v1/staff/service-days/current", 200);
  const openDay = finalDay.serviceDay as { id: string; status: string; revision: number; openedAt: string };
  expect(openDay).toMatchObject({ id: serviceDayId, status: "open" });
  const verifiedRecoveryPayment = (finalDay.recoveryPayments as Array<{
    paymentId: string; verifiedAt: string; recovery: Json | null;
  }>).find((item) => item.paymentId === String(payment.paymentId));
  expect(verifiedRecoveryPayment).toBeTruthy();
  const paperReference = `RD-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const recoveryKey = `restaurant-day-recovery-${crypto.randomUUID()}`;
  const originalOccurredAt = new Date((Date.parse(openDay.openedAt) + Date.parse(verifiedRecoveryPayment!.verifiedAt)) / 2).toISOString();
  const recovered = await call(api, origin, `/api/v1/staff/service-days/${serviceDayId}/recoveries`, 201, "POST", {
    paymentId: String(payment.paymentId), paperReference, originalOccurredAt,
  }, String(managerAtClose.csrfToken), recoveryKey);
  expect(recovered.created).toBe(true);
  expect(recovered.record).toMatchObject({
    serviceDayId, paymentId: String(payment.paymentId), paperReference, originalOccurredAt,
  });
  const recoveryReplay = await call(api, origin, `/api/v1/staff/service-days/${serviceDayId}/recoveries`, 200, "POST", {
    paymentId: String(payment.paymentId), paperReference, originalOccurredAt,
  }, String(managerAtClose.csrfToken), recoveryKey);
  expect(recoveryReplay.created).toBe(false);
  await call(api, origin, `/api/v1/staff/service-days/${serviceDayId}/recoveries`, 409, "POST", {
    paymentId: String(payment.paymentId), paperReference, originalOccurredAt,
  }, String(managerAtClose.csrfToken), `duplicate-recovery-${crypto.randomUUID()}`);
  const recoveredDay = await call(api, origin, "/api/v1/staff/service-days/current", 200);
  const recordedRecovery = (recoveredDay.recoveryPayments as Array<{
    paymentId: string; receivedSatang: number; recovery: Json | null;
  }>).find((item) => item.paymentId === String(payment.paymentId));
  expect(recordedRecovery?.recovery).toMatchObject({ paperReference, originalOccurredAt });
  expect(recordedRecovery?.receivedSatang).toBe(billDetail.totalSatang);
  const cashReconciliation = (recoveredDay.reconciliations as Array<{
    method: string; expectedPaymentCount: number; expectedSatang: number; status: string;
  }>).find((item) => item.method === "cash");
  expect(cashReconciliation).toMatchObject({
    expectedPaymentCount: 1, expectedSatang: billDetail.totalSatang, status: "required",
  });
  const reconciliation = await call(api, origin, `/api/v1/staff/service-days/${serviceDayId}/reconcile`, 201, "POST", {
    method: "cash", expectedRevision: 0, expectedPaymentCount: cashReconciliation!.expectedPaymentCount,
    expectedSatang: cashReconciliation!.expectedSatang, countedSatang: billDetail.totalSatang, varianceReason: "",
  }, String(managerAtClose.csrfToken), crypto.randomUUID());
  expect(reconciliation.created).toBe(true);
  expect(await call(api, origin, `/api/v1/staff/payments/${String(payment.paymentId)}/receipt`, 200)).toEqual(receipt);
  const closedDay = await call(api, origin, `/api/v1/staff/service-days/${serviceDayId}/close`, 200, "POST", {
    expectedRevision: openDay.revision,
  }, String(managerAtClose.csrfToken));
  expect((closedDay.serviceDay as Json).status).toBe("closed");
});
