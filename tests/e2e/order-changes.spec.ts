import { expect, test } from "@playwright/test";

test("customer order changes serialize with KDS and manager correction preserves the active bill snapshot", async ({ page, browser }) => {
  await page.goto("/menu");
  const setup = await page.evaluate(async () => {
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
    const manager = requireStatus(await call("/api/v1/auth/dev/session", "POST", { userId: "dev-manager" }), 201, "manager login");
    const csrf = String(manager.csrfToken);
    const day = requireStatus(await call("/api/v1/staff/service-days/current"), 200, "service-day status");
    if ((day.serviceDay as { status?: string } | null)?.status !== "open") {
      requireStatus(await call("/api/v1/staff/service-days/open", "POST", {}, csrf), 201, "open service day for order attribution");
    }
    const prefix = `E${crypto.randomUUID().replaceAll("-", "").slice(0, 5).toUpperCase()}`;
    const zone = requireStatus(await call("/api/v1/admin/zones", "POST", {
      prefix, nameTh: "โซนแก้รายการจำลอง", nameEn: "Synthetic order-edit zone", capacity: 4,
    }, csrf), 201, "create zone");
    const table = requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 1, capacity: 4, layoutX: 45, layoutY: 50,
    }, csrf), 201, "create table");
    const session = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", {
      partySize: 2, tableIds: [table.id],
    }, csrf), 201, "seat synthetic guests");
    requireStatus(await call(`/api/v1/public/tables/${String(table.qrLocator)}/resolve`, "POST"), 200, "resolve occupied table QR");
    const initial = requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }],
    }, undefined, crypto.randomUUID()), 201, "submit original food order");
    const cancelCandidate = requireStatus(await call("/api/v1/public/orders", "POST", {
      locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }],
    }, undefined, crypto.randomUUID()), 201, "submit cancellable beverage order");

    const editKey = crypto.randomUUID();
    const editBody = { expectedRevision: 1, items: [{ itemId: "item-sample-thai-dish", quantity: 2 }] };
    const edited = requireStatus(await call(`/api/v1/public/orders/${String(initial.id)}/edit`, "POST", editBody, undefined, editKey), 201, "edit before preparation");
    const editReplay = requireStatus(await call(`/api/v1/public/orders/${String(initial.id)}/edit`, "POST", editBody, undefined, editKey), 200, "replay customer edit");
    const cancelKey = crypto.randomUUID();
    const cancelBody = { expectedRevision: 1 };
    const cancelled = requireStatus(await call(`/api/v1/public/orders/${String(cancelCandidate.id)}/cancel`, "POST", cancelBody, undefined, cancelKey), 201, "cancel before preparation");
    const cancelReplay = requireStatus(await call(`/api/v1/public/orders/${String(cancelCandidate.id)}/cancel`, "POST", cancelBody, undefined, cancelKey), 200, "replay customer cancellation");

    const secondTable = requireStatus(await call(`/api/v1/admin/zones/${String(zone.id)}/tables`, "POST", {
      tableNumber: 2, capacity: 4, layoutX: 55, layoutY: 50,
    }, csrf), 201, "create isolated second table");
    const secondSession = requireStatus(await call("/api/v1/staff/dining-sessions", "POST", {
      partySize: 2, tableIds: [secondTable.id],
    }, csrf), 201, "seat second synthetic party");
    return {
      csrf, sessionId: String(session.id), initialOrderId: String(initial.id),
      editedOrderId: String(edited.replacementOrderId), editedTotalSatang: edited.totalSatang,
      editReplayCreated: editReplay.created, cancelledOrderId: String(cancelCandidate.id),
      cancellationStatus: cancelled.status, cancelReplayCreated: cancelReplay.created,
      firstLocator: String(table.qrLocator), secondLocator: String(secondTable.qrLocator), secondSessionId: String(secondSession.id),
    };
  });

  expect(setup.editedTotalSatang).toBe(33_000);
  expect(setup.editReplayCreated).toBe(false);
  expect(setup.cancellationStatus).toBe("cancelled");
  expect(setup.cancelReplayCreated).toBe(false);

  await page.goto(`/order/${setup.firstLocator}`);
  await expect(page.locator(".guest-order__summary li")).toHaveCount(1);
  const origin = new URL(page.url()).origin;
  const secondGuest = await browser.newContext();
  try {
    const secondPage = await secondGuest.newPage();
    await secondPage.goto("/menu");
    const secondResolution = await secondPage.request.post(`${origin}/api/v1/public/tables/${setup.secondLocator}/resolve`, { headers: { Origin: origin } });
    expect(secondResolution.status()).toBe(200);
    const hiddenOrder = await secondPage.evaluate(async ({ orderId }) => {
      const response = await fetch(`/api/v1/public/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ expectedRevision: 2 }),
      });
      const summary = await fetch("/api/v1/public/dining/current");
      return { status: response.status, summary: await summary.json() as { totalSatang: number; orders: unknown[] } };
    }, { orderId: setup.editedOrderId });
    expect(hiddenOrder.status).toBe(404);
    expect(hiddenOrder.summary.totalSatang).toBe(0);
    expect(hiddenOrder.summary.orders).toHaveLength(0);
  } finally { await secondGuest.close(); }

  const race = await page.evaluate(async ({ orderId }) => {
    type Json = Record<string, unknown>;
    const login = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-cook" }),
    });
    const cook = await login.json() as { csrfToken: string };
    const queueResponse = await fetch("/api/v1/staff/kitchen/orders");
    const queue = await queueResponse.json() as { items: Array<{ id: string; orderId: string; revision: number }> };
    const item = queue.items.find((entry) => entry.orderId === orderId);
    if (!item) throw new Error("The edited food order was not present in the kitchen queue.");
    const editKey = crypto.randomUUID();
    const editBody = { expectedRevision: 1, items: [{ itemId: "item-sample-thai-dish", quantity: 3 }] };
    const [editResponse, acceptanceResponse] = await Promise.all([
      fetch(`/api/v1/public/orders/${orderId}/edit`, {
        method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": editKey }, body: JSON.stringify(editBody),
      }),
      fetch(`/api/v1/staff/kitchen/items/${item.id}/transition`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": cook.csrfToken },
        body: JSON.stringify({ expectedRevision: item.revision, action: "accept" }),
      }),
    ]);
    return {
      edit: { status: editResponse.status, body: await editResponse.json() as Json },
      acceptance: { status: acceptanceResponse.status, body: await acceptanceResponse.json() as Json },
      cookCsrf: cook.csrfToken,
    };
  }, { orderId: setup.editedOrderId });
  const editWonRace = race.edit.status === 201 && race.acceptance.status === 409;
  const acceptanceWonRace = race.edit.status === 409 && race.acceptance.status === 200;
  expect(editWonRace || acceptanceWonRace).toBe(true);
  const activeOrderId = editWonRace ? String(race.edit.body.replacementOrderId) : setup.editedOrderId;

  const started = await page.evaluate(async ({ orderId, csrf }) => {
    type Json = Record<string, unknown>;
    const queue = await fetch("/api/v1/staff/kitchen/orders").then((response) => response.json()) as {
      items: Array<{ id: string; orderId: string; revision: number; status: string }>;
    };
    let item = queue.items.find((entry) => entry.orderId === orderId);
    if (!item) throw new Error("The order that won the acceptance race is missing from the kitchen queue.");
    if (item.status === "submitted") {
      const accepted = await fetch(`/api/v1/staff/kitchen/items/${item.id}/transition`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ expectedRevision: item.revision, action: "accept" }),
      });
      if (!accepted.ok) throw new Error(`Accept replacement order failed (${accepted.status}).`);
      const refreshed = await fetch("/api/v1/staff/kitchen/orders").then((response) => response.json()) as typeof queue;
      item = refreshed.items.find((entry) => entry.orderId === orderId);
      if (!item) throw new Error("The accepted order could not be reloaded.");
    }
    if (item.status !== "accepted") throw new Error(`Expected accepted status, received ${item.status}.`);
    const preparing = await fetch(`/api/v1/staff/kitchen/items/${item.id}/transition`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: item.revision, action: "start" }),
    });
    const preparingBody = await preparing.json() as Json;
    if (!preparing.ok) throw new Error(`Starting preparation failed (${preparing.status}).`);
    const customerChange = await fetch(`/api/v1/public/orders/${orderId}/edit`, {
      method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ expectedRevision: 3, items: [{ itemId: "item-sample-thai-dish", quantity: 4 }] }),
    });
    return { status: preparing.status, customerChangeStatus: customerChange.status, body: preparingBody };
  }, { orderId: activeOrderId, csrf: race.cookCsrf });
  expect(started.status).toBe(200);
  expect(started.customerChangeStatus).toBe(409);

  const correction = await page.evaluate(async ({ orderId, cookCsrf }) => {
    const denied = await fetch(`/api/v1/staff/orders/${orderId}/correction`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": cookCsrf, "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ expectedRevision: 3, reason: "Synthetic unauthorized correction", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }] }),
    });
    const managerLogin = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-manager" }),
    });
    const manager = await managerLogin.json() as { csrfToken: string };
    const key = crypto.randomUUID();
    const body = { expectedRevision: 3, reason: "Synthetic manager-approved correction", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }] };
    const response = await fetch(`/api/v1/staff/orders/${orderId}/correction`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": manager.csrfToken, "Idempotency-Key": key },
      body: JSON.stringify(body),
    });
    const result = await response.json() as { replacementOrderId: string; totalSatang: number; created: boolean };
    const replay = await fetch(`/api/v1/staff/orders/${orderId}/correction`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": manager.csrfToken, "Idempotency-Key": key },
      body: JSON.stringify(body),
    });
    return { deniedStatus: denied.status, status: response.status, result, replayStatus: replay.status, replay: await replay.json() as { created: boolean } };
  }, { orderId: activeOrderId, cookCsrf: race.cookCsrf });
  expect(correction.deniedStatus).toBe(403);
  expect(correction.status).toBe(201);
  expect(correction.result.totalSatang).toBe(16_500);
  expect(correction.result.created).toBe(true);
  expect(correction.replayStatus).toBe(200);
  expect(correction.replay.created).toBe(false);

  const summary = await page.evaluate(async () => {
    const response = await fetch("/api/v1/public/dining/current");
    return { status: response.status, body: await response.json() as {
      orders: Array<{ orderId: string; revision: number; canChange: boolean; items: unknown[]; totalSatang: number }>;
      totalSatang: number;
    } };
  });
  expect(summary.status).toBe(200);
  expect(summary.body.orders).toHaveLength(1);
  expect(summary.body.orders[0]!.orderId).toBe(correction.result.replacementOrderId);
  expect(summary.body.orders[0]!.revision).toBe(1);
  expect(summary.body.orders[0]!.canChange).toBe(true);
  expect(summary.body.orders[0]!.items).toHaveLength(1);
  expect(summary.body.totalSatang).toBe(correction.result.totalSatang);
  await page.reload();
  await expect(page.locator(".guest-order__summary li")).toHaveCount(1);

  const acceptCorrection = await page.evaluate(async ({ orderId }) => {
    const login = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-cook" }),
    });
    const cook = await login.json() as { csrfToken: string };
    const queue = await fetch("/api/v1/staff/kitchen/orders").then((response) => response.json()) as {
      items: Array<{ id: string; orderId: string; revision: number }>;
    };
    const item = queue.items.find((entry) => entry.orderId === orderId);
    if (!item) throw new Error("The manager-corrected replacement was not routed to the kitchen.");
    const response = await fetch(`/api/v1/staff/kitchen/items/${item.id}/transition`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": cook.csrfToken },
      body: JSON.stringify({ expectedRevision: item.revision, action: "accept" }),
    });
    return response.status;
  }, { orderId: correction.result.replacementOrderId });
  expect(acceptCorrection).toBe(200);

  const managerBill = await page.evaluate(async ({ sessionId }) => {
    const login = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-manager" }),
    });
    const manager = await login.json() as { csrfToken: string };
    const response = await fetch(`/api/v1/staff/billing/sessions/${sessionId}/request`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": manager.csrfToken, "Idempotency-Key": crypto.randomUUID() }, body: "{}",
    });
    const bill = await response.json() as { billId: string };
    const detailResponse = await fetch(`/api/v1/staff/billing/${bill.billId}`);
    return { requestStatus: response.status, detail: await detailResponse.json() as {
      bill: { totalSatang: number }; lines: unknown[];
    } };
  }, { sessionId: setup.sessionId });
  expect(managerBill.requestStatus).toBe(201);
  expect(managerBill.detail.bill.totalSatang).toBe(16_500);
  expect(managerBill.detail.lines).toHaveLength(1);
});
