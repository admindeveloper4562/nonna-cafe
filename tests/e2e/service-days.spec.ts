import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

const require = createRequire(import.meta.url);
const wrangler = require.resolve("wrangler");

function localSql(sql: string) {
  const output = execFileSync(process.execPath, [wrangler, "d1", "execute", "nonna-local", "--local", "--persist-to", ".local/e2e-state", `--command=${sql}`, "--json"], {
    cwd: process.cwd(), encoding: "utf8", stdio: "pipe", timeout: 20_000,
  });
  return JSON.parse(output) as Array<{ results?: Array<Record<string, unknown>> }>;
}

// A retry reuses this synthetic database and would duplicate the day’s settlements.
test.describe.configure({ retries: 0 });

test("an open service day spans Bangkok midnight and attributes late payments with their UTC time", async ({ page }) => {
  const openedAt = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const businessDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(openedAt));
  const dayId = randomUUID();
  const operationId = randomUUID();
  localSql(`INSERT INTO service_days
    (id,business_date,status,revision,is_synthetic,opened_by,opened_at,closing_started_by,closing_started_at,
      closed_by,closed_at,last_operation_id,created_at,updated_at)
    VALUES ('${dayId}','${businessDate}','open',1,1,'dev-manager','${openedAt}',NULL,NULL,NULL,NULL,
      '${operationId}','${openedAt}','${openedAt}')`);

  await page.goto("/staff/");
  const managerLogin = await page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-manager" }),
    });
    return { status: response.status, body: await response.json() as { csrfToken: string } };
  });
  expect(managerLogin.status).toBe(201);
  await page.reload();

  const serviceDayResponsePromise = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/v1/staff/service-days/current" && response.request().method() === "GET");
  await page.getByRole("button", { name: "วันบริการ" }).click();
  const serviceDayResponse = await serviceDayResponsePromise;
  expect(serviceDayResponse.status()).toBe(200);
  const serviceDaySnapshot = await serviceDayResponse.json() as {
    serviceDay: { id: string; businessDate: string; status: string } | null;
  };
  expect(serviceDaySnapshot.serviceDay).toMatchObject({ id: dayId, businessDate, status: "open" });
  await expect(page.getByRole("heading", { name: "วันบริการ" })).toBeVisible();
  await expect(page.getByText("สถานะปัจจุบัน", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "เปิดให้บริการ" })).toBeVisible();

  const flow = await page.evaluate(async () => {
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
      if (response.status !== expected) throw new Error(`${label}: expected ${expected}, received ${response.status}: ${JSON.stringify(response.body)}`);
      return response.body;
    };

    const opened = requireStatus(await call("/api/v1/staff/service-days/current"), 200, "read opened service day");
    const serviceDay = opened.serviceDay as { id: string; businessDate: string; status: string; revision: number; openedBy: string; openedAt: string };
    if (serviceDay.status !== "open") throw new Error("The synthetic service day did not remain open.");
    const firstValidPaperSecond = Math.ceil(Date.parse(serviceDay.openedAt) / 1000) * 1000;
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, firstValidPaperSecond - Date.now())));

    const manager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    let managerCsrf = String(manager.csrfToken);
    const prefix = `R${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "โซนกระทบยอดจำลอง", nameEn: "Synthetic reconciliation zone", capacity: 4,
    }, managerCsrf), 201, "create synthetic zone");
    const table = requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50,
    }, managerCsrf), 201, "create synthetic table");
    const session = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", {
      partySize: 2, tableIds: [table.id],
    }, managerCsrf), 201, "seat synthetic guests");
    requireStatus(await call(`/api/v1/public/tables/${String(table.qrLocator)}/resolve`, "POST"), 200, "resolve occupied table QR");
    const order = requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [
        { itemId: "item-sample-thai-dish", quantity: 1 },
        { itemId: "item-sample-coffee", quantity: 1 },
      ],
    }, undefined, crypto.randomUUID()), 201, "submit synthetic food and beverage order");

    const cook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
    const kitchen = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read kitchen queue");
    const food = (kitchen.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!food) throw new Error("The synthetic food item was not routed to the kitchen.");
    requireStatus(await call(`/api/v1/staff/kitchen/items/${food.id}/transition`, "POST", {
      expectedRevision: food.revision, action: "accept",
    }, String(cook.csrfToken)), 200, "accept synthetic food");

    const beverageStaff = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "beverage staff login");
    const beverageQueue = requireStatus(await call("/api/v1/staff/beverages/orders"), 200, "read beverage queue");
    const beverage = (beverageQueue.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!beverage) throw new Error("The synthetic beverage item was not routed to the beverage queue.");
    requireStatus(await call(`/api/v1/staff/beverages/items/${beverage.id}/transition`, "POST", {
      expectedRevision: beverage.revision, action: "accept",
    }, String(beverageStaff.csrfToken)), 200, "accept synthetic beverage");

    const billingManager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "billing manager login");
    managerCsrf = String(billingManager.csrfToken);
    const bill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, managerCsrf, crypto.randomUUID()), 201, "request synthetic bill");
    const billId = String(bill.billId);
    const initial = requireStatus(await call(`/api/v1/staff/billing/${billId}`), 200, "read initial bill");
    const initialBill = initial.bill as { revision: number; totalSatang: number };
    const discountAmountSatang = 500;
    const discountReason = "Synthetic acceptance test pre-payment discount";
    const discount = requireStatus(await call(`/api/v1/staff/billing/${billId}/discount`, "POST", {
      expectedRevision: initialBill.revision, amountSatang: discountAmountSatang, reason: discountReason,
    }, managerCsrf, crypto.randomUUID()), 201, "apply synthetic pre-payment discount");
    const discounted = requireStatus(await call(`/api/v1/staff/billing/${billId}`), 200, "read discounted bill");
    const discountedBill = discounted.bill as { totalSatang: number; discountSatang: number; revision: number };
    const adjustmentHistory = discounted.adjustments as Array<{
      id: string; amountSatang: number; reason: string; totalBeforeSatang: number; totalAfterSatang: number; actorId: string;
    }>;
    if (discountedBill.totalSatang !== initialBill.totalSatang - discountAmountSatang
      || discountedBill.discountSatang !== discountAmountSatang) {
      throw new Error("The persisted bill total did not reflect the pre-payment discount.");
    }
    if (adjustmentHistory.length !== 1 || adjustmentHistory[0]!.id !== discount.adjustmentId
      || adjustmentHistory[0]!.amountSatang !== discountAmountSatang || adjustmentHistory[0]!.reason !== discountReason
      || adjustmentHistory[0]!.totalBeforeSatang !== initialBill.totalSatang
      || adjustmentHistory[0]!.totalAfterSatang !== discountedBill.totalSatang
      || adjustmentHistory[0]!.actorId !== serviceDay.openedBy) {
      throw new Error("The bill adjustment history was not persisted with its synthetic manager reason.");
    }

    const payment = requireStatus(await call(`/api/v1/staff/billing/${billId}/payments`, "POST", {
      method: "cash", claimedAmountSatang: discountedBill.totalSatang, transactionReference: null,
    }, managerCsrf, crypto.randomUUID()), 201, "submit exact discounted cash amount");
    const paidBill = requireStatus(await call(`/api/v1/staff/billing/${billId}`), 200, "read payment portion");
    const portions = paidBill.portions as Array<{ id: string; amountSatang: number }>;
    if (portions.length !== 1 || portions[0]!.amountSatang !== discountedBill.totalSatang) {
      throw new Error("The discounted bill portion did not match its payable total.");
    }
    const verified = requireStatus(await call(`/api/v1/staff/payments/${String(payment.paymentId)}/verify`, "POST", {
      expectedRevision: 1, portionId: portions[0]!.id, amountSatang: discountedBill.totalSatang,
      tipSatang: 0, receivedAmountSatang: discountedBill.totalSatang,
    }, managerCsrf), 200, "verify exact discounted cash payment");
    if (verified.status !== "verified") throw new Error("The synthetic cash payment was not verified.");

    const workingCook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "kitchen completion login");
    const activeKitchen = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read accepted food while table is paying");
    const activeFood = (activeKitchen.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!activeFood) throw new Error("The accepted food item disappeared from the kitchen queue after bill request.");
    let foodRevision = activeFood.revision;
    for (const action of ["start", "ready"] as const) {
      const transition = requireStatus(await call(`/api/v1/staff/kitchen/items/${activeFood.id}/transition`, "POST", {
        expectedRevision: foodRevision, action,
      }, String(workingCook.csrfToken)), 200, `complete food ${action}`);
      foodRevision = Number(transition.revision);
    }
    const carrier = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-carrier" }), 201, "carrier login");
    const fulfillment = requireStatus(await call("/api/v1/staff/fulfillment/orders"), 200, "read food for delivery");
    const delivery = (fulfillment.items as Array<{ id: string; revision: number }>).find((item) => item.id === activeFood.id);
    if (!delivery) throw new Error("The ready synthetic food item was not available for delivery.");
    const pickup = requireStatus(await call(`/api/v1/staff/fulfillment/items/${delivery.id}/action`, "POST", {
      expectedRevision: delivery.revision, action: "pickup", quantity: 1,
    }, String(carrier.csrfToken)), 200, "pick up synthetic food");
    requireStatus(await call(`/api/v1/staff/fulfillment/items/${delivery.id}/action`, "POST", {
      expectedRevision: Number(pickup.revision), action: "deliver", quantity: 1,
    }, String(carrier.csrfToken)), 200, "deliver synthetic food");

    const receptionist = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "receptionist login");
    const beverageQueueAfterBill = requireStatus(await call("/api/v1/staff/beverages/orders"), 200, "read accepted beverage while table is paying");
    const activeBeverage = (beverageQueueAfterBill.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!activeBeverage) throw new Error("The accepted beverage item disappeared from its queue after bill request.");
    let beverageRevision = activeBeverage.revision;
    for (const action of ["start", "ready", "delivered"] as const) {
      const transition = requireStatus(await call(`/api/v1/staff/beverages/items/${activeBeverage.id}/transition`, "POST", {
        expectedRevision: beverageRevision, action,
      }, String(receptionist.csrfToken)), 200, `complete beverage ${action}`);
      beverageRevision = Number(transition.revision);
    }

    const closedSession = requireStatus(await call(`/api/v1/staff/dining-sessions/${String(session.id)}/close`, "POST", {
      expectedRevision: 1,
    }, String(receptionist.csrfToken)), 200, "receptionist records guest departure");
    const cleaningQueue = requireStatus(await call("/api/v1/staff/tables/cleaning"), 200, "read table cleaning queue");
    const cleaningTable = (cleaningQueue.tables as Array<{ id: string; status: string; revision: number }>).find((item) => item.id === table.id);
    if (!cleaningTable || cleaningTable.status !== "needs_cleaning") throw new Error("The departed synthetic table did not enter the cleaning queue.");
    const cleaning = requireStatus(await call(`/api/v1/staff/tables/${String(table.id)}/status`, "POST", {
      expectedRevision: cleaningTable.revision, nextStatus: "cleaning", reasonCode: "cleaning_started",
    }, String(receptionist.csrfToken)), 200, "receptionist starts table cleaning");
    const cleaned = requireStatus(await call(`/api/v1/staff/tables/${String(table.id)}/status`, "POST", {
      expectedRevision: Number(cleaning.revision), nextStatus: "available", reasonCode: "cleaning_completed",
    }, String(receptionist.csrfToken)), 200, "receptionist completes table cleaning");

    const closeManager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login for reconciliation checks");
    const current = requireStatus(await call("/api/v1/staff/service-days/current"), 200, "read unreconciled service day");
    const currentDay = current.serviceDay as { id: string; status: string; revision: number };
    const blockers = current.blockers as Record<string, number>;
    const reconciliations = current.reconciliations as Array<{ method: string; expectedPaymentCount: number; expectedSatang: number; status: string }>;
    const cash = reconciliations.find((item) => item.method === "cash");
    if (!cash) throw new Error("The cash reconciliation snapshot was not available.");
    const closeWithoutReconciliation = await call(`/api/v1/staff/service-days/${currentDay.id}/close`, "POST", {
      expectedRevision: currentDay.revision,
    }, String(closeManager.csrfToken));
    return {
      serviceDayId: serviceDay.id, paymentId: String(payment.paymentId),
      serviceDayBusinessDate: serviceDay.businessDate,
      managerId: serviceDay.openedBy, serviceDayOpenedAt: serviceDay.openedAt,
      serviceDayStatus: currentDay.status, missingCloseStatus: closeWithoutReconciliation.status,
      blockers, cashStatus: cash.status, expectedPaymentCount: cash.expectedPaymentCount, expectedSatang: cash.expectedSatang,
      initialBillTotalSatang: initialBill.totalSatang, discountedBillTotalSatang: discountedBill.totalSatang,
      discountAmountSatang, discountReason, adjustmentCount: adjustmentHistory.length,
      adjustmentAmountSatang: adjustmentHistory[0]!.amountSatang, adjustmentReason: adjustmentHistory[0]!.reason,
      adjustmentTotalBeforeSatang: adjustmentHistory[0]!.totalBeforeSatang,
      adjustmentTotalAfterSatang: adjustmentHistory[0]!.totalAfterSatang,
      paymentStatus: verified.status, sessionStatus: closedSession.status, tableStatus: cleaned.status,
      tableId: String(table.id),
    };
  });

  expect(flow.serviceDayId).toBe(dayId);
  expect(flow.serviceDayBusinessDate).toBe(businessDate);
  const paymentEvent = localSql(`SELECT attribution.service_day_id AS serviceDayId,
      attribution.occurred_at AS occurredAt, payment.verified_at AS verifiedAt
    FROM service_day_attributions attribution
    JOIN bill_payments payment ON payment.id = attribution.entity_id
    WHERE attribution.event_type = 'payment.verified' AND payment.id = '${flow.paymentId}'`)[0]?.results?.[0] as
    { serviceDayId: string; occurredAt: string; verifiedAt: string } | undefined;
  expect(paymentEvent).toMatchObject({ serviceDayId: dayId });
  expect(paymentEvent?.occurredAt).toBe(paymentEvent?.verifiedAt);
  expect(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(paymentEvent!.occurredAt))).not.toBe(businessDate);
  expect(Date.parse(paymentEvent!.occurredAt)).toBeGreaterThan(Date.parse(openedAt));

  expect(flow.serviceDayStatus).toBe("open");
  expect(flow.missingCloseStatus).toBe(409);
  expect(flow.blockers.activeSessions).toBe(0);
  expect(flow.blockers.unsettledBills).toBe(0);
  expect(flow.blockers.pendingPaymentVerifications).toBe(0);
  expect(flow.blockers.unreconciledPaymentMethods).toBe(1);
  expect(flow.cashStatus).toBe("required");
  expect(flow.expectedPaymentCount).toBe(1);
  expect(flow.initialBillTotalSatang - flow.discountAmountSatang).toBe(flow.discountedBillTotalSatang);
  expect(flow.adjustmentCount).toBe(1);
  expect(flow.adjustmentAmountSatang).toBe(flow.discountAmountSatang);
  expect(flow.adjustmentReason).toBe(flow.discountReason);
  expect(flow.adjustmentTotalBeforeSatang).toBe(flow.initialBillTotalSatang);
  expect(flow.adjustmentTotalAfterSatang).toBe(flow.discountedBillTotalSatang);
  expect(flow.expectedSatang).toBe(flow.discountedBillTotalSatang);
  expect(flow.paymentStatus).toBe("verified");
  expect(flow.sessionStatus).toBe("closed");
  expect(flow.tableStatus).toBe("available");

  await page.evaluate(async () => {
    await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-manager" }),
    });
  });
  await page.reload();
  await page.getByRole("button", { name: "วันบริการ" }).click();
  await expect(page.getByRole("heading", { name: "วันบริการ" })).toBeVisible();
  const verifiedPayment = flow.paymentId;
  const recoveryPayment = await page.evaluate(async (paymentId) => {
    const response = await fetch("/api/v1/staff/service-days/current");
    const body = await response.json() as { recoveryPayments: Array<{ paymentId: string; verifiedAt: string }> };
    return body.recoveryPayments.find((payment) => payment.paymentId === paymentId) ?? null;
  }, verifiedPayment);
  expect(recoveryPayment).not.toBeNull();
  const verifiedAt = Date.parse(recoveryPayment!.verifiedAt);
  const recoveryTime = new Date(Math.ceil(Date.parse(flow.serviceDayOpenedAt) / 1000) * 1000);
  expect(recoveryTime.getTime()).toBeGreaterThanOrEqual(Date.parse(flow.serviceDayOpenedAt));
  expect(recoveryTime.getTime()).toBeLessThanOrEqual(verifiedAt);
  const recoveryLocal = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(recoveryTime);
  const part = (type: Intl.DateTimeFormatPartTypes) => recoveryLocal.find((value) => value.type === type)?.value;
  const recoveryInput = `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}:${part("second")}`;
  const recoveryRegion = page.getByRole("region", { name: "บันทึกที่มาการกู้คืนจากเอกสารกระดาษ" });
  const recoveryForm = recoveryRegion;
  await recoveryForm.getByLabel("รายการชำระที่ยืนยันแล้ว").selectOption({ index: 1 });
  await recoveryForm.getByLabel("เลขอ้างอิงใบกระดาษ").fill("E2E-RECOVERY-001");
  await recoveryForm.getByLabel("เวลาที่ระบุบนเอกสาร (Asia/Bangkok)").fill(recoveryInput);
  const recoveryResponsePromise = page.waitForResponse((response) => response.request().method() === "POST"
    && response.url().includes(`/api/v1/staff/service-days/${flow.serviceDayId}/recoveries`));
  await recoveryForm.getByRole("button", { name: "บันทึกข้อมูลกู้คืน" }).click();
  const recoveryResponse = await recoveryResponsePromise;
  expect(recoveryResponse.status(), await recoveryResponse.text()).toBe(201);
  await expect(page.locator(".staff-success")).toContainText("บันทึกที่มาการกู้คืนแล้ว");
  await expect(recoveryRegion).toContainText("E2E-RECOVERY-001");

  await page.reload();
  await page.getByRole("button", { name: "วันบริการ" }).click();
  await expect(page.getByRole("heading", { name: "วันบริการ" })).toBeVisible();
  const close = page.getByRole("button", { name: "ปิดวันบริการ" });
  await expect(close).toBeDisabled();
  const cashReconciliation = page.getByRole("region", { name: "กระทบยอดเงินสด" });
  const expectedBaht = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .format(flow.expectedSatang / 100);
  await expect(cashReconciliation).toContainText(expectedBaht);
  const countedInput = page.getByRole("textbox", { name: "ยอดตรวจนับจริง เงินสด (บาท)" });
  await countedInput.fill(`${Math.floor(flow.expectedSatang / 100)}.${String(flow.expectedSatang % 100).padStart(2, "0")}`);

  const reconciliationRequestPromise = page.waitForRequest((request) => request.method() === "POST"
    && request.url().includes(`/api/v1/staff/service-days/${flow.serviceDayId}/reconcile`));
  await cashReconciliation.getByRole("button", { name: "บันทึกกระทบยอด" }).click();
  await expect(cashReconciliation.getByRole("status")).toContainText("บันทึกแล้ว");
  const reconciliationRequest = await reconciliationRequestPromise;
  const replayKey = reconciliationRequest.headers()["idempotency-key"];
  const replayCsrf = reconciliationRequest.headers()["x-csrf-token"];
  const reconciliationBody = JSON.parse(reconciliationRequest.postData() ?? "{}") as {
    method: string; expectedPaymentCount: number; expectedSatang: number; countedSatang: number;
  };
  expect(replayKey).toBeTruthy();
  expect(replayCsrf).toBeTruthy();
  expect(reconciliationBody.method).toBe("cash");
  expect(reconciliationBody.expectedPaymentCount).toBe(1);
  expect(reconciliationBody.expectedSatang).toBe(flow.discountedBillTotalSatang);
  expect(reconciliationBody.countedSatang).toBe(flow.discountedBillTotalSatang);

  const replay = await page.evaluate(async ({ serviceDayId, body, key, csrf }) => {
    const response = await fetch(`/api/v1/staff/service-days/${encodeURIComponent(serviceDayId)}/reconcile`, {
      method: "POST", headers: {
        Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": key,
      }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() as { created: boolean; record: { countedSatang: number; expectedSatang: number } } };
  }, { serviceDayId: flow.serviceDayId, body: reconciliationBody, key: replayKey!, csrf: replayCsrf! });
  expect(replay.status).toBe(200);
  expect(replay.body.created).toBe(false);
  expect(replay.body.record.countedSatang).toBe(flow.discountedBillTotalSatang);
  expect(replay.body.record.expectedSatang).toBe(flow.discountedBillTotalSatang);

  const reconciled = await page.evaluate(async () => {
    const response = await fetch("/api/v1/staff/service-days/current", { headers: { Accept: "application/json" } });
    return await response.json() as {
      serviceDay: { id: string; status: string; revision: number };
      blockers: Record<string, number>;
      reconciliations: Array<{ method: string; status: string; expectedPaymentCount: number; expectedSatang: number;
        record: { countedSatang: number; expectedSatang: number; actorId: string } | null }>;
    };
  });
  const persistedCash = reconciled.reconciliations.find((item) => item.method === "cash");
  expect(reconciled.serviceDay.id).toBe(flow.serviceDayId);
  expect(reconciled.serviceDay.status).toBe("open");
  expect(persistedCash?.status).toBe("reconciled");
  expect(persistedCash?.expectedPaymentCount).toBe(1);
  expect(persistedCash?.expectedSatang).toBe(flow.discountedBillTotalSatang);
  expect(persistedCash?.record?.countedSatang).toBe(flow.discountedBillTotalSatang);
  expect(persistedCash?.record?.expectedSatang).toBe(flow.discountedBillTotalSatang);
  expect(persistedCash?.record?.actorId).toBe(flow.managerId);
  expect(reconciled.blockers.unreconciledPaymentMethods).toBe(0);

  await expect(close).toBeEnabled();
  await close.click();
  await expect(page.getByRole("heading", { name: "ปิดวันแล้ว" })).toBeVisible();
  const closed = await page.evaluate(async () => {
    const response = await fetch("/api/v1/staff/service-days/current", { headers: { Accept: "application/json" } });
    return await response.json() as {
      serviceDay: { id: string; status: string; closedBy: string | null; closedAt: string | null };
      blockers: Record<string, number>;
      reconciliations: Array<{ method: string; status: string; record: { countedSatang: number } | null }>;
    };
  });
  const closedCash = closed.reconciliations.find((item) => item.method === "cash");
  expect(closed.serviceDay.id).toBe(flow.serviceDayId);
  expect(closed.serviceDay.status).toBe("closed");
  expect(closed.serviceDay.closedBy).toBe(flow.managerId);
  expect(closed.serviceDay.closedAt).toBeTruthy();
  expect(closedCash?.status).toBe("reconciled");
  expect(closedCash?.record?.countedSatang).toBe(flow.discountedBillTotalSatang);
  expect(Object.values(closed.blockers).every((count) => count === 0)).toBe(true);

  const queueSummary = page.getByRole("button", { name: "เพิ่มสรุปเข้าคิว" });
  await expect(queueSummary).toBeVisible();
  const summaryResponsePromise = page.waitForResponse((response) => response.request().method() === "POST"
    && response.url().includes(`/api/v1/staff/service-days/${flow.serviceDayId}/notification-summary`));
  await queueSummary.click();
  const summaryResponse = await summaryResponsePromise;
  expect(summaryResponse.status(), await summaryResponse.text()).toBe(201);
  await expect(page.getByRole("status")).toContainText("เพิ่มสรุปวันบริการเข้าคิว LINE แล้ว");

  const receptionistStatus = await page.evaluate(async () => {
    await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-staff" }),
    });
    return (await fetch("/api/v1/staff/service-days/current")).status;
  });
  expect(receptionistStatus).toBe(403);
});
