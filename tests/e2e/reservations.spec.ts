import { expect, test, type APIRequestContext } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const wrangler = require.resolve("wrangler");

function futureBangkokDate(daysAhead = 2) {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

async function requestBody(request: APIRequestContext) {
  const configuration = await (await request.get("/api/v1/reservation-config/public")).json() as {
    policy: { minLeadMinutes: number; maxAdvanceDays: number; minPartySize: number; noticeVersion: string };
    serviceWindows: Array<{ zoneId: string | null; weekday: number; startsAtLocal: string }>;
  };
  const daysAhead = Math.min(configuration.policy.maxAdvanceDays, Math.max(2, Math.ceil(configuration.policy.minLeadMinutes / 1440) + 1));
  const businessDate = futureBangkokDate(daysAhead);
  const weekday = new Date(`${businessDate}T12:00:00+07:00`).getUTCDay();
  const window = configuration.serviceWindows.find((item) => item.weekday === weekday);
  if (!window) throw new Error("No published synthetic reservation service window is available for the test date.");
  return {
    locale: "en",
    businessDate,
    requestedTimeLocal: window.startsAtLocal,
    partySize: configuration.policy.minPartySize,
    seatingPreference: window.zoneId,
    guestName: "Synthetic Guest",
    contactType: "phone",
    contactValue: "+66812345678",
    specialRequest: null,
    consentNoticeVersion: configuration.policy.noticeVersion,
    privacyNoticeAccepted: true,
  };
}

function localSql(sql: string) {
  const output = execFileSync(process.execPath, [wrangler, "d1", "execute", "nonna-local", "--local", "--persist-to", ".local/e2e-state", `--command=${sql}`, "--json"], {
    cwd: process.cwd(), encoding: "utf8", stdio: "pipe", timeout: 20_000,
  });
  return JSON.parse(output) as Array<{ results?: Array<Record<string, unknown>> }>;
}

test("reservation API persists pending requests, returns exact retries and exposes only limited status", async ({ request }) => {
  const key = crypto.randomUUID();
  const body = await requestBody(request);
  const created = await request.post("/api/v1/reservations", { headers: { "Idempotency-Key": key }, data: body });
  expect(created.status(), await created.text()).toBe(201);
  expect(created.headers()["cache-control"]).toBe("no-store");
  const receipt = await created.json();
  expect(receipt).toMatchObject({ status: "pending", synthetic: true });
  expect(receipt.reference).toMatch(/^NNA-[0-9A-F-]{36}$/);
  expect(receipt.statusToken).toMatch(/^[a-f0-9]{64}$/);

  const replay = await request.post("/api/v1/reservations", { headers: { "Idempotency-Key": key }, data: body });
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(receipt);

  const conflicting = await request.post("/api/v1/reservations", {
    headers: { "Idempotency-Key": key }, data: { ...body, guestName: "Different synthetic guest" },
  });
  expect(conflicting.status()).toBe(409);

  const status = await request.get(`/api/v1/reservations/${receipt.statusToken}`);
  expect(status.status()).toBe(200);
  expect(status.headers()["cache-control"]).toBe("no-store");
  expect(status.headers()["referrer-policy"]).toBe("no-referrer");
  const projection = await status.json();
  expect(projection).toMatchObject({ reference: receipt.reference, status: "pending", locale: "en", partySize: body.partySize });
  expect(projection).not.toHaveProperty("guestName");
  expect(projection).not.toHaveProperty("contactValue");
  expect(projection).not.toHaveProperty("id");
  const unknown = await request.get(`/api/v1/reservations/${"a".repeat(64)}`);
  const expired = await request.get(`/api/v1/reservations/${"e".repeat(64)}`);
  expect(unknown.status()).toBe(404);
  expect(expired.status()).toBe(unknown.status());
});

test("localized reservation form stays unavailable until a real privacy page is published", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/en/reservations");
  await expect(page).toHaveTitle(/Reservations/);
  await expect(page.getByText("No privacy notice is currently published, so requests cannot be submitted.")).toBeVisible();
  await expect(page.getByRole("link", { name: "View the privacy notice" })).toHaveAttribute("href", "/en/policies/privacy");
  await expect(page.getByLabel("Contact name")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send request" })).toHaveCount(0);
});

test("public reservation form consumes published limits, windows, blackouts and localized labels", async ({ page }) => {
  const reservationDate = futureBangkokDate(2);
  const blackoutDate = futureBangkokDate(4);
  const minLeadMinutes = Math.ceil((Date.parse(`${reservationDate}T12:45:00+07:00`) - Date.now()) / 60_000) - 10;
  const configuration = {
    policy: {
      enabled: true,
      minLeadMinutes,
      maxAdvanceDays: 5,
      minPartySize: 3,
      maxPartySize: 5,
      cancellationDeadlineMinutes: 120,
      noticeVersion: "synthetic-reservation-notice-v1",
    },
    zones: [{ id: "synthetic-zone", nameTh: "โซนสังเคราะห์", nameEn: "Synthetic zone" }],
    serviceWindows: Array.from({ length: 7 }, (_, weekday) => ({
      zoneId: "synthetic-zone", weekday, startsAtLocal: "11:00", endsAtLocal: "17:00", durationMinutes: 60,
    })),
    blackouts: [{ businessDate: blackoutDate, zoneId: "synthetic-zone" }],
  };
  await page.route("**/api/v1/reservation-config/public", (route) => route.fulfill({ json: configuration }));
  await page.route("**/api/v1/public/pages/privacy*", (route) => {
    const locale = new URL(route.request().url()).searchParams.get("locale");
    const isThai = locale === "th-TH";
    return route.fulfill({ json: {
      slug: "privacy", locale: isThai ? "th-TH" : "en", revision: 7,
      title: isThai ? "ประกาศความเป็นส่วนตัวทดสอบ" : "Synthetic privacy notice",
      description: "Synthetic browser fixture", blocks: [{ type: "paragraph", text: "Synthetic published notice only." }], synthetic: false,
    } });
  });

  for (const language of [
    { path: "/en/reservations", date: "Preferred date", time: "Preferred time", party: "Party size", seating: "Seating preference", consent: "I have read the published privacy notice", zone: "Synthetic zone", notice: "Synthetic privacy notice", privacyPath: "/en/policies/privacy" },
    { path: "/reservations", date: "วันที่ต้องการ", time: "เวลาที่ต้องการ", party: "จำนวนผู้เข้าร่วม", seating: "ความต้องการด้านที่นั่ง", consent: "ฉันอ่านประกาศความเป็นส่วนตัวที่เผยแพร่แล้ว", zone: "โซนสังเคราะห์", notice: "ประกาศความเป็นส่วนตัวทดสอบ", privacyPath: "/policies/privacy" },
  ]) {
    await page.goto(language.path);
    const date = page.getByLabel(language.date);
    const party = page.getByLabel(language.party);
    const seating = page.getByLabel(language.seating);
    await expect(date).toHaveAttribute("min", futureBangkokDate(0));
    await expect(date).toHaveAttribute("max", futureBangkokDate(5));
    await expect(party.locator("option")).toHaveText(["3", "4", "5"]);
    await expect(seating.locator('option[value="synthetic-zone"]')).toHaveText(language.zone);
    await expect(page.getByRole("link", { name: language.notice })).toHaveAttribute("href", language.privacyPath);
    await expect(page.getByLabel(language.consent)).toBeVisible();

    await date.fill(reservationDate);
    await seating.selectOption("synthetic-zone");
    const time = page.getByLabel(language.time);
    await expect(time.locator('option[value="12:30"]')).toHaveCount(0);
    await expect(time.locator('option[value="12:45"]')).toHaveCount(1);
    await expect(time.locator('option[value="16:00"]')).toHaveCount(1);
    await expect(time.locator('option[value="16:15"]')).toHaveCount(0);

    await date.fill(blackoutDate);
    await expect(time).toBeDisabled();
    await expect(time.locator('option[value="11:00"]')).toHaveCount(0);
  }
});

test("guest cancellation is token-scoped, idempotent and respects the published deadline", async ({ request }) => {
  const config = await (await request.get("/api/v1/reservation-config/public")).json() as { policy: { cancellationDeadlineMinutes: number } };
  expect(config.policy.cancellationDeadlineMinutes).toBe(120);

  const deadlineBody = await requestBody(request);
  const deadlineCreated = await request.post("/api/v1/reservations", { headers: { "Idempotency-Key": crypto.randomUUID() }, data: deadlineBody });
  expect(deadlineCreated.status(), await deadlineCreated.text()).toBe(201);
  const deadlineReceipt = await deadlineCreated.json() as { statusToken: string; reference: string };
  const insideDeadline = new Date(Date.now() + (config.policy.cancellationDeadlineMinutes - 1) * 60_000).toISOString();
  localSql(`UPDATE reservation_requests SET starts_at_utc='${insideDeadline}' WHERE public_reference='${deadlineReceipt.reference}'`);
  const tooLate = await request.post(`/api/v1/reservations/${deadlineReceipt.statusToken}/cancel`);
  expect(tooLate.status()).toBe(409);
  expect(await (await request.get(`/api/v1/reservations/${deadlineReceipt.statusToken}`)).json()).toMatchObject({ status: "pending" });

  const body = await requestBody(request);
  const created = await request.post("/api/v1/reservations", { headers: { "Idempotency-Key": crypto.randomUUID() }, data: body });
  expect(created.status(), await created.text()).toBe(201);
  const receipt = await created.json() as { statusToken: string; reference: string };
  const cancellationResponses = await Promise.all([
    request.post(`/api/v1/reservations/${receipt.statusToken}/cancel`),
    request.post(`/api/v1/reservations/${receipt.statusToken}/cancel`),
  ]);
  expect(cancellationResponses.map((response) => response.status()).sort()).toEqual([200, 200]);
  const projection = await cancellationResponses[0]!.json();
  expect(projection).toMatchObject({ reference: receipt.reference, status: "cancelled", synthetic: true });
  expect(projection).not.toHaveProperty("guestName");
  expect(projection).not.toHaveProperty("contactValue");
  expect(await cancellationResponses[1]!.json()).toEqual(projection);
  const replay = await request.post(`/api/v1/reservations/${receipt.statusToken}/cancel`);
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(projection);
  expect(localSql(`SELECT COUNT(*) AS count FROM reservation_events WHERE reservation_id=(SELECT id FROM reservation_requests WHERE public_reference='${receipt.reference}') AND next_state='cancelled'`)[0]?.results?.[0]?.count).toBe(1);
  expect(localSql(`SELECT COUNT(*) AS count FROM audit_events WHERE action='reservation.customer_cancelled' AND entity_id=(SELECT id FROM reservation_requests WHERE public_reference='${receipt.reference}')`)[0]?.results?.[0]?.count).toBe(1);
  expect((await request.post(`/api/v1/reservations/${"a".repeat(64)}/cancel`)).status()).toBe(404);
});

test("a stale guest cancellation preserves a concurrently created confirmation email", async ({ request }) => {
  const body = { ...(await requestBody(request)), contactType: "email", contactValue: "cancel-race@example.test" };
  const created = await request.post("/api/v1/reservations", { headers: { "Idempotency-Key": crypto.randomUUID() }, data: body });
  expect(created.status(), await created.text()).toBe(201);
  const receipt = await created.json() as { statusToken: string; reference: string };
  const reservationId = localSql(`SELECT id FROM reservation_requests WHERE public_reference='${receipt.reference}'`)[0]?.results?.[0]?.id as string;
  expect(reservationId).toBeTruthy();

  const trigger = `guest_cancel_confirmation_race_${crypto.randomUUID().replaceAll("-", "")}`;
  localSql(`CREATE TRIGGER ${trigger} BEFORE UPDATE OF status ON reservation_requests
    WHEN OLD.id='${reservationId}' AND OLD.status='pending' AND NEW.status='cancelled'
    BEGIN
      UPDATE reservation_requests SET status='confirmed', revision=revision+1, updated_at=NEW.updated_at WHERE id=OLD.id;
      INSERT INTO reservation_events (id,reservation_id,event_key,prior_state,next_state,actor_id,reason_code,request_id,occurred_at,revision)
        VALUES ('${crypto.randomUUID()}','${reservationId}','race-confirmed:${reservationId}','pending','confirmed',NULL,'staff_accepted','race-test',NEW.updated_at,OLD.revision+1);
      INSERT INTO notification_outbox (id,reservation_id,event_type,channel,state,idempotency_key,attempts,created_at,updated_at)
        VALUES ('${crypto.randomUUID()}','${reservationId}','reservation.confirmed','email','pending',
          'reservation-change:${reservationId}:' || (OLD.revision+1),0,NEW.updated_at,NEW.updated_at);
      SELECT RAISE(IGNORE);
    END`);

  try {
    const cancellation = await request.post(`/api/v1/reservations/${receipt.statusToken}/cancel`);
    expect(cancellation.status()).toBe(409);
    expect(await (await request.get(`/api/v1/reservations/${receipt.statusToken}`)).json()).toMatchObject({
      reference: receipt.reference, status: "confirmed",
    });
    expect(localSql(`SELECT state,event_type FROM notification_outbox
      WHERE reservation_id='${reservationId}' AND idempotency_key='reservation-change:${reservationId}:2'`)[0]?.results?.[0])
      .toEqual({ state: "pending", event_type: "reservation.confirmed" });
    expect(localSql(`SELECT COUNT(*) AS count FROM audit_events
      WHERE action='reservation.customer_cancelled' AND entity_id='${reservationId}'`)[0]?.results?.[0]?.count).toBe(0);
  } finally {
    localSql(`DROP TRIGGER IF EXISTS ${trigger}`);
  }
});
