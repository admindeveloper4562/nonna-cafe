import { expect, test } from "@playwright/test";
import { publishSyntheticTransferPolicy } from "./helpers/payment-policy";

test("a synthetic shared bill is split and settled only after manager verification", async ({ page }) => {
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
    const requireStatus = (response: { status: number; body: Json }, expected: number, label: string) => {
      if (response.status !== expected) throw new Error(`${label}: expected ${expected}, received ${response.status}: ${JSON.stringify(response.body)}`);
      return response.body;
    };

    const anonymous = await call("/api/v1/staff/billing/sessions");
    const managerLogin = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    let csrf = String(managerLogin.csrfToken);
    requireStatus(await call("/api/v1/staff/service-requests"), 200, "mounted service-request queue");
    requireStatus(await call("/api/v1/admin/rms-notifications"), 200, "mounted synthetic notification outbox");
    const prefix = `B${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "โซนเรียกเก็บเงินจำลอง", nameEn: "Synthetic billing zone", capacity: 4,
    }, csrf), 201, "create zone");
    const table = requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 4, layoutX: 50, layoutY: 50,
    }, csrf), 201, "create table");
    const session = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", {
      partySize: 2, tableIds: [table.id],
    }, csrf), 201, "seat synthetic guests");
    const locator = String(table.qrLocator);
    const resolution = requireStatus(await call(`/api/v1/public/tables/${locator}/resolve`, "POST"), 200, "resolve occupied QR");
    const order = requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [
        { itemId: "item-sample-thai-dish", quantity: 1 },
        { itemId: "item-sample-coffee", quantity: 1 },
      ],
    }, undefined, crypto.randomUUID()), 201, "submit synthetic order");

    const earlyBill = await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, csrf, crypto.randomUUID());
    const acceptingCook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "accepting cook login");
    const acceptingFood = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read food queue before bill");
    const submittedFood = (acceptingFood.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!submittedFood) throw new Error("The food item was not routed to the kitchen.");
    requireStatus(await call(`/api/v1/staff/kitchen/items/${submittedFood.id}/transition`, "POST", {
      expectedRevision: submittedFood.revision, action: "accept",
    }, String(acceptingCook.csrfToken)), 200, "accept food item");

    const acceptingReceptionist = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "accepting receptionist login");
    const acceptingBeverages = requireStatus(await call("/api/v1/staff/beverages/orders"), 200, "read beverage queue before bill");
    const submittedBeverage = (acceptingBeverages.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!submittedBeverage) throw new Error("The beverage item was not routed to reception.");
    requireStatus(await call(`/api/v1/staff/beverages/items/${submittedBeverage.id}/transition`, "POST", {
      expectedRevision: submittedBeverage.revision, action: "accept",
    }, String(acceptingReceptionist.csrfToken)), 200, "accept beverage item");

    const readyManager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login before bill");
    csrf = String(readyManager.csrfToken);

    const billKey = crypto.randomUUID();
    const bill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, csrf, billKey), 201, "request bill");
    const repeatedBill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, csrf, crypto.randomUUID()), 200, "repeat bill request");
    const lateOrder = await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }],
    }, undefined, crypto.randomUUID());
    const detailBefore = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read bill snapshot");

    const cook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
    const cookCsrf = String(cook.csrfToken);
    const lateReject = await call(`/api/v1/staff/kitchen/items/${submittedFood.id}/transition`, "POST", {
      expectedRevision: submittedFood.revision + 1, action: "reject", reason: "Synthetic bill snapshot lock check",
    }, cookCsrf);
    const foodQueue = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read food queue while paying");
    const foodItems = (foodQueue.items as Array<{ id: string; orderId: string; revision: number }>).filter((item) => item.orderId === order.id);
    if (foodItems.length !== 1) throw new Error("The submitted food item was not retained in the kitchen queue while the table was paying.");
    let foodRevision = foodItems[0]!.revision;
    for (const action of ["start", "ready"] as const) {
      const transition = requireStatus(await call(`/api/v1/staff/kitchen/items/${foodItems[0]!.id}/transition`, "POST", {
        expectedRevision: foodRevision, action,
      }, cookCsrf), 200, `kitchen ${action}`);
      foodRevision = Number(transition.revision);
    }

    const carrier = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-carrier" }), 201, "carrier login");
    const carrierCsrf = String(carrier.csrfToken);
    const fulfillment = requireStatus(await call("/api/v1/staff/fulfillment/orders"), 200, "read ready food while paying");
    const deliveryItem = (fulfillment.items as Array<{ id: string; revision: number }>).find((item) => item.id === foodItems[0]!.id);
    if (!deliveryItem) throw new Error("The ready food item was not retained for delivery while the table was paying.");
    const pickup = requireStatus(await call(`/api/v1/staff/fulfillment/items/${deliveryItem.id}/action`, "POST", {
      expectedRevision: deliveryItem.revision, action: "pickup", quantity: 1,
    }, carrierCsrf), 200, "food pickup");
    requireStatus(await call(`/api/v1/staff/fulfillment/items/${deliveryItem.id}/action`, "POST", {
      expectedRevision: Number(pickup.revision), action: "deliver", quantity: 1,
    }, carrierCsrf), 200, "food delivery");

    const receptionist = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "receptionist login");
    const receptionistCsrf = String(receptionist.csrfToken);
    const beverageQueue = requireStatus(await call("/api/v1/staff/beverages/orders"), 200, "read beverage queue while paying");
    const beverageItem = (beverageQueue.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === order.id);
    if (!beverageItem) throw new Error("The submitted beverage item was not retained in its queue while the table was paying.");
    let beverageRevision = beverageItem.revision;
    for (const action of ["start", "ready", "delivered"] as const) {
      const transition = requireStatus(await call(`/api/v1/staff/beverages/items/${beverageItem.id}/transition`, "POST", {
        expectedRevision: beverageRevision, action,
      }, receptionistCsrf), 200, `beverage ${action}`);
      beverageRevision = Number(transition.revision);
    }

    const managerAgain = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager re-login");
    csrf = String(managerAgain.csrfToken);
    const split = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/split`, "POST", {
      mode: "equal", expectedRevision: 1, parts: 3,
    }, csrf), 200, "split bill");
    const tip = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/tip`, "PUT", {
      expectedBillRevision: split.revision, expectedTipRevision: 1, amountSatang: 500,
    }, csrf), 200, "set optional tip");

    const portions = split.portions as Array<{ id: string; amountSatang: number }>;
    const paymentKey = crypto.randomUUID();
    const payment = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "cash", claimedAmountSatang: portions[0]!.amountSatang + 500, transactionReference: null,
    }, csrf, paymentKey), 201, "submit cash payment");
    const paymentReplay = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "cash", claimedAmountSatang: portions[0]!.amountSatang + 500, transactionReference: null,
    }, csrf, paymentKey), 200, "replay cash payment");

    const deniedCook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "denied cook login");
    const deniedCookCsrf = String(deniedCook.csrfToken);
    const forbiddenRead = await call(`/api/v1/staff/billing/${String(bill.billId)}`);
    const forbiddenVerify = await call(`/api/v1/staff/payments/${String(payment.paymentId)}/verify`, "POST", {
      expectedRevision: 1, portionId: portions[0]!.id, amountSatang: portions[0]!.amountSatang,
      tipSatang: 500, receivedAmountSatang: portions[0]!.amountSatang + 500,
    }, deniedCookCsrf);

    const managerAfterDenied = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager re-login");
    csrf = String(managerAfterDenied.csrfToken);
    const verifyBody = {
      expectedRevision: 1, portionId: portions[0]!.id, amountSatang: portions[0]!.amountSatang,
      tipSatang: 500, receivedAmountSatang: portions[0]!.amountSatang + 833,
    };
    const verifiedCash = requireStatus(await call(`/api/v1/staff/payments/${String(payment.paymentId)}/verify`, "POST", verifyBody, csrf), 200, "verify cash amount");
    const verifiedReplay = requireStatus(await call(`/api/v1/staff/payments/${String(payment.paymentId)}/verify`, "POST", verifyBody, csrf), 200, "replay verification");
    const cashReceipt = requireStatus(await call(`/api/v1/staff/payments/${String(payment.paymentId)}/receipt`), 200, "read verified cash receipt");

    const firstTransferKey = crypto.randomUUID();
    const transferRef = `SYNTH-${crypto.randomUUID()}`;
    const transfer = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: portions[1]!.amountSatang, transactionReference: transferRef,
    }, csrf, firstTransferKey), 201, "submit transfer");
    const duplicateReference = await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: portions[2]!.amountSatang,
      transactionReference: transferRef,
    }, csrf, crypto.randomUUID());
    const rejectedTransfer = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: 100, transactionReference: `SYNTH-REJECT-${crypto.randomUUID()}`,
    }, csrf, crypto.randomUUID()), 201, "submit rejected transfer");
    const rejection = requireStatus(await call(`/api/v1/staff/payments/${String(rejectedTransfer.paymentId)}/reject`, "POST", {
      expectedRevision: 1, reason: "Synthetic test rejection",
    }, csrf), 200, "reject transfer");
    const rejectionReplay = requireStatus(await call(`/api/v1/staff/payments/${String(rejectedTransfer.paymentId)}/reject`, "POST", {
      expectedRevision: 1, reason: "Synthetic test rejection",
    }, csrf), 200, "replay transfer rejection");
    const verifiedTransfer = requireStatus(await call(`/api/v1/staff/payments/${String(transfer.paymentId)}/verify`, "POST", {
      expectedRevision: 1, portionId: portions[1]!.id, amountSatang: portions[1]!.amountSatang, tipSatang: 0,
      receivedAmountSatang: portions[1]!.amountSatang,
    }, csrf), 200, "verify first transfer");
    const finalTransfer = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: portions[2]!.amountSatang,
      transactionReference: `SYNTH-${crypto.randomUUID()}`,
    }, csrf, crypto.randomUUID()), 201, "submit final transfer");
    const verifiedFinalTransfer = requireStatus(await call(`/api/v1/staff/payments/${String(finalTransfer.paymentId)}/verify`, "POST", {
      expectedRevision: 1, portionId: portions[2]!.id, amountSatang: portions[2]!.amountSatang, tipSatang: 0,
      receivedAmountSatang: portions[2]!.amountSatang,
    }, csrf), 200, "verify final transfer");

    const detailAfter = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read settled bill");
    const transferPayment = (detailAfter.payments as Array<Json>).find((item) => item.id === transfer.paymentId);
    const cashPayment = (detailAfter.payments as Array<Json>).find((item) => item.id === payment.paymentId);
    const layout = requireStatus(await call("/api/v1/admin/zones"), 200, "read table status");
    const zones = layout.zones as Array<{ tables: Array<{ id: string; status: string }> }>;
    const settledTable = zones.flatMap((entry) => entry.tables).find((entry) => entry.id === table.id);
    const staff = requireStatus(await call("/api/v1/staff/billing/sessions"), 200, "read billing queue");
    const limitedReceptionist = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "limited billing reader login");
    const restrictedPaymentRead = await call(`/api/v1/staff/billing/${String(bill.billId)}`);
    const restrictedPayment = (restrictedPaymentRead.body.payments as Array<Json>).find((item) => item.id === transfer.paymentId);
    const restrictedVerification = await call(`/api/v1/staff/payments/${String(transfer.paymentId)}/verify`, "POST", {
      expectedRevision: 1, portionId: portions[0]!.id, amountSatang: portions[0]!.amountSatang,
      tipSatang: 0, receivedAmountSatang: portions[0]!.amountSatang,
    }, String(limitedReceptionist.csrfToken));
    const dayManager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "service-day manager login");
    requireStatus(await call("/api/v1/staff/service-days/open", "POST", {}, String(dayManager.csrfToken)), 201, "open synthetic service day");
    requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "billing desk manager login");
    return {
      anonymous: anonymous.status, lateOrder: lateOrder.status,
      earlyBill: earlyBill.status,
      lateReject: lateReject.status,
      totalSatang: (detailBefore.bill as Json).totalSatang,
      lineCount: (detailBefore.lines as unknown[]).length,
      snapshotTotalExpected: 26000,
      billId: bill.billId, repeatedBillId: repeatedBill.billId, billCreated: bill.created, repeatedCreated: repeatedBill.created,
      orderId: order.id, resolvedTable: (resolution.table as Json).displayId,
      splitAmounts: portions.map((portion) => portion.amountSatang), tipSatang: tip.tipSatang,
      paymentReplayCreated: paymentReplay.created, forbiddenRead: forbiddenRead.status,
      forbiddenVerify: forbiddenVerify.status, verifiedCash: verifiedCash.status, verificationReplayCreated: verifiedReplay.created,
      cashReceiptReference: verifiedCash.receiptReference, replayReceiptReference: verifiedReplay.receiptReference,
      cashReceipt,
      duplicateReference: duplicateReference.status, verifiedTransfer: verifiedTransfer.status,
      transferReceiptReference: verifiedTransfer.receiptReference, finalReceiptReference: verifiedFinalTransfer.receiptReference,
      rejectionStatus: rejection.status, rejectionReplayCreated: rejectionReplay.created,
      transferReference: transferPayment?.transactionReference,
      cashReceived: cashPayment?.receivedAmountSatang,
      cashChange: cashPayment?.changeSatang,
      receptionistReadStatus: restrictedPaymentRead.status,
      receptionistReferenceHidden: restrictedPayment?.transactionReference === null,
      receptionistVerifyStatus: restrictedVerification.status,
      verifiedFinalTransfer: verifiedFinalTransfer.status,
      finalStatus: (detailAfter.bill as Json).status, finalPaid: (detailAfter.bill as Json).paidSatang,
      finalOutstanding: (detailAfter.bill as Json).outstandingSatang, finalTipPaid: (detailAfter.bill as Json).tipPaidSatang,
      tableStatus: settledTable?.status, sessionCount: (staff.sessions as unknown[]).length,
      sessionId: session.id, tableId: table.id, qrLocator: locator,
    };
  });

  expect(result.anonymous).toBe(401);
  expect(result.orderId).toBeTruthy();
  expect(result.resolvedTable).toBeTruthy();
  expect(result.lateOrder).toBe(404);
  expect(result.earlyBill).toBe(409);
  expect(result.lateReject).toBe(409);
  expect(result.totalSatang).toBe(26000);
  expect(result.lineCount).toBe(2);
  expect(result.billId).toBe(result.repeatedBillId);
  expect(result.billCreated).toBe(true);
  expect(result.repeatedCreated).toBe(false);
  expect(result.splitAmounts).toEqual([8667, 8667, 8666]);
  expect(result.tipSatang).toBe(500);
  expect(result.paymentReplayCreated).toBe(false);
  expect(result.forbiddenRead).toBe(403);
  expect(result.forbiddenVerify).toBe(403);
  expect(result.cashReceiptReference).toMatch(/^REC-\d{8}-\d{4}$/);
  expect(result.replayReceiptReference).toBe(result.cashReceiptReference);
  expect(result.transferReceiptReference).toMatch(/^REC-\d{8}-\d{4}$/);
  expect(result.finalReceiptReference).toMatch(/^REC-\d{8}-\d{4}$/);
  expect(new Set([result.cashReceiptReference, result.transferReceiptReference, result.finalReceiptReference]).size).toBe(3);
  expect(result.cashReceipt).toMatchObject({
    receiptReference: result.cashReceiptReference,
    snapshot: { documentType: "ordinary_receipt", isTaxDocument: false, timezone: "Asia/Bangkok",
      payment: { method: "cash", billAmountSatang: expect.any(Number), tipSatang: 500, changeSatang: 333 } },
  });
  expect(result.verifiedCash).toBe("verified");
  expect(result.verificationReplayCreated).toBe(false);
  expect(result.duplicateReference).toBe(409);
  expect(result.rejectionStatus).toBe("rejected");
  expect(result.rejectionReplayCreated).toBe(false);
  expect(result.transferReference).toBeTruthy();
  expect(result.cashReceived).toBe(9_500);
  expect(result.cashChange).toBe(333);
  expect(result.receptionistReadStatus).toBe(200);
  expect(result.receptionistReferenceHidden).toBe(true);
  expect(result.receptionistVerifyStatus).toBe(403);
  expect(result.verifiedTransfer).toBe("verified");
  expect(result.verifiedFinalTransfer).toBe("verified");
  expect(result.finalStatus).toBe("settled");
  expect(result.finalPaid).toBe(26000);
  expect(result.finalOutstanding).toBe(0);
  expect(result.finalTipPaid).toBe(500);
  expect(result.tableStatus).toBe("paid");
  expect(result.sessionCount).toBeGreaterThan(0);

  await page.goto("/staff/");
  await page.getByRole("button", { name: "ใบแจ้งยอด" }).click();
  await expect(page.getByRole("heading", { name: "ใบแจ้งยอดและการชำระเงิน" })).toBeVisible();
  await expect(page.getByText(/ชำระครบแล้ว/).first()).toBeVisible();
  const currentSession = page.getByRole("button", { name: new RegExp(String(result.resolvedTable)) });
  await expect(currentSession).toBeVisible();
  await currentSession.click();
  await expect(page.getByText(String(result.transferReference))).toBeVisible();
  const refundPayment = page.getByLabel("รายการชำระเงินที่คืน");
  const cashPaymentId = await refundPayment.evaluate((select) => Array.from(select.querySelectorAll("option"))
    .find((option) => option.textContent?.includes("เงินสด"))?.value ?? "");
  expect(cashPaymentId).not.toBe("");
  await refundPayment.selectOption(cashPaymentId);
  await page.getByLabel("คืนยอดอาหารและเครื่องดื่ม (บาท)").fill("0.01");
  await page.getByLabel("คืนทิป (บาท)").fill("0.00");
  await page.getByLabel("เหตุผลการคืนเงิน").fill("Synthetic UI refund check");
  await page.getByRole("checkbox", { name: "ยืนยันว่าคืนเงินจริงเสร็จแล้ว" }).check();
  let refundResponseLost = false;
  await page.route(`**/api/v1/staff/billing/${String(result.billId)}/refunds`, async (route) => {
    const response = await route.fetch();
    if (!refundResponseLost && response.status() === 201) {
      refundResponseLost = true;
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({
        code: "SERVICE_UNAVAILABLE", message: "Synthetic response lost after refund commit.", requestId: crypto.randomUUID(),
      }) });
      return;
    }
    await route.fulfill({ response });
  });
  await page.getByRole("button", { name: "บันทึกการคืนเงินที่เสร็จแล้ว" }).click();
  await expect(page.getByRole("alert")).toContainText("Synthetic response lost after refund commit.");
  await expect.poll(() => refundResponseLost).toBe(true);
  await page.reload();
  await expect(page.getByRole("button", { name: "ใบแจ้งยอด" })).toBeVisible();
  await page.getByRole("button", { name: "ใบแจ้งยอด" }).click();
  await page.getByRole("button", { name: new RegExp(String(result.resolvedTable)) }).click();
  await page.getByLabel("รายการชำระเงินที่คืน").selectOption(cashPaymentId);
  await page.getByLabel("คืนยอดอาหารและเครื่องดื่ม (บาท)").fill("0.01");
  await page.getByLabel("คืนทิป (บาท)").fill("0.00");
  await page.getByLabel("เหตุผลการคืนเงิน").fill("Synthetic UI refund check");
  await page.getByRole("checkbox", { name: "ยืนยันว่าคืนเงินจริงเสร็จแล้ว" }).check();
  await page.getByRole("button", { name: "บันทึกการคืนเงินที่เสร็จแล้ว" }).click();
  await expect(page.getByRole("status").filter({ hasText: "บันทึกการคืนเงิน" })).toBeVisible();
  await expect(page.getByText("Synthetic UI refund check")).toBeVisible();
  const refundCount = await page.evaluate(async (billId) => {
    const response = await fetch(`/api/v1/staff/billing/${encodeURIComponent(billId)}`);
    return (await response.json() as { refunds: unknown[] }).refunds.length;
  }, String(result.billId));
  expect(refundCount).toBe(1);

  const resettlement = await page.evaluate(async (billId) => {
    const login = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-manager" }),
    });
    const manager = await login.json() as { csrfToken: string };
    const detailResponse = await fetch(`/api/v1/staff/billing/${encodeURIComponent(billId)}`);
    const detail = await detailResponse.json() as { bill: { outstandingSatang: number; revision: number }; portions: Array<{ id: string; outstandingSatang: number }> };
    const portion = detail.portions.find((item) => item.outstandingSatang > 0);
    if (!portion) throw new Error("Refund did not reopen the settled portion.");
    const paymentResponse = await fetch(`/api/v1/staff/billing/${encodeURIComponent(billId)}/payments`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": manager.csrfToken, "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ method: "cash", claimedAmountSatang: portion.outstandingSatang, transactionReference: null }),
    });
    const payment = await paymentResponse.json() as { paymentId: string };
    const verifyResponse = await fetch(`/api/v1/staff/payments/${encodeURIComponent(payment.paymentId)}/verify`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": manager.csrfToken },
      body: JSON.stringify({ expectedRevision: 1, portionId: portion.id, amountSatang: portion.outstandingSatang,
        tipSatang: 0, receivedAmountSatang: portion.outstandingSatang }),
    });
    return { paymentStatus: paymentResponse.status, verifyStatus: verifyResponse.status, verify: await verifyResponse.json() as { status?: string } };
  }, String(result.billId));
  expect(resettlement.paymentStatus).toBe(201);
  expect(resettlement.verifyStatus).toBe(200);
  expect(resettlement.verify.status).toBe("verified");

  const departure = await page.evaluate(async ({ sessionId, tableId, qrLocator }) => {
    type Json = Record<string, unknown>;
    const call = async (path: string, method = "GET", body?: Json, csrf?: string) => {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (body) headers["Content-Type"] = "application/json";
      if (csrf) headers["X-CSRF-Token"] = csrf;
      const response = await fetch(path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, body: await response.json().catch(() => ({})) as Json };
    };
    const requireStatus = (response: { status: number; body: Json }, expected: number, label: string) => {
      if (response.status !== expected) throw new Error(`${label}: expected ${expected}, received ${response.status}: ${JSON.stringify(response.body)}`);
      return response.body;
    };
    const manager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    const closed = requireStatus(await call(`/api/v1/staff/dining-sessions/${sessionId}/close`, "POST", { expectedRevision: 1 }, String(manager.csrfToken)), 200, "record paid guest departure");
    const tableOperations = requireStatus(await call("/api/v1/staff/tables/cleaning"), 200, "read cleaning queue");
    const cleaningTable = (tableOperations.tables as Array<{ id: string; status: string; revision: number }>).find((item) => item.id === tableId);
    if (!cleaningTable || cleaningTable.status !== "needs_cleaning") throw new Error("Paid guest departure did not require table cleaning.");
    const receptionist = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "cleaning staff login");
    const started = requireStatus(await call(`/api/v1/staff/tables/${tableId}/status`, "POST", {
      expectedRevision: cleaningTable.revision, nextStatus: "cleaning", reasonCode: "cleaning_started",
    }, String(receptionist.csrfToken)), 200, "start cleaning");
    requireStatus(await call(`/api/v1/staff/tables/${tableId}/status`, "POST", {
      expectedRevision: Number(started.revision), nextStatus: "available", reasonCode: "cleaning_completed",
    }, String(receptionist.csrfToken)), 200, "complete cleaning");
    requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "final manager login");
    const layout = requireStatus(await call("/api/v1/admin/zones"), 200, "verify available table after cleaning");
    const table = (layout.zones as Array<{ tables: Array<{ id: string; status: string }> }>).flatMap((entry) => entry.tables).find((entry) => entry.id === tableId);
    const qr = await call(`/api/v1/public/tables/${qrLocator}/resolve`, "POST");
    return { closed: closed.status, tableStatus: table?.status, qrStatus: qr.status };
  }, { sessionId: String(result.sessionId), tableId: String(result.tableId), qrLocator: String(result.qrLocator) });
  expect(departure.closed).toBe("closed");
  expect(departure.tableStatus).toBe("available");
  expect(departure.qrStatus).toBe(404);
});
