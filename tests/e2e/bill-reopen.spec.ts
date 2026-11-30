import { expect, test } from "@playwright/test";

test("reopens a combined unpaid bill for more orders without replacing its snapshot", async ({ page }) => {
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
    const requireStatus = (response: { status: number; body: Json }, status: number, label: string) => {
      if (response.status !== status) throw new Error(`${label}: expected ${status}, received ${response.status}: ${JSON.stringify(response.body)}`);
      return response.body;
    };
    const manager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    const managerCsrf = String(manager.csrfToken);
    const prefix = `R${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "โซนเปิดใบแจ้งยอดจำลอง", nameEn: "Synthetic bill reopen zone", capacity: 20,
    }, managerCsrf), 201, "create zone");
    const tables = [] as Array<{ id: string; qrLocator: string }>;
    for (const number of [1, 2]) {
      tables.push(requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
        tableNumber: number, capacity: 4, layoutX: number * 20, layoutY: 50,
      }, managerCsrf), 201, `create table ${number}`) as { id: string; qrLocator: string });
    }
    requireStatus(await call("/api/v1/admin/table-compatibility", "POST", {
      tableId: tables[0]!.id, compatibleTableId: tables[1]!.id,
    }, managerCsrf), 201, "configure combined tables");
    const dining = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", {
      partySize: 4, tableIds: tables.map((table) => table.id),
    }, managerCsrf), 201, "seat combined table group");
    requireStatus(await call(`/api/v1/public/tables/${tables[0]!.qrLocator}/resolve`, "POST"), 200, "resolve permanent QR");
    const initialOrder = requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
    }, undefined, crypto.randomUUID()), 201, "submit initial order");
    const cook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
    const queue = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read kitchen queue");
    const initialItem = (queue.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === initialOrder.id);
    if (!initialItem) throw new Error("The initial order did not reach the kitchen.");
    requireStatus(await call(`/api/v1/staff/kitchen/items/${initialItem.id}/transition`, "POST", {
      expectedRevision: initialItem.revision, action: "accept",
    }, String(cook.csrfToken)), 200, "accept initial item");
    const readyManager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login before bill");
    const csrf = String(readyManager.csrfToken);
    const initialBill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(dining.id)}/request`, "POST", {}, csrf, crypto.randomUUID()), 201, "request initial bill");
    const firstDetail = requireStatus(await call(`/api/v1/staff/billing/${String(initialBill.billId)}`), 200, "read initial bill");
    const firstLine = (firstDetail.lines as Array<Json>)[0]!;
    const firstLineSnapshot = {
      id: String(firstLine.id), name: String(firstLine.name), quantity: Number(firstLine.quantity),
      unitPriceSatang: Number(firstLine.unitPriceSatang), totalSatang: Number(firstLine.totalSatang),
    };
    const amount = Number((firstDetail.bill as Json).totalSatang);

    const reopenBody = {
      expectedBillRevision: Number((firstDetail.bill as Json).revision),
      expectedSessionRevision: Number(dining.revision),
    };
    const deniedManager = await call(`/api/v1/staff/billing/sessions/${String(dining.id)}/reopen`, "POST", reopenBody, csrf, crypto.randomUUID());
    const receptionist = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "receptionist login");
    const receptionistCsrf = String(receptionist.csrfToken);
    const reopenKey = crypto.randomUUID();
    const reopened = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(dining.id)}/reopen`, "POST", reopenBody,
      receptionistCsrf, reopenKey), 200, "reopen unpaid bill");
    const replay = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(dining.id)}/reopen`, "POST", reopenBody,
      receptionistCsrf, reopenKey), 200, "replay reopen");
    const blockedPayment = await call(`/api/v1/staff/billing/${String(initialBill.billId)}/payments`, "POST", {
      method: "cash", claimedAmountSatang: amount, transactionReference: null,
    }, receptionistCsrf, crypto.randomUUID());
    const discountManager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login during reopen");
    const blockedDiscount = await call(`/api/v1/staff/billing/${String(initialBill.billId)}/discount`, "POST", {
      expectedRevision: Number((firstDetail.bill as Json).revision), amountSatang: 1, reason: "Synthetic reopen window guard",
    }, String(discountManager.csrfToken), crypto.randomUUID());
    const guardedDetail = requireStatus(await call(`/api/v1/staff/billing/${String(initialBill.billId)}`), 200, "verify rejected financial mutations");
    const reopenedReceptionist = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "receptionist login after guarded mutations");
    const reopenedReceptionistCsrf = String(reopenedReceptionist.csrfToken);
    const afterOpen = requireStatus(await call("/api/v1/staff/tables/cleaning"), 200, "read reopened tables");
    const tableRows = afterOpen.tables as Array<{ id: string; status: string }>;
    const openedStatuses = tables.map((table) => tableRows.find((row) => row.id === table.id)?.status);

    const secondOrder = requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }],
    }, undefined, crypto.randomUUID()), 201, "submit additional order");
    const tooEarly = await call(`/api/v1/staff/billing/sessions/${String(dining.id)}/request`, "POST", {}, reopenedReceptionistCsrf, crypto.randomUUID());
    const beverageQueue = requireStatus(await call("/api/v1/staff/beverages/orders"), 200, "read beverage queue");
    const beverage = (beverageQueue.items as Array<{ id: string; orderId: string; revision: number }>).find((item) => item.orderId === secondOrder.id);
    if (!beverage) throw new Error("The additional beverage order was not routed to reception.");
    requireStatus(await call(`/api/v1/staff/beverages/items/${beverage.id}/transition`, "POST", {
      expectedRevision: beverage.revision, action: "accept",
    }, reopenedReceptionistCsrf), 200, "accept additional order");
    const updatedBill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(dining.id)}/request`, "POST", {},
      reopenedReceptionistCsrf, crypto.randomUUID()), 200, "reclose and amend bill");
    const secondDetail = requireStatus(await call(`/api/v1/staff/billing/${String(initialBill.billId)}`), 200, "read amended bill");
    const amendedLines = secondDetail.lines as Array<{
      id: string; name: string; quantity: number; unitPriceSatang: number; totalSatang: number;
    }>;
    const priorLine = amendedLines.find((line) => line.id === firstLineSnapshot.id);
    const oldLinePreserved = Boolean(priorLine && priorLine.name === firstLineSnapshot.name
      && priorLine.quantity === firstLineSnapshot.quantity
      && priorLine.unitPriceSatang === firstLineSnapshot.unitPriceSatang
      && priorLine.totalSatang === firstLineSnapshot.totalSatang);
    const totalFromLines = amendedLines.reduce((sum, line) => sum + line.totalSatang, 0);
    const afterClose = requireStatus(await call("/api/v1/staff/tables/cleaning"), 200, "read paying tables");
    const payingRows = afterClose.tables as Array<{ id: string; status: string }>;
    const payingStatuses = tables.map((table) => payingRows.find((row) => row.id === table.id)?.status);

    const concurrentBody = { expectedBillRevision: Number((secondDetail.bill as Json).revision), expectedSessionRevision: Number(reopened.sessionRevision) + 1 };
    const concurrent = await Promise.all([crypto.randomUUID(), crypto.randomUUID()].map((key) =>
      call(`/api/v1/staff/billing/sessions/${String(dining.id)}/reopen`, "POST", concurrentBody, reopenedReceptionistCsrf, key)));
    const outcomes = concurrent.map(({ status }) => status).sort();
    const finalLayout = requireStatus(await call("/api/v1/staff/tables/cleaning"), 200, "read concurrent-reopen result");
    const finalRows = finalLayout.tables as Array<{ id: string; status: string }>;
    const finalStatuses = tables.map((table) => finalRows.find((row) => row.id === table.id)?.status);
    return {
      deniedManager: deniedManager.status, openedStatuses, replayCreated: replay.created, tooEarly: tooEarly.status,
      blockedPayment: blockedPayment.status, blockedDiscount: blockedDiscount.status,
      paymentCountAfterGuards: (guardedDetail.payments as unknown[]).length,
      adjustmentCountAfterGuards: (guardedDetail.adjustments as unknown[]).length,
      sameBill: updatedBill.billId === initialBill.billId, sameReference: updatedBill.reference === initialBill.reference,
      amended: updatedBill.amended, oldLinePreserved, lineCount: amendedLines.length,
      amount, totalFromLines, billTotal: (secondDetail.bill as Json).totalSatang,
      payingStatuses, outcomes, finalStatuses,
    };
  });

  expect(result.deniedManager).toBe(403);
  expect(result.openedStatuses).toEqual(["occupied", "occupied"]);
  expect(result.replayCreated).toBe(false);
  expect(result.tooEarly).toBe(409);
  expect(result.blockedPayment).toBe(409);
  expect(result.blockedDiscount).toBe(409);
  expect(result.paymentCountAfterGuards).toBe(0);
  expect(result.adjustmentCountAfterGuards).toBe(0);
  expect(result.sameBill).toBe(true);
  expect(result.sameReference).toBe(true);
  expect(result.amended).toBe(true);
  expect(result.oldLinePreserved).toBe(true);
  expect(result.lineCount).toBe(2);
  expect(result.billTotal).toBe(result.totalFromLines);
  expect(result.billTotal).toBeGreaterThan(result.amount);
  expect(result.payingStatuses).toEqual(["paying", "paying"]);
  expect(result.outcomes).toEqual([200, 409]);
  expect(result.finalStatuses).toEqual(["occupied", "occupied"]);
});

test("receptionist can reopen a paying table from the BillingDesk", async ({ page }) => {
  await page.goto("/staff/");
  const table = await page.evaluate(async () => {
    type Json = Record<string, unknown>;
    const call = async (path: string, method = "GET", body?: Json, csrf?: string, key?: string) => {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (body) headers["Content-Type"] = "application/json";
      if (csrf) headers["X-CSRF-Token"] = csrf;
      if (key) headers["Idempotency-Key"] = key;
      const response = await fetch(path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, body: await response.json().catch(() => ({})) as Json };
    };
    const requireStatus = (response: { status: number; body: Json }, status: number, label: string) => {
      if (response.status !== status) throw new Error(`${label}: expected ${status}, received ${response.status}: ${JSON.stringify(response.body)}`);
      return response.body;
    };
    const manager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    const csrf = String(manager.csrfToken);
    const prefix = `U${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "โซนทดสอบหน้าบิล", nameEn: "Synthetic BillingDesk UI", capacity: 4,
    }, csrf), 201, "create zone");
    const createdTable = requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 2, layoutX: 50, layoutY: 50,
    }, csrf), 201, "create table");
    const dining = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", {
      partySize: 1, tableIds: [createdTable.id],
    }, csrf), 201, "seat synthetic guest");
    requireStatus(await call(`/api/v1/public/tables/${String(createdTable.qrLocator)}/resolve`, "POST"), 200, "resolve table QR");
    const order = requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
    }, undefined, crypto.randomUUID()), 201, "submit order");
    const cook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
    const queue = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read kitchen queue");
    const item = (queue.items as Array<{ id: string; orderId: string; revision: number }>).find((row) => row.orderId === order.id);
    if (!item) throw new Error("The order did not reach the kitchen.");
    requireStatus(await call(`/api/v1/staff/kitchen/items/${item.id}/transition`, "POST", {
      expectedRevision: item.revision, action: "accept",
    }, String(cook.csrfToken)), 200, "accept order");
    const billManager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login before bill");
    requireStatus(await call(`/api/v1/staff/billing/sessions/${String(dining.id)}/request`, "POST", {},
      String(billManager.csrfToken), crypto.randomUUID()), 201, "request bill");
    requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "receptionist login");
    return { id: String(createdTable.id), displayId: String(createdTable.displayId) };
  });

  await page.goto("/staff/");
  await page.getByRole("button", { name: "ใบแจ้งยอด", exact: true }).click();
  const reopen = page.getByRole("button", { name: "เปิดโต๊ะให้สั่งเพิ่ม", exact: true });
  await expect(reopen).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await reopen.click();
  await expect(page.getByRole("status").filter({ hasText: "เปิดโต๊ะให้สั่งเพิ่มแล้ว" })).toBeVisible();
  const tableStatus = await page.evaluate(async (tableId) => {
    const response = await fetch("/api/v1/staff/tables/cleaning", { headers: { Accept: "application/json" } });
    const body = await response.json() as { tables: Array<{ id: string; status: string }> };
    if (!response.ok) throw new Error("Could not verify the reopened table state.");
    return body.tables.find((entry) => entry.id === tableId)?.status;
  }, table.id);
  expect(tableStatus, `table ${table.displayId} should be occupied after receptionist reopens the bill`).toBe("occupied");
});

test("refuses reopening after a payment attempt or discount", async ({ page }) => {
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
    const requireStatus = (response: { status: number; body: Json }, status: number, label: string) => {
      if (response.status !== status) throw new Error(`${label}: expected ${status}, received ${response.status}: ${JSON.stringify(response.body)}`);
      return response.body;
    };
    const blocked = [] as Array<{ paymentAttempt: number; reopen: number; tableStatus: string }>;
    for (const [index, kind] of ["payment", "discount"].entries()) {
      const manager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
      const csrf = String(manager.csrfToken);
      const prefix = `G${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
      const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
        prefix, nameTh: "โซนตรวจสอบการเปิดโต๊ะ", nameEn: "Synthetic reopen guard", capacity: 4,
      }, csrf), 201, "create zone");
      const table = requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
        tableNumber: index + 1, capacity: 2, layoutX: 50, layoutY: 50,
      }, csrf), 201, "create table");
      const dining = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", {
        partySize: 1, tableIds: [table.id],
      }, csrf), 201, "seat synthetic guest");
      requireStatus(await call(`/api/v1/public/tables/${String(table.qrLocator)}/resolve`, "POST"), 200, "resolve table QR");
      const order = requireStatus(await call("/api/v1/public/orders", "POST", {
        locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
      }, undefined, crypto.randomUUID()), 201, "submit order");
      const cook = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-cook" }), 201, "cook login");
      const queue = requireStatus(await call("/api/v1/staff/kitchen/orders"), 200, "read kitchen queue");
      const item = (queue.items as Array<{ id: string; orderId: string; revision: number }>).find((entry) => entry.orderId === order.id);
      if (!item) throw new Error("The item did not reach the kitchen.");
      requireStatus(await call(`/api/v1/staff/kitchen/items/${item.id}/transition`, "POST", {
        expectedRevision: item.revision, action: "accept",
      }, String(cook.csrfToken)), 200, "accept item");
      const billManager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login for bill");
      const billCsrf = String(billManager.csrfToken);
      const bill = requireStatus(await call(`/api/v1/staff/billing/sessions/${String(dining.id)}/request`, "POST", {}, billCsrf, crypto.randomUUID()), 201, "request bill");
      const detail = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}`), 200, "read bill");
      let billRevision = Number((detail.bill as Json).revision);
      let paymentAttempt = 204;
      if (kind === "payment") {
        const payment = await call(`/api/v1/staff/billing/${String(bill.billId)}/payments`, "POST", {
          method: "cash", claimedAmountSatang: Number((detail.bill as Json).totalSatang), transactionReference: null,
        }, billCsrf, crypto.randomUUID());
        requireStatus(payment, 201, "submit pending cash");
        paymentAttempt = payment.status;
      } else {
        const discount = requireStatus(await call(`/api/v1/staff/billing/${String(bill.billId)}/discount`, "POST", {
          expectedRevision: billRevision, amountSatang: 1, reason: "Synthetic reopen guard",
        }, billCsrf, crypto.randomUUID()), 201, "apply discount");
        billRevision = Number(discount.revision);
      }
      const receptionist = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-staff" }), 201, "receptionist login");
      const attempt = await call(`/api/v1/staff/billing/sessions/${String(dining.id)}/reopen`, "POST", {
        expectedBillRevision: billRevision, expectedSessionRevision: Number(dining.revision),
      }, String(receptionist.csrfToken), crypto.randomUUID());
      const tables = requireStatus(await call("/api/v1/staff/tables/cleaning"), 200, "read table status");
      blocked.push({ paymentAttempt, reopen: attempt.status,
        tableStatus: (tables.tables as Array<{ id: string; status: string }>).find((entry) => entry.id === table.id)!.status });
    }
    return blocked;
  });
  expect(result).toEqual([
    { paymentAttempt: 201, reopen: 409, tableStatus: "paying" },
    { paymentAttempt: 204, reopen: 409, tableStatus: "paying" },
  ]);
});
