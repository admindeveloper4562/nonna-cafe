import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

function futureBangkokDate(offsetHours = 48) {
  const date = new Date(Date.now() + offsetHours * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

async function createRequest(request: APIRequestContext, partySize: number) {
  const response = await request.post("/api/v1/reservations", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: {
      locale: "en", businessDate: futureBangkokDate(), requestedTimeLocal: "11:00", partySize,
      seatingPreference: null, guestName: `Synthetic ${partySize}`, contactType: "phone", contactValue: "+66812345678",
      specialRequest: "synthetic test only", consentNoticeVersion: "synthetic-development-v2", privacyNoticeAccepted: true,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return response.json() as Promise<{ reference: string; statusToken: string }>;
}

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

async function transition(page: Page, id: string, csrfToken: string, input: unknown) {
  return page.evaluate(async ({ reservationId, csrf, payload }) => {
    const response = await fetch(`/api/v1/staff/reservations/${reservationId}/status`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  }, { reservationId: id, csrf: csrfToken, payload: input });
}

async function apiMutation(page: Page, url: string, method: string, body: unknown, csrf: string) {
  return page.evaluate(async ({ path, methodName, payload, token }) => {
    const response = await fetch(path, {
      method: methodName,
      headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
      body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  }, { path: url, methodName: method, payload: body, token: csrf });
}

test("staff confirmation is role-checked, revision-guarded and capacity-safe", async ({ page, request }) => {
  await page.goto("/en/reservations");
  const primary = await createRequest(request, 4);
  const colliding = await createRequest(request, 1);
  const competingA = await createRequest(request, 4);
  const competingB = await createRequest(request, 4);
  const date = futureBangkokDate();

  expect((await page.evaluate(async () => (await fetch("/api/v1/staff/reservations")).status))).toBe(401);
  const marketing = await login(page, "dev-marketing");
  expect(marketing.status).toBe(201);
  expect((await page.evaluate(async (dateFilter) => (await fetch(`/api/v1/staff/reservations?date=${dateFilter}`)).status, date))).toBe(403);

  const staff = await login(page, "dev-staff");
  expect(staff.status).toBe(201);
  const listResponse = await page.evaluate(async (dateFilter) => {
    const response = await fetch(`/api/v1/staff/reservations?date=${dateFilter}`);
    return { status: response.status, data: await response.json() as { items: Array<{ id: string; reference: string; revision: number }> } };
  }, date);
  expect(listResponse.status).toBe(200);
  const primaryRow = listResponse.data.items.find((item) => item.reference === primary.reference);
  const collidingRow = listResponse.data.items.find((item) => item.reference === colliding.reference);
  const competingRows = listResponse.data.items.filter((item) => [competingA.reference, competingB.reference].includes(item.reference));
  expect(primaryRow).toBeDefined();
  expect(primaryRow).not.toHaveProperty("contactValue");
  expect(competingRows).toHaveLength(2);
  const csrf = (await page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken));
  const staffDetail = await page.evaluate(async (reservationId) => {
    const response = await fetch(`/api/v1/staff/reservations/${reservationId}`);
    return { status: response.status, body: await response.json() as { contactValue?: string } };
  }, primaryRow!.id);
  expect(staffDetail).toMatchObject({ status: 200, body: { contactValue: "+66812345678" } });

  const unauthorizedMutation = await page.evaluate(async ({ id }) => {
    const response = await fetch(`/api/v1/staff/reservations/${id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
    return response.status;
  }, { id: primaryRow!.id });
  expect(unauthorizedMutation).toBe(403);

  const confirmed = await transition(page, primaryRow!.id, csrf, { expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-a" });
  expect(confirmed.status).toBe(200);
  expect(confirmed.body).toMatchObject({ status: "confirmed", revision: 2, zoneId: "zone-test-a" });
  const stale = await transition(page, primaryRow!.id, csrf, { expectedRevision: 1, action: "arrived", reasonCode: "guest_arrived", zoneId: null });
  expect(stale.status).toBe(409);
  const arrived = await transition(page, primaryRow!.id, csrf, { expectedRevision: 2, action: "arrived", reasonCode: "guest_arrived", zoneId: null });
  expect(arrived.status).toBe(200);
  expect(arrived.body).toMatchObject({ status: "arrived", revision: 3, zoneId: "zone-test-a" });
  expect(await (await request.get(`/api/v1/reservations/${primary.statusToken}`)).json()).toMatchObject({ status: "arrived" });
  const invalid = await transition(page, collidingRow!.id, csrf, { expectedRevision: 1, action: "arrived", reasonCode: "guest_arrived", zoneId: null });
  expect(invalid.status).toBe(422);
  const fullZone = await transition(page, collidingRow!.id, csrf, { expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-a" });
  expect(fullZone.status).toBe(409);
  expect(await (await request.get(`/api/v1/reservations/${colliding.statusToken}`)).json()).toMatchObject({ status: "pending" });
  const cancelledPending = await transition(page, collidingRow!.id, csrf, { expectedRevision: 1, action: "cancel", reasonCode: "staff_cancelled", zoneId: null });
  expect(cancelledPending).toMatchObject({ status: 200, body: { status: "cancelled", revision: 2 } });

  const results = await Promise.all(competingRows.map((row) => transition(page, row.id, csrf, {
    expectedRevision: 1, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-b",
  })));
  expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
  expect(results.filter((result) => result.status === 200)).toHaveLength(1);

  const configBefore = await page.evaluate(async () => await (await fetch("/api/v1/staff/reservation-config")).json() as {
    zones: Array<{ id: string; nameTh: string; nameEn: string; capacity: number; active: boolean; revision: number }>;
    serviceWindows: Array<{ id: string; zoneId: string | null; weekday: number; startsAtLocal: string; endsAtLocal: string; durationMinutes: number; active: boolean; revision: number }>;
    blackouts: Array<{ id: string; businessDate: string; zoneId: string | null; active: boolean; revision: number }>;
    policy: { minLeadMinutes: number };
    latestPolicy: { mode: "synthetic"; enabled: boolean; timeZone: "Asia/Bangkok"; minLeadMinutes: number; maxAdvanceDays: number; minPartySize: number; maxPartySize: number; defaultDurationMinutes: number; statusTokenTtlHours: number; noticeVersion: string };
    currentPolicyRevision: number; latestPolicyRevision: number; latestPolicyState: string;
  });
  const zoneB = configBefore.zones.find((zone) => zone.id === "zone-test-b")!;
  expect(configBefore.latestPolicyState).toBe("published");
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/zones/${zoneB.id}`, "PATCH", {
    expectedRevision: zoneB.revision, nameTh: zoneB.nameTh, nameEn: zoneB.nameEn, capacity: 3, active: true,
  }, csrf)).status).toBe(403);

  const manager = await login(page, "dev-manager");
  const managerCsrf = manager.body.csrfToken!;
  const beforeFeedback = await page.evaluate(async () => await (await fetch("/api/v1/admin/feedback/summary")).json() as { total: number; synthetic: number; averageOverall: number | null });
  const arrivalFeedback = await request.post("/api/v1/feedback", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { locale: "en", overallRating: 4, foodRating: 4, serviceRating: 5, atmosphereRating: 4,
      comment: "Synthetic feedback after arrival.", noticeVersion: "synthetic-feedback-v1", privacyNoticeAccepted: true },
  });
  expect(arrivalFeedback.status()).toBe(201);
  expect(await arrivalFeedback.json()).toMatchObject({ synthetic: true });
  const feedbackOps = await page.evaluate(async () => {
    const [summaryResponse, listResponse] = await Promise.all([
      fetch("/api/v1/admin/feedback/summary"), fetch("/api/v1/admin/feedback?state=all"),
    ]);
    return {
      summaryStatus: summaryResponse.status,
      summary: await summaryResponse.json() as { total: number; synthetic: number; averageOverall: number | null },
      listStatus: listResponse.status,
      list: await listResponse.json() as { entries: Array<{ comment: string | null; synthetic: boolean }> },
    };
  });
  const expectedAverage = Math.round((((beforeFeedback.averageOverall ?? 0) * beforeFeedback.total + 4) / (beforeFeedback.total + 1)) * 100) / 100;
  expect(feedbackOps).toMatchObject({ summaryStatus: 200, summary: { total: beforeFeedback.total + 1, synthetic: beforeFeedback.synthetic + 1, averageOverall: expectedAverage }, listStatus: 200 });
  expect(feedbackOps.list.entries).toContainEqual(expect.objectContaining({ comment: "Synthetic feedback after arrival.", synthetic: true }));

  const weekday = new Date(`${date}T12:00:00+07:00`).getUTCDay();
  const window = configBefore.serviceWindows.find((item) => item.weekday === weekday)!;
  const editableWindow = { zoneId: window.zoneId, weekday: window.weekday, startsAtLocal: window.startsAtLocal, endsAtLocal: window.endsAtLocal, durationMinutes: window.durationMinutes, active: window.active };
  const windowBody = { zoneId: null, weekday, startsAtLocal: "19:00", endsAtLocal: "23:00", durationMinutes: 120, active: true };
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/windows/${window.id}`, "PATCH", { ...editableWindow, expectedRevision: window.revision, startsAtLocal: "16:00", endsAtLocal: "19:00", durationMinutes: 240 }, managerCsrf)).status).toBe(422);
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/windows/${window.id}`, "PATCH", { ...editableWindow, expectedRevision: window.revision, startsAtLocal: "12:00" }, managerCsrf)).status).toBe(409);
  const createdWindow = await apiMutation(page, "/api/v1/admin/reservation-config/windows", "POST", windowBody, managerCsrf);
  expect(createdWindow).toMatchObject({ status: 201, body: { weekday, startsAtLocal: "19:00", synthetic: true, revision: 1 } });
  expect((await apiMutation(page, "/api/v1/admin/reservation-config/windows", "POST", windowBody, managerCsrf)).status).toBe(409);
  expect((await apiMutation(page, "/api/v1/admin/reservation-config/windows", "POST", { ...windowBody, startsAtLocal: "20:00", endsAtLocal: "22:00" }, managerCsrf)).status).toBe(409);
  const revisedWindow = await apiMutation(page, `/api/v1/admin/reservation-config/windows/${window.id}`, "PATCH", { ...editableWindow, expectedRevision: window.revision, endsAtLocal: "18:45" }, managerCsrf);
  expect(revisedWindow).toMatchObject({ status: 200, body: { revision: 2 } });
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/windows/${window.id}`, "PATCH", { ...editableWindow, expectedRevision: window.revision, endsAtLocal: "18:30" }, managerCsrf)).status).toBe(409);

  expect((await apiMutation(page, "/api/v1/admin/reservation-config/blackouts", "POST", { businessDate: date, zoneId: "zone-test-b", reasonCode: "maintenance" }, managerCsrf)).status).toBe(409);
  const closureDate = futureBangkokDate(120);
  const closure = await apiMutation(page, "/api/v1/admin/reservation-config/blackouts", "POST", { businessDate: closureDate, zoneId: null, reasonCode: "private_event" }, managerCsrf);
  expect(closure).toMatchObject({ status: 201, body: { revision: 1, active: true } });
  const closedRequest = await request.post("/api/v1/reservations", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { locale: "en", businessDate: closureDate, requestedTimeLocal: "11:00", partySize: 2, seatingPreference: null,
      guestName: "Synthetic closure check", contactType: "phone", contactValue: "+66812345678", specialRequest: null,
      consentNoticeVersion: "synthetic-development-v2", privacyNoticeAccepted: true },
  });
  expect(closedRequest.status()).toBe(422);
  expect(await closedRequest.json()).toMatchObject({ fieldErrors: { requestedTimeLocal: expect.any(Array) } });
  const closureId = (closure.body as { id: string }).id;
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/blackouts/${closureId}`, "PATCH", { expectedRevision: 1, active: false }, managerCsrf)).status).toBe(200);
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/blackouts/${closureId}`, "PATCH", { expectedRevision: 1, active: true }, managerCsrf)).status).toBe(409);
  const closureWeekday = new Date(`${closureDate}T12:00:00+07:00`).getUTCDay();
  const closureWindow = configBefore.serviceWindows.find((item) => item.weekday === closureWeekday)!;
  const zoneWindow = await apiMutation(page, "/api/v1/admin/reservation-config/windows", "POST", {
    zoneId: "zone-test-a", weekday: closureWeekday, startsAtLocal: "20:00", endsAtLocal: "23:00", durationMinutes: 120, active: true,
  }, managerCsrf);
  expect(zoneWindow).toMatchObject({ status: 201, body: { weekday: closureWeekday, zoneId: "zone-test-a", active: true } });
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/windows/${closureWindow.id}`, "PATCH", {
    zoneId: closureWindow.zoneId, weekday: closureWindow.weekday, startsAtLocal: closureWindow.startsAtLocal,
    endsAtLocal: closureWindow.endsAtLocal, durationMinutes: closureWindow.durationMinutes, active: false, expectedRevision: closureWindow.revision,
  }, managerCsrf)).status).toBe(200);
  const reopenedRequest = await request.post("/api/v1/reservations", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { locale: "en", businessDate: closureDate, requestedTimeLocal: "20:00", partySize: 2, seatingPreference: null,
      guestName: "Synthetic zone-window check", contactType: "phone", contactValue: "+66812345678", specialRequest: null,
      consentNoticeVersion: configBefore.latestPolicy.noticeVersion, privacyNoticeAccepted: true },
  });
  expect(reopenedRequest.status(), await reopenedRequest.text()).toBe(201);
  const reopenedReceipt = await reopenedRequest.json() as { reference: string; statusToken: string };

  const usedCapacity = await apiMutation(page, `/api/v1/admin/reservation-config/zones/${zoneB.id}`, "PATCH", {
    expectedRevision: zoneB.revision, nameTh: zoneB.nameTh, nameEn: zoneB.nameEn, capacity: 3, active: true,
  }, managerCsrf);
  expect(usedCapacity.status).toBe(409);
  const expanded = await apiMutation(page, `/api/v1/admin/reservation-config/zones/${zoneB.id}`, "PATCH", {
    expectedRevision: zoneB.revision, nameTh: zoneB.nameTh, nameEn: zoneB.nameEn, capacity: 7, active: true,
  }, managerCsrf);
  expect(expanded).toMatchObject({ status: 200, body: { capacity: 7, revision: 2 } });
  expect((await apiMutation(page, `/api/v1/admin/reservation-config/zones/${zoneB.id}`, "PATCH", {
    expectedRevision: 2, nameTh: zoneB.nameTh, nameEn: zoneB.nameEn, capacity: 6, active: true,
  }, managerCsrf)).status).toBe(200);

  const draft = await apiMutation(page, "/api/v1/admin/reservation-policy", "POST", {
    ...configBefore.latestPolicy, expectedRevision: configBefore.latestPolicyRevision, minLeadMinutes: 61,
  }, managerCsrf);
  expect(draft).toMatchObject({ status: 201, body: { revision: 2, state: "draft" } });
  const stillPublished = await page.evaluate(async () => await (await fetch("/api/v1/staff/reservation-config")).json() as { policy: { minLeadMinutes: number }; latestPolicy: { minLeadMinutes: number }; currentPolicyRevision: number; latestPolicyState: string });
  expect(stillPublished).toMatchObject({ policy: { minLeadMinutes: 60 }, latestPolicy: { minLeadMinutes: 61 }, currentPolicyRevision: 1, latestPolicyState: "draft" });
  expect((await apiMutation(page, "/api/v1/admin/reservation-policy/2/approve", "POST", { expectedRevision: 2 }, managerCsrf)).status).toBe(200);
  expect((await apiMutation(page, "/api/v1/admin/reservation-policy/2/publish", "POST", { expectedRevision: 2 }, managerCsrf)).status).toBe(403);
  const owner = await login(page, "dev-owner");
  expect((await apiMutation(page, "/api/v1/admin/reservation-policy/2/publish", "POST", { expectedRevision: 2 }, owner.body.csrfToken!)).status).toBe(200);
  const published = await page.evaluate(async () => await (await fetch("/api/v1/staff/reservation-config")).json() as { policy: { minLeadMinutes: number }; latestPolicyState: string });
  expect(published).toMatchObject({ policy: { minLeadMinutes: 61 }, latestPolicyState: "published" });

  const notifications = await page.evaluate(async () => {
    const response = await fetch("/api/v1/admin/notifications");
    return { status: response.status, body: await response.json() as { items: Array<{ id: string; state: string; attempts: number; reference: string }> } };
  });
  expect(notifications.status).toBe(200);
  expect(notifications.body.items.some((item) => item.state === "pending")).toBe(true);
  const processFailure = await apiMutation(page, "/api/v1/admin/notifications/process", "POST", { limit: 1, syntheticOutcome: "transient_failure" }, owner.body.csrfToken!);
  expect(processFailure).toMatchObject({ status: 200, body: { processed: 1, retry: 1, synthetic: true } });
  const failedQueue = await page.evaluate(async () => await (await fetch("/api/v1/admin/notifications")).json() as { items: Array<{ id: string; state: string; attempts: number }> });
  const failedNotification = failedQueue.items.find((item) => item.state === "retry" && item.attempts === 1)!;
  expect(failedNotification).toBeDefined();
  const unchangedReservation = await request.get(`/api/v1/reservations/${primary.statusToken}`);
  expect(await unchangedReservation.json()).toMatchObject({ status: "arrived" });
  expect((await apiMutation(page, `/api/v1/admin/notifications/${failedNotification.id}/retry`, "POST", { expectedAttempts: 1 }, owner.body.csrfToken!)).status).toBe(200);
  const processRetry = await apiMutation(page, "/api/v1/admin/notifications/process", "POST", { limit: 10, syntheticOutcome: "delivered" }, owner.body.csrfToken!);
  expect(processRetry.status).toBe(200);
  const recoveredQueue = await page.evaluate(async () => await (await fetch("/api/v1/admin/notifications")).json() as { items: Array<{ id: string; state: string; attempts: number }> });
  expect(recoveredQueue.items.find((item) => item.id === failedNotification.id)).toMatchObject({ state: "delivered", attempts: 2 });

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Reservations" }).click();
  await page.getByRole("button", { name: "ความจุและนโยบาย" }).click();
  const uiWeekday = [0, 1, 2, 3, 4, 5, 6].find((day) => day !== weekday && day !== closureWeekday)!;
  await page.getByLabel("วัน").first().selectOption(String(uiWeekday));
  await page.getByLabel("เริ่ม").first().fill("20:00");
  await page.getByLabel("สิ้นสุด").first().fill("23:00");
  await page.getByLabel("ระยะเวลาจอง (นาที)").fill("120");
  await page.getByRole("button", { name: "เพิ่มช่วงเวลาจำลอง" }).click();
  await expect(page.getByRole("status")).toContainText("เพิ่มช่วงเวลาจำลองแล้ว");
  const closureForm = page.locator(".admin-res-schedule-form").filter({ has: page.getByLabel("วันที่") });
  await closureForm.getByLabel("วันที่").fill(futureBangkokDate(144));
  await closureForm.getByRole("button", { name: "เพิ่มวันปิดจำลอง" }).click();
  await expect(page.getByRole("status")).toContainText("เพิ่มวันปิดบริการจำลองแล้ว");

  expect((await login(page, "dev-staff")).status).toBe(201);
  await page.goto("/staff/");
  await expect(page.getByRole("heading", { level: 1, name: "รายการสำรองที่นั่ง" })).toBeVisible();
  await page.getByLabel("วันที่").fill(closureDate);
  const staffReservation = page.getByRole("button", { name: new RegExp(reopenedReceipt.reference) });
  await staffReservation.click();
  await page.getByRole("button", { name: "ยืนยันและจัดที่นั่ง" }).click();
  await expect(page.locator(".staff-detail").getByText("ยืนยันแล้ว")).toBeVisible();
  await page.getByRole("button", { name: "บันทึกว่าแขกมาถึง" }).click();
  await expect(page.locator(".staff-detail").getByText("มาถึงแล้ว")).toBeVisible();
  expect(await (await request.get(`/api/v1/reservations/${reopenedReceipt.statusToken}`)).json()).toMatchObject({ status: "arrived" });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await expect(page.locator(".staff-detail")).toBeVisible();
  await expect(page.locator(".staff-detail").getByRole("heading", { name: reopenedReceipt.reference })).toBeVisible();
});
