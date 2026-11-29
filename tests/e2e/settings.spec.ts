import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

async function mutate(page: Page, path: string, body: unknown, csrf: string) {
  return page.evaluate(async ({ url, payload, token }) => {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token }, body: JSON.stringify(payload) });
    return { status: response.status, body: await response.json() };
  }, { url: path, payload: body, token: csrf });
}

function emptySettings() {
  return {
    displayNameTh: null, displayNameEn: null, phone: null, email: null, addressTh: null, addressEn: null,
    directionsUrl: null,
    openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown", opensAt: null, closesAt: null })),
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null },
    enabledLanguages: ["th", "en"], orderingDeviceLimit: 20, reservationRequestsEnabled: false,
    emailNotificationsEnabled: false, lineNotificationsEnabled: false, privacyContact: null, privacyNoticeUrl: null,
  };
}

test("restaurant settings stay versioned, truthful and development-only", async ({ page }) => {
  await page.goto("/en/reservations");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  expect(await page.evaluate(async () => (await fetch("/api/v1/admin/restaurant-settings")).status)).toBe(403);

  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const initial = await page.evaluate(async () => await (await fetch("/api/v1/admin/restaurant-settings")).json() as { current: unknown; latest: unknown; latestRevision: number });
  expect(initial).toEqual({ current: null, latest: null, latestRevision: 0 });

  const invalid = emptySettings();
  invalid.openingHours[0] = { weekday: 0, status: "open", opensAt: null, closesAt: null };
  expect((await mutate(page, "/api/v1/admin/restaurant-settings/drafts", { expectedRevision: 0, settings: invalid }, owner.body.csrfToken!)).status).toBe(422);
  const firstDraft = await mutate(page, "/api/v1/admin/restaurant-settings/drafts", { expectedRevision: 0, settings: emptySettings() }, owner.body.csrfToken!);
  expect(firstDraft).toMatchObject({ status: 201, body: { revision: 1, state: "draft" } });
  expect((await mutate(page, "/api/v1/admin/restaurant-settings/drafts", { expectedRevision: 0, settings: emptySettings() }, owner.body.csrfToken!)).status).toBe(409);
  expect((await mutate(page, "/api/v1/admin/restaurant-settings/1/approve", { expectedRevision: 1 }, owner.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, "/api/v1/admin/restaurant-settings/1/publish", { expectedRevision: 1 }, owner.body.csrfToken!)).status).toBe(200);
  const publicView = await page.evaluate(async () => {
    const response = await fetch("/api/v1/public/restaurant-settings?locale=en");
    return { status: response.status, noindex: response.headers.get("x-robots-tag"), body: await response.json() };
  });
  expect(publicView).toMatchObject({ status: 200, noindex: "noindex, nofollow", body: { revision: 1, locale: "en", displayName: null, address: null, synthetic: true } });

  const disabledFlags = { ...emptySettings(), privacyContact: "owner-only@nonna.test" };
  disabledFlags.emailNotificationsEnabled = true;
  const secondDraft = await mutate(page, "/api/v1/admin/restaurant-settings/drafts", { expectedRevision: 1, settings: disabledFlags }, owner.body.csrfToken!);
  expect(secondDraft).toMatchObject({ status: 201, body: { revision: 2, state: "draft" } });
  expect((await mutate(page, "/api/v1/admin/restaurant-settings/2/approve", { expectedRevision: 2 }, owner.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, "/api/v1/admin/restaurant-settings/2/publish", { expectedRevision: 2 }, owner.body.csrfToken!)).status).toBe(403);
  expect(await page.evaluate(async () => (await (await fetch("/api/v1/public/restaurant-settings?locale=th")).json() as { revision: number }).revision)).toBe(1);

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("ชื่อภาษาอังกฤษ").fill("Synthetic local name");
  await page.getByRole("button", { name: "บันทึกร่าง revision ใหม่" }).click();
  await expect(page.getByRole("status")).toContainText("บันทึก revision");
  await page.goto("/en/visit");
  await expect(page.getByRole("heading", { level: 1, name: "Visit us" })).toBeVisible();
  await expect(page.getByText("Synthetic local settings, not restaurant-approved information.")).toBeVisible();
  await expect(page.locator(".visit-settings").getByText("Location awaiting confirmation")).toBeVisible();

  const delegated = await login(page, "dev-manager");
  expect(delegated.status).toBe(201);
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "ข้อมูลร้านและนโยบาย" })).toBeVisible();
  await page.getByLabel("โทรศัพท์").fill("020000000");
  await page.getByRole("button", { name: "บันทึกร่าง revision ใหม่" }).click();
  await expect(page.getByRole("status")).toContainText("บันทึก revision");
  const delegatedChecks = await page.evaluate(async ({ csrf }) => {
    const current = await fetch("/api/v1/admin/settings").then((response) => response.json()) as { latestRevision: number; redacted?: boolean; latest?: { settings: { privacyContact: string | null; emailNotificationsEnabled: boolean } } };
    const forbidden = await fetch("/api/v1/admin/settings", {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: current.latestRevision, lineNotificationsEnabled: true }),
    });
    const revision = current.latestRevision;
    const send = (phone: string) => fetch("/api/v1/admin/settings", {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: revision, phone }),
    });
    const concurrent = await Promise.all([send("020000001"), send("020000002")]);
    return { forbidden: forbidden.status, concurrent: concurrent.map((response) => response.status).sort(), redacted: current.redacted, privacyContact: current.latest?.settings.privacyContact, emailNotificationsEnabled: current.latest?.settings.emailNotificationsEnabled };
  }, { csrf: delegated.body.csrfToken! });
  expect(delegatedChecks).toEqual({ forbidden: 403, concurrent: [200, 409], redacted: true, privacyContact: null, emailNotificationsEnabled: false });
});
