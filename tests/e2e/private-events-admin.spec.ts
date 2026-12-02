import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

function futureBangkokDate(offsetDays = 10) {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

async function createReservation(request: APIRequestContext, date: string, guestName: string) {
  const response = await request.post("/api/v1/reservations", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: {
      locale: "en", businessDate: date, requestedTimeLocal: "17:00", partySize: 2,
      seatingPreference: null, guestName, contactType: "phone", contactValue: "+66812345678",
      specialRequest: null, consentNoticeVersion: "synthetic-development-v2", privacyNoticeAccepted: true,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  return response.json() as Promise<{ reference: string }>;
}

async function signIn(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

test("manager creates a contact-free private event and drafts then approves menu preorders", async ({ page, request }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/");

  const guestName = `Synthetic private event guest ${Date.now()}`;
  const date = futureBangkokDate();
  const reservation = await createReservation(request, date, guestName);
  const manager = await signIn(page, "dev-manager");
  expect(manager.status).toBe(201);
  const reservationState = await page.evaluate(async ({ reservationReference, serviceDate, csrfToken }) => {
    const response = await fetch(`/api/v1/staff/reservations?date=${encodeURIComponent(serviceDate)}`);
    const list = await response.json() as { items: Array<{ id: string; reference: string; revision: number; zoneId: string | null }> };
    const item = list.items.find((entry) => entry.reference === reservationReference);
    if (!item) return { status: response.status, missing: true };
    const transition = await fetch(`/api/v1/staff/reservations/${item.id}/status`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      body: JSON.stringify({ expectedRevision: item.revision, action: "confirm", reasonCode: "staff_accepted", zoneId: "zone-test-b" }),
    });
    return { status: transition.status, body: await transition.json() as { status?: string; revision?: number; zoneId?: string | null } };
  }, { reservationReference: reservation.reference, serviceDate: date, csrfToken: manager.body.csrfToken! });
  expect(reservationState).toMatchObject({ status: 200, body: { status: "confirmed", zoneId: "zone-test-b" } });
  const table = await page.evaluate(async (csrfToken) => {
    const layoutResponse = await fetch("/api/v1/admin/zones");
    const layout = await layoutResponse.json() as { zones: Array<{ id: string; tables: Array<{ tableNumber: number }> }> };
    const zone = layout.zones.find((item) => item.id === "zone-test-b");
    if (!zone) return { status: layoutResponse.status, id: null };
    const tableNumber = Math.max(0, ...zone.tables.map((item) => item.tableNumber)) + 1;
    const response = await fetch(`/api/v1/admin/zones/${zone.id}/tables`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      body: JSON.stringify({ tableNumber, capacity: 4, layoutX: 50, layoutY: 50 }),
    });
    const body = await response.json() as { id?: string };
    return { status: response.status, id: body.id ?? null };
  }, manager.body.csrfToken!);
  expect(table.status).toBe(201);
  expect(table.id).toBeTruthy();

  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "วันนี้ในพื้นที่จัดการ" })).toBeVisible();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Reservations" }).click();
  await page.getByRole("button", { name: "งานเลี้ยงส่วนตัว" }).click();
  await page.getByLabel("วันที่สำรอง").fill(date);

  const reservationSelect = page.getByLabel("รายการสำรองที่ยืนยันและจัดโซนแล้ว");
  await expect(reservationSelect.locator("option").filter({ hasText: reservation.reference })).toHaveCount(1);
  const reservationOption = reservationSelect.locator("option").filter({ hasText: reservation.reference });
  await reservationSelect.selectOption((await reservationOption.getAttribute("value"))!);
  await page.getByLabel("ชื่องาน").fill(`Synthetic gathering ${date}`);
  await page.getByRole("button", { name: "สร้างงานเลี้ยงจากรายการนี้" }).click();
  await expect(page.getByRole("heading", { name: `Synthetic gathering ${date}` })).toBeVisible();
  await expect(page.getByText(/ยังไม่มีนโยบายที่เผยแพร่/)).toBeVisible();
  await expect(page.getByText(/ห้ามเรียกเก็บหรือรับปากเงินมัดจำ/)).toBeVisible();
  await expect(page.getByText(guestName)).toHaveCount(0);
  await expect(page.getByText("+66812345678")).toHaveCount(0);

  const menuChoice = page.getByLabel("รายการ 1", { exact: true });
  await expect(menuChoice.locator("option").nth(1)).toBeAttached();
  await menuChoice.selectOption({ index: 1 });
  await page.getByRole("button", { name: "บันทึกร่างสั่งล่วงหน้า" }).click();
  await expect(page.getByRole("status").filter({ hasText: "บันทึกร่างรายการสั่งล่วงหน้าแล้ว" })).toBeVisible();
  await page.getByRole("button", { name: "อนุมัติรายการสั่งล่วงหน้า" }).click();
  await expect(page.getByRole("status").filter({ hasText: "อนุมัติรายการสั่งล่วงหน้าแล้ว" })).toBeVisible();
  await expect(page.getByText("อนุมัติแล้ว · จะตรวจเมนูและสร้างออร์เดอร์หลังยืนยันการมาถึงเท่านั้น")).toBeVisible();

  const eventProjection = await page.evaluate(async () => {
    const response = await fetch("/api/v1/admin/private-events");
    return await response.json() as { events: Array<Record<string, unknown>> };
  });
  const savedEvent = eventProjection.events.find((event) => event.eventLabel === `Synthetic gathering ${date}`) as { id: string } | undefined;
  if (!savedEvent) throw new Error("The synthetic private event was not saved.");
  const savedEventProjection = eventProjection.events.find((event) => event.id === savedEvent.id)!;
  expect(savedEventProjection).toMatchObject({ depositPolicyStatus: "unconfigured", preorderStatus: "approved" });
  expect(savedEventProjection).not.toHaveProperty("guestName");
  expect(savedEventProjection).not.toHaveProperty("contactValue");

  const staff = await signIn(page, "dev-staff");
  const arrival = await page.evaluate(async ({ reservationReference, serviceDate, tableId, csrfToken }) => {
    const listResponse = await fetch(`/api/v1/staff/reservations?date=${encodeURIComponent(serviceDate)}`);
    const list = await listResponse.json() as { items: Array<{ id: string; reference: string; revision: number }> };
    const item = list.items.find((entry) => entry.reference === reservationReference);
    if (!item) return { status: listResponse.status, missing: true };
    const response = await fetch(`/api/v1/staff/reservations/${item.id}/status`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      body: JSON.stringify({ expectedRevision: item.revision, action: "arrived", reasonCode: "guest_arrived", zoneId: null, tableIds: [tableId] }),
    });
    return { status: response.status, body: await response.json() as { diningSessionId?: string } };
  }, { reservationReference: reservation.reference, serviceDate: date, tableId: table.id, csrfToken: staff.body.csrfToken! });
  expect(arrival.status).toBe(200);
  const diningSessionId = arrival.body?.diningSessionId;
  if (!diningSessionId) throw new Error("Reservation arrival did not create a dining session.");

  const managerAgain = await signIn(page, "dev-manager");
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Reservations" }).click();
  await page.getByRole("button", { name: "งานเลี้ยงส่วนตัว" }).click();
  await page.getByRole("button", { name: new RegExp(`Synthetic gathering ${date}`) }).click();
  await expect(page.getByText(/ยืนยันการมาถึงแล้ว · ตรวจสอบราคา/)).toBeVisible();
  const pending = await page.evaluate(async (id) => await (await fetch(`/api/v1/admin/private-events/${id}/preorders`)).json() as {
    event: { revision: number; preorderStatus: string };
  }, savedEvent.id);
  await page.getByRole("button", { name: "ตรวจสอบและแปลงรายการสั่งล่วงหน้า" }).click();
  await expect(page.getByText(/ส่งเข้าคิวแล้ว · ออร์เดอร์/)).toBeVisible();

  const converted = await page.evaluate(async (id) => await (await fetch(`/api/v1/admin/private-events/${id}/preorders`)).json() as {
    event: { preorderStatus: string; revision: number; preorderOrderId: string; preorderOrderTotalSatang: number };
  }, savedEvent.id);
  expect(converted.event).toMatchObject({ preorderStatus: "converted", preorderOrderTotalSatang: expect.any(Number) });
  const replay = await page.evaluate(async ({ id, expectedRevision, csrfToken }) => {
    const response = await fetch(`/api/v1/admin/private-events/${id}/preorders/convert`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
      body: JSON.stringify({ expectedRevision }),
    });
    return { status: response.status, body: await response.json() as { event: { preorderOrderId: string } } };
  }, { id: savedEvent.id, expectedRevision: pending.event.revision, csrfToken: managerAgain.body.csrfToken! });
  expect(replay).toMatchObject({ status: 200, body: { event: { preorderOrderId: converted.event.preorderOrderId } } });
  const billQueue = await page.evaluate(async () => await (await fetch("/api/v1/staff/billing/sessions")).json() as {
    sessions: Array<{ id: string; bill: unknown | null }>;
  });
  expect(billQueue.sessions.find((session) => session.id === diningSessionId)?.bill).toBeNull();
});

test("editing private-event deposits does not change reservation readiness by itself", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/");
  const ownerSession = await signIn(page, "dev-owner");
  expect(ownerSession.status, JSON.stringify(ownerSession.body)).toBe(201);
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Reservations" }).click();
  await page.getByRole("button", { name: "งานเลี้ยงส่วนตัว" }).click();
  await expect(page.getByText("กำลังโหลดข้อมูล…")).toHaveCount(0);
  const initialPolicy = await page.evaluate(async () => await (await fetch("/api/v1/admin/private-event-policy")).json() as {
    latestRevision: number;
  });
  const draftRevision = initialPolicy.latestRevision + 1;

  await page.getByLabel("วิธีจัดการมัดจำ").selectOption("fixed");
  await expect(page.getByLabel("วิธีจัดการมัดจำ")).toHaveValue("fixed");
  await page.getByLabel("จำนวนเงินมัดจำเป็นสตางค์").fill("12500");
  await page.getByRole("button", { name: "บันทึกร่างนโยบาย" }).click();
  await expect(page.getByText(`ร่างล่าสุด revision ${draftRevision} · มัดจำ 12,500 สตางค์ · รอตรวจทาน`)).toBeVisible();
  const draftReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string }> };
  });
  const reservationReadinessStatus = draftReadiness.configuration.categories["reservations-events"].status;
  expect(["missing", "pending_verification"]).toContain(reservationReadinessStatus);
  await page.getByRole("button", { name: "ตรวจทานนโยบาย" }).click();
  await expect(page.getByRole("status").filter({ hasText: "ตรวจทาน revision นโยบายแล้ว" })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Reservations" }).click();
  await page.getByRole("button", { name: "งานเลี้ยงส่วนตัว" }).click();
  await expect(page.getByText(`ร่างล่าสุด revision ${draftRevision} · มัดจำ 12,500 สตางค์ · ตรวจทานแล้ว`)).toBeVisible();
  await expect(page.getByLabel("วิธีจัดการมัดจำ")).toHaveValue("fixed");
  await expect(page.getByLabel("จำนวนเงินมัดจำเป็นสตางค์")).toHaveValue("12500");

  const verifiedReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string }> };
  });
  expect(verifiedReadiness.configuration.categories["reservations-events"].status).toBe(reservationReadinessStatus);
  await page.getByRole("button", { name: "อนุมัตินโยบาย" }).click();
  await expect(page.getByRole("status").filter({ hasText: "อนุมัตินโยบายแล้ว" })).toBeVisible();
  await page.getByRole("button", { name: "เผยแพร่นโยบาย" }).click();
  await expect(page.getByRole("status").filter({ hasText: "เผยแพร่นโยบายแล้ว" })).toBeVisible();
  const publishedReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string }> };
  });
  expect(publishedReadiness.configuration.categories["reservations-events"].status).toBe(reservationReadinessStatus);
});
