import { expect, test } from "@playwright/test";

test("a synthetic shared bill is split and settled only after manager verification", async ({ page }) => {
  await page.goto("/staff/");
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

    const billKey = crypto.randomUUID();
    const bill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, csrf, billKey), 201, "request bill");
    const repeatedBill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(session.id)}/request`, "POST", {}, csrf, crypto.randomUUID()), 200, "repeat bill request");
    const lateOrder = await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }],
    }, undefined, crypto.randomUUID());
    const detailBefore = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read bill snapshot");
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

    const cook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
    const forbiddenRead = await call(`/api/v1/staff/billing/${String(bill.billId)}`);
    const forbiddenVerify = await call(`/api/v1/staff/payments/${String(payment.paymentId)}/verify`, "POST", {
      expectedRevision: 1, portionId: portions[0]!.id, amountSatang: portions[0]!.amountSatang,
      tipSatang: 500, receivedAmountSatang: portions[0]!.amountSatang + 500,
    }, String(cook.csrfToken));

    const managerAgain = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager re-login");
    csrf = String(managerAgain.csrfToken);
    const verifyBody = {
      expectedRevision: 1, portionId: portions[0]!.id, amountSatang: portions[0]!.amountSatang,
      tipSatang: 500, receivedAmountSatang: portions[0]!.amountSatang + 833,
    };
    const verifiedCash = requireStatus(await call(`/api/v1/staff/payments/${String(payment.paymentId)}/verify`, "POST", verifyBody, csrf), 200, "verify cash amount");
    const verifiedReplay = requireStatus(await call(`/api/v1/staff/payments/${String(payment.paymentId)}/verify`, "POST", verifyBody, csrf), 200, "replay verification");

    const firstTransferKey = crypto.randomUUID();
    const transferRef = `SYNTH-${crypto.randomUUID()}`;
    const transfer = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: portions[1]!.amountSatang, transactionReference: transferRef,
    }, csrf, firstTransferKey), 201, "submit transfer");
    const duplicateReference = await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
      method: "bank_transfer", claimedAmountSatang: portions[2]!.amountSatang,
      transactionReference: transferRef,
    }, csrf, crypto.randomUUID());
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
    const layout = requireStatus(await call("/api/v1/admin/zones"), 200, "read table status");
    const zones = layout.zones as Array<{ tables: Array<{ id: string; status: string }> }>;
    const settledTable = zones.flatMap((entry) => entry.tables).find((entry) => entry.id === table.id);
    const staff = requireStatus(await call("/api/v1/staff/billing/sessions"), 200, "read billing queue");
    return {
      anonymous: anonymous.status, lateOrder: lateOrder.status,
      totalSatang: (detailBefore.bill as Json).totalSatang,
      lineCount: (detailBefore.lines as unknown[]).length,
      snapshotTotalExpected: 26000,
      billId: bill.billId, repeatedBillId: repeatedBill.billId, billCreated: bill.created, repeatedCreated: repeatedBill.created,
      orderId: order.id, resolvedTable: (resolution.table as Json).displayId,
      splitAmounts: portions.map((portion) => portion.amountSatang), tipSatang: tip.tipSatang,
      paymentReplayCreated: paymentReplay.created, forbiddenRead: forbiddenRead.status,
      forbiddenVerify: forbiddenVerify.status, verifiedCash: verifiedCash.status, verificationReplayCreated: verifiedReplay.created,
      duplicateReference: duplicateReference.status, verifiedTransfer: verifiedTransfer.status,
      verifiedFinalTransfer: verifiedFinalTransfer.status,
      finalStatus: (detailAfter.bill as Json).status, finalPaid: (detailAfter.bill as Json).paidSatang,
      finalOutstanding: (detailAfter.bill as Json).outstandingSatang, finalTipPaid: (detailAfter.bill as Json).tipPaidSatang,
      tableStatus: settledTable?.status, sessionCount: (staff.sessions as unknown[]).length,
    };
  });

  expect(result.anonymous).toBe(401);
  expect(result.orderId).toBeTruthy();
  expect(result.resolvedTable).toBeTruthy();
  expect(result.lateOrder).toBe(404);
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
  expect(result.verifiedCash).toBe("verified");
  expect(result.verificationReplayCreated).toBe(false);
  expect(result.duplicateReference).toBe(409);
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
});
