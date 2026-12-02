import { expect, test } from "@playwright/test";
import { publishSyntheticTransferPolicy } from "./helpers/payment-policy";

test("concurrent payment verification cannot over-allocate a bill portion", async ({ page }) => {
  await page.goto("/staff/");
  await publishSyntheticTransferPolicy(page);
  const result = await page.evaluate(async () => {
    type Json = Record<string, unknown>;
    const call = async (path: string, method = "GET", body?: Json, csrf?: string, key?: string) => {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (body) headers["Content-Type"] = "application/json";
      if (csrf) headers["X-CSRF-Token"] = csrf;
      if (key) headers["Idempotency-Key"] = key;
      const response = await fetch(path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, body: await response.json().catch(() => ({})) as Json };
    };
    const required = (result: { status: number; body: Json }, status: number, label: string) => {
      if (result.status !== status) throw new Error(`${label}: expected ${status}, got ${result.status}: ${JSON.stringify(result.body)}`);
      return result.body;
    };
    const manager = required(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    const csrf = String(manager.csrfToken);
    const prefix = `R${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = required(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "ทดสอบการชำระพร้อมกัน", nameEn: "Synthetic payment race", capacity: 4,
    }, csrf), 201, "create zone");
    const table = required(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50,
    }, csrf), 201, "create table");
    const session = required(await call("/api/v1/staff/dining-sessions", "POST", {
      partySize: 2, tableIds: [table.id],
    }, csrf), 201, "open dining session");
    required(await call(`/api/v1/public/tables/${String(table.qrLocator)}/resolve`, "POST"), 200, "resolve table QR");
    const order = required(await call("/api/v1/public/orders", "POST", { locale: "th-TH", items: [
      { itemId: "item-sample-thai-dish", quantity: 1 }, { itemId: "item-sample-coffee", quantity: 1 },
    ] }, undefined, crypto.randomUUID()), 201, "submit synthetic items");

    const cook = required(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
    const food = required(await call("/api/v1/staff/kitchen/orders"), 200, "read food queue");
    const foodItem = (food.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!foodItem) throw new Error("Food item was not routed to the kitchen.");
    required(await call(`/api/v1/staff/kitchen/items/${foodItem.id}/transition`, "POST", {
      expectedRevision: foodItem.revision, action: "accept",
    }, String(cook.csrfToken)), 200, "accept food item");

    const receptionist = required(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "receptionist login");
    const beverage = required(await call("/api/v1/staff/beverages/orders"), 200, "read beverage queue");
    const beverageItem = (beverage.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!beverageItem) throw new Error("Beverage item was not routed to reception.");
    required(await call(`/api/v1/staff/beverages/items/${beverageItem.id}/transition`, "POST", {
      expectedRevision: beverageItem.revision, action: "accept",
    }, String(receptionist.csrfToken)), 200, "accept beverage item");

    const reviewer = required(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager re-login");
    const reviewCsrf = String(reviewer.csrfToken);
    const bill = required(await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, reviewCsrf, crypto.randomUUID()), 201, "request bill");
    const split = required(await call(`/api/v1/staff/billing/${String(bill.billId)}/split`, "POST", {
      mode: "equal", expectedRevision: 1, parts: 2,
    }, reviewCsrf), 200, "split bill");
    const portions = split.portions as Array<{ id: string; amountSatang: number }>;
    if (portions[0]?.amountSatang !== portions[1]?.amountSatang) throw new Error("Synthetic bill must split into equal portions for this race check.");
    const payment = required(await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: portions[0]!.amountSatang, transactionReference: `SYNTH-RACE-${crypto.randomUUID()}`,
    }, reviewCsrf, crypto.randomUUID()), 201, "submit one transfer");
    const requests = await Promise.all(portions.map((portion) => call(`/api/v1/staff/payments/${String(payment.paymentId)}/verify`, "POST", {
      expectedRevision: 1, portionId: portion.id, amountSatang: portion.amountSatang, receivedAmountSatang: portion.amountSatang,
    }, reviewCsrf)));
    const detail = required(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read post-race bill");
    const payments = detail.payments as Array<{ id: string }>;
    const portionsAfter = detail.portions as Array<{ paidSatang: number }>;
    const remainingPortion = (detail.portions as Array<{ id: string; amountSatang: number; outstandingSatang: number }>)
      .find((portion) => portion.outstandingSatang > 0);
    if (!remainingPortion) throw new Error("The losing allocation race must leave one portion outstanding.");
    const competingPayments = await Promise.all([1, 2].map((index) => call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: remainingPortion.outstandingSatang,
      transactionReference: `SYNTH-COMPETE-${index}-${crypto.randomUUID()}`,
    }, reviewCsrf, crypto.randomUUID())));
    const paymentIds = competingPayments.map((response, index) => {
      const created = required(response, 201, `submit competing transfer ${index + 1}`);
      return String(created.paymentId);
    });
    const allocationRace = await Promise.all(paymentIds.map((paymentId) => call(`/api/v1/staff/payments/${paymentId}/verify`, "POST", {
      expectedRevision: 1, portionId: remainingPortion.id, amountSatang: remainingPortion.outstandingSatang,
      receivedAmountSatang: remainingPortion.outstandingSatang,
    }, reviewCsrf)));
    const afterCompetingPayments = required(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read competing payment result");
    const competingStates = (afterCompetingPayments.payments as Array<{ id: string; status: string; revision: number }>)
      .filter((payment) => paymentIds.includes(payment.id));
    const losingPayment = competingStates.find((payment) => payment.status === "pending");
    if (!losingPayment) throw new Error("The rejected allocation race must leave its losing payment pending for manager review.");
    required(await call(`/api/v1/staff/payments/${losingPayment.id}/reject`, "POST", {
      expectedRevision: losingPayment.revision, reason: "Synthetic competing payment was not allocated",
    }, reviewCsrf), 200, "reject the losing competing payment");
    const final = required(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read final settled bill");
    return {
      statuses: requests.map((request) => request.status).sort(),
      status: (detail.bill as Json).status,
      paidSatang: (detail.bill as Json).paidSatang,
      allocationCount: portionsAfter.filter((portion) => portion.paidSatang > 0).length,
      paymentCount: payments.length,
      allocationRaceStatuses: allocationRace.map((request) => request.status).sort(),
      finalStatus: (final.bill as Json).status,
      finalPaidSatang: (final.bill as Json).paidSatang,
      competingStates: (final.payments as Array<{ id: string; status: string }>).filter((payment) => paymentIds.includes(payment.id)).map((payment) => payment.status).sort(),
    };
  });
  expect(result.statuses).toEqual([200, 409]);
  expect(result.status).toBe("partially_paid");
  expect(result.paidSatang).toBe(13_000);
  expect(result.allocationCount).toBe(1);
  expect(result.paymentCount).toBe(1);
  expect(result.allocationRaceStatuses).toEqual([200, 409]);
  expect(result.finalStatus).toBe("settled");
  expect(result.finalPaidSatang).toBe(26_000);
  expect(result.competingStates).toEqual(["rejected", "verified"]);
});
