import { expect, test, type Page } from "@playwright/test";
import { PaymentPolicySchema } from "../../packages/contracts/src";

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

async function qrSuspension(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/v1/admin/qr-ordering-suspension");
    return { status: response.status, body: await response.json() as { suspended: boolean; revision: number } };
  });
}

async function setQrSuspension(page: Page, suspended: boolean, expectedRevision: number, csrf: string) {
  return page.evaluate(async ({ nextState, revision, token }) => {
    const response = await fetch("/api/v1/admin/qr-ordering-suspension", {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
      body: JSON.stringify({ suspended: nextState, expectedRevision: revision }),
    });
    return { status: response.status, body: await response.json() as { suspended?: boolean; revision?: number } };
  }, { nextState: suspended, revision: expectedRevision, token: csrf });
}

function emptySettings() {
  return {
    displayNameTh: null, displayNameEn: null, phone: null, email: null, addressTh: null, addressEn: null,
    directionsUrl: null, parkingInstructionsTh: null, parkingInstructionsEn: null,
    openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "unknown", opensAt: null, closesAt: null })),
    dateOverrides: [],
    socialLinks: { facebook: null, instagram: null, tiktok: null, line: null },
    enabledLanguages: ["th", "en"], orderingDeviceLimit: 20, reservationRequestsEnabled: false,
    paymentPolicy: PaymentPolicySchema.parse({}),
    emailNotificationsEnabled: false, lineNotificationsEnabled: false, privacyContact: null, privacyNoticeUrl: null,
    icePolicy: { mode: "unconfigured" }, takeawayPackagingPolicy: { mode: "unconfigured" },
  };
}

test("configuration readiness reflects employee and permission records without exposing the roster", async ({ page }) => {
  await page.goto("/");
  expect((await login(page, "dev-manager")).status).toBe(201);
  const readiness = await page.evaluate(async () => {
    const response = await fetch("/api/v1/admin/configuration/readiness");
    return { status: response.status, body: await response.json() as {
      configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
    } };
  });
  expect(readiness.status).toBe(200);
  expect(readiness.body.configuration.categories["employees-permissions"]).toEqual({
    status: "configured", revision: null, lastVerifiedAt: null,
  });
  expect(readiness.body.configuration.categories["brand-media-website"]).toEqual({
    status: "configured", revision: null, lastVerifiedAt: null,
  });
  expect(readiness.body.configuration.categories["privacy-lifecycle"]).toEqual({
    status: "missing", revision: null, lastVerifiedAt: null,
  });
  expect(JSON.stringify(readiness.body)).not.toContain("@nonna.test");
  expect(JSON.stringify(readiness.body)).not.toContain("our-story");
  expect(JSON.stringify(readiness.body)).not.toContain("Sample story");
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "ตั้งค่าร้านบน iPad" })).not.toBeVisible();
  await expect(page.locator(".admin-owner-setup")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "สถานะการตั้งค่า 15 หมวด" })).toBeVisible();
  await expect(page.getByRole("link", { name: "เปิดแดชบอร์ด Resend" })).toHaveAttribute("href", "https://resend.com/domains");
  await expect(page.getByRole("link", { name: "เปิดแดชบอร์ด LINE" })).toHaveAttribute("href", "https://developers.line.biz/console/");
  await expect(page.getByText("อ้างอิงนโยบายสังเคราะห์ใน local เท่านั้น ไม่ใช่การอนุมัติจากเจ้าของหรือคำแนะนำทางกฎหมาย")).toBeVisible();
  await expect(page.getByText("แสดงเฉพาะสถานะทะเบียนพนักงานและเมทริกซ์สิทธิ์ ไม่แสดงข้อมูลส่วนบุคคล")).toBeVisible();
  await page.setViewportSize({ width: 1180, height: 820 });
  const landscapeSettingsLink = page.getByRole("navigation", { name: "เมนูจัดการ" }).getByRole("button", { name: "Settings" });
  await expect(landscapeSettingsLink).toBeVisible();
  await expect(landscapeSettingsLink).toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("restaurant settings stay versioned, truthful and development-only", async ({ page }) => {
  await page.goto("/en/reservations");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  expect(await page.evaluate(async () => (await fetch("/api/v1/admin/restaurant-settings")).status)).toBe(403);
  const managerPolicyEdit = await page.evaluate(async (csrf) => (await fetch("/api/v1/admin/settings", {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ expectedRevision: 0, icePolicy: { mode: "included" } }),
  })).status, manager.body.csrfToken!);
  expect(managerPolicyEdit).toBe(403);

  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  await page.goto("/admin/");
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "ข้อมูลร้านและนโยบาย" })).toBeVisible();
  const initial = await page.evaluate(async () => await (await fetch("/api/v1/admin/restaurant-settings")).json() as {
    current: { revision: number } | null;
    latest: { revision: number; state: string; settings: ReturnType<typeof emptySettings> } | null;
    latestRevision: number;
  });
  await expect(page.getByLabel("นโยบายน้ำแข็ง · รูปแบบ")).toHaveValue(initial.latest?.settings.icePolicy.mode ?? "unconfigured");
  await expect(page.getByLabel("นโยบายบรรจุภัณฑ์กลับบ้าน · รูปแบบ")).toHaveValue(initial.latest?.settings.takeawayPackagingPolicy.mode ?? "unconfigured");
  const startingRevision = initial.latestRevision;
  expect(startingRevision).toBeGreaterThanOrEqual(0);
  expect(initial.latest?.revision ?? 0).toBe(startingRevision);
  expect(initial.current?.revision ?? 0).toBeLessThanOrEqual(startingRevision);

  const invalid = emptySettings();
  invalid.openingHours[0] = { weekday: 0, status: "open", opensAt: null, closesAt: null };
  expect((await mutate(page, "/api/v1/admin/restaurant-settings/drafts", { expectedRevision: startingRevision, settings: invalid }, owner.body.csrfToken!)).status).toBe(422);
  const allClosedHours = Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "closed" as const, opensAt: null, closesAt: null }));
  const validProfile = { ...emptySettings(), displayNameEn: "Synthetic local name", openingHours: allClosedHours };
  const firstDraft = await mutate(page, "/api/v1/admin/restaurant-settings/drafts", { expectedRevision: startingRevision, settings: validProfile }, owner.body.csrfToken!);
  const firstRevision = startingRevision + 1;
  expect(firstDraft).toMatchObject({ status: 201, body: { revision: firstRevision, state: "draft" } });
  expect((await mutate(page, "/api/v1/admin/restaurant-settings/drafts", { expectedRevision: startingRevision, settings: validProfile }, owner.body.csrfToken!)).status).toBe(409);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${firstRevision}/approve`, { expectedRevision: firstRevision }, owner.body.csrfToken!)).status).toBe(409);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${firstRevision}/verify`, { expectedRevision: firstRevision }, owner.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${firstRevision}/approve`, { expectedRevision: firstRevision }, owner.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${firstRevision}/publish`, { expectedRevision: firstRevision }, owner.body.csrfToken!)).status).toBe(200);
  const publicView = await page.evaluate(async () => {
    const response = await fetch("/api/v1/public/restaurant-settings?locale=en");
    return { status: response.status, noindex: response.headers.get("x-robots-tag"), body: await response.json() };
  });
  expect(publicView).toMatchObject({ status: 200, noindex: "noindex, nofollow", body: { revision: firstRevision, locale: "en", displayName: "Synthetic local name", address: null, synthetic: true } });

  const disabledFlags = { ...validProfile, privacyContact: "owner-only@nonna.test" };
  disabledFlags.emailNotificationsEnabled = true;
  const secondRevision = firstRevision + 1;
  const secondDraft = await mutate(page, "/api/v1/admin/restaurant-settings/drafts", { expectedRevision: firstRevision, settings: disabledFlags }, owner.body.csrfToken!);
  expect(secondDraft).toMatchObject({ status: 201, body: { revision: secondRevision, state: "draft" } });
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${secondRevision}/verify`, { expectedRevision: secondRevision }, owner.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${secondRevision}/approve`, { expectedRevision: secondRevision }, owner.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${secondRevision}/publish`, { expectedRevision: secondRevision }, owner.body.csrfToken!)).status).toBe(403);
  expect(await page.evaluate(async () => (await (await fetch("/api/v1/public/restaurant-settings?locale=th")).json() as { revision: number }).revision)).toBe(firstRevision);

  const syntheticProfile = { ...emptySettings(), displayNameEn: "Synthetic local name" };
  const unknownHoursRevision = secondRevision + 1;
  const unknownHoursDraft = await mutate(page, "/api/v1/admin/restaurant-settings/drafts", { expectedRevision: secondRevision, settings: syntheticProfile }, owner.body.csrfToken!);
  expect(unknownHoursDraft).toMatchObject({ status: 201, body: { revision: unknownHoursRevision, state: "draft" } });
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${unknownHoursRevision}/verify`, { expectedRevision: unknownHoursRevision }, owner.body.csrfToken!)).status).toBe(422);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${unknownHoursRevision}/approve`, { expectedRevision: unknownHoursRevision }, owner.body.csrfToken!)).status).toBe(409);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${unknownHoursRevision}/publish`, { expectedRevision: unknownHoursRevision }, owner.body.csrfToken!)).status).toBe(409);
  const unknownHoursReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string; revision: number | null }> };
  });
  expect(unknownHoursReadiness.configuration.categories["business-identity"]).toMatchObject({ status: "missing", revision: unknownHoursRevision });

  const completeOpeningHours = Array.from({ length: 7 }, (_, weekday) => weekday === 1
    ? { weekday, status: "closed", opensAt: null, closesAt: null }
    : { weekday, status: "open", opensAt: "10:00", closesAt: "20:00" });
  const completeProfileRevision = unknownHoursRevision + 1;
  const completeProfileDraft = await mutate(page, "/api/v1/admin/restaurant-settings/drafts", {
    expectedRevision: unknownHoursRevision, settings: { ...syntheticProfile, openingHours: completeOpeningHours, icePolicy: { mode: "included" } },
  }, owner.body.csrfToken!);
  expect(completeProfileDraft).toMatchObject({ status: 201, body: { revision: completeProfileRevision, state: "draft" } });
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${unknownHoursRevision}/verify`, { expectedRevision: unknownHoursRevision }, owner.body.csrfToken!)).status).toBe(409);
  const profileVerification = await mutate(page, `/api/v1/admin/restaurant-settings/${completeProfileRevision}/verify`, { expectedRevision: completeProfileRevision }, owner.body.csrfToken!);
  const profileVerificationBody = profileVerification.body as { revision: number; status: string; verifiedAt: string };
  expect(profileVerification).toMatchObject({ status: 200, body: { revision: completeProfileRevision, status: "verified" } });
  expect(typeof profileVerificationBody.verifiedAt).toBe("string");
  const verifiedProfileReadiness = await page.evaluate(async () => {
    const body = await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
      configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
    };
    return body;
  });
  expect(verifiedProfileReadiness.configuration.categories["business-identity"]).toMatchObject({
    status: "verified", revision: completeProfileRevision, lastVerifiedAt: profileVerificationBody.verifiedAt,
  });
  const repeatedProfileVerification = await mutate(page, `/api/v1/admin/restaurant-settings/${completeProfileRevision}/verify`, { expectedRevision: completeProfileRevision }, owner.body.csrfToken!);
  const repeatedProfileVerificationBody = repeatedProfileVerification.body as { verifiedAt: string };
  expect(repeatedProfileVerificationBody.verifiedAt).toBe(profileVerificationBody.verifiedAt);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${completeProfileRevision}/approve`, { expectedRevision: completeProfileRevision }, owner.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${completeProfileRevision}/publish`, { expectedRevision: completeProfileRevision }, owner.body.csrfToken!)).status).toBe(200);
  const publishedServicePolicies = await page.evaluate(async () => await (await fetch("/api/v1/public/restaurant-settings?locale=th")).json() as {
    icePolicy: { mode: string }; takeawayPackagingPolicy: { mode: string };
  });
  expect(publishedServicePolicies).toMatchObject({ icePolicy: { mode: "included" }, takeawayPackagingPolicy: { mode: "unconfigured" } });
  const completeHoursReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
  });
  expect(completeHoursReadiness.configuration.categories["business-identity"]).toMatchObject({
    status: "approved", revision: completeProfileRevision, lastVerifiedAt: profileVerificationBody.verifiedAt,
  });

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("ชื่อภาษาอังกฤษ").fill("Synthetic local name");
  await page.getByRole("button", { name: "บันทึกร่าง revision ใหม่" }).click();
  await expect(page.locator(".admin-success")).toContainText("บันทึก revision");
  const uiRevision = completeProfileRevision + 1;
  await page.getByRole("button", { name: "ยืนยันข้อมูลร้านและเวลาเปิดบริการ" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("ตรวจทานข้อมูลร้านและเวลาเปิดบริการแล้ว");
  await page.locator(".admin-business-settings").getByRole("button", { name: "ตรวจทาน revision" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("ตรวจทาน revision แล้ว");
  await page.locator(".admin-business-settings").getByRole("button", { name: "เผยแพร่ในเครื่อง" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("เผยแพร่ projection สังเคราะห์ในเครื่องแล้ว");
  await page.goto("/en/visit");
  await expect(page.getByRole("heading", { level: 1, name: "Visit us" })).toBeVisible();
  await expect(page.locator("#main-content").getByText("Synthetic local settings, not restaurant-approved information.")).toBeVisible();
  await expect(page.locator(".visit-settings").getByText("Location awaiting confirmation")).toBeVisible();

  const delegated = await login(page, "dev-manager");
  expect(delegated.status).toBe(201);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${uiRevision}/verify`, { expectedRevision: uiRevision }, delegated.body.csrfToken!)).status).toBe(403);
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "ข้อมูลร้านและนโยบาย" })).toBeVisible();
  await page.getByLabel("โทรศัพท์").fill("020000000");
  await page.getByRole("button", { name: "บันทึกร่าง revision ใหม่" }).click();
  await expect(page.getByText(/^บันทึก revision \d+ เป็นร่างแล้ว$/)).toBeVisible();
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

  const initialReadiness = await page.evaluate(async () => {
    const readinessResponse = await fetch("/api/v1/admin/configuration/readiness");
    return { status: readinessResponse.status, body: await readinessResponse.json() as {
      configuration: { environment: string; categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
      providers: Array<Record<string, unknown>>;
    } };
  });
  expect(initialReadiness.status).toBe(200);
  expect(initialReadiness.body.configuration.environment).toBe("synthetic");
  expect(Object.keys(initialReadiness.body.configuration.categories)).toEqual(expect.arrayContaining([
    "employee-roster", "role-capabilities", "staff-ordering-roles", "fulfillment-roles",
  ]));
  const businessIdentityReadiness = initialReadiness.body.configuration.categories["business-identity"];
  const billingReadiness = initialReadiness.body.configuration.categories["billing-settlement-evidence"];
  expect(businessIdentityReadiness.status).toBe("pending_verification");
  expect(businessIdentityReadiness.revision).not.toBeNull();
  expect(billingReadiness).toMatchObject({ status: "missing", revision: businessIdentityReadiness.revision });
  expect(initialReadiness.body.configuration.categories["preparation-delivery-cleaning"]).toMatchObject({ status: "missing", revision: null });
  expect(initialReadiness.body.configuration.categories["reservations-events"]).toEqual({ status: "missing", revision: null, lastVerifiedAt: null });
  expect(Object.keys(initialReadiness.body.providers[0] ?? {}).sort()).toEqual(["adapterStatus", "provider", "setupUrl", "status"]);

  await expect(page.getByRole("heading", { name: "ความพร้อมและสถานีปฏิบัติงาน" })).toBeVisible();
  await page.getByLabel("ชื่อสถานีครัว ภาษาไทย").fill("ครัวทดสอบ");
  await page.getByLabel("ชื่อสถานีครัว ภาษาอังกฤษ").fill("Test kitchen");
  await page.getByLabel("ชื่อสถานีเครื่องดื่ม ภาษาไทย").fill("เครื่องดื่มทดสอบ");
  await page.getByLabel("ชื่อสถานีเครื่องดื่ม ภาษาอังกฤษ").fill("Test beverages");
  const stationBaseline = await page.evaluate(async () => await (await fetch("/api/v1/admin/preparation-stations")).json() as { latestRevision: number });
  const stationRevision = stationBaseline.latestRevision + 1;
  await page.getByRole("button", { name: "บันทึกร่างสถานี" }).click();
  await expect(page.locator(".admin-configuration-management [role='status']")).toContainText(`บันทึกร่าง revision ${stationRevision}`);
  const managerApprove = await mutate(page, `/api/v1/admin/preparation-stations/${stationRevision}/approve`, { expectedRevision: stationRevision }, delegated.body.csrfToken!);
  expect(managerApprove.status).toBe(403);
  const managerVerify = await mutate(page, `/api/v1/admin/preparation-stations/${stationRevision}/verify`, { expectedRevision: stationRevision }, delegated.body.csrfToken!);
  expect(managerVerify.status).toBe(403);
  const configuredReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
  });
  expect(["missing", "pending_verification"]).toContain(configuredReadiness.configuration.categories["preparation-delivery-cleaning"].status);
  expect(configuredReadiness.configuration.categories["preparation-delivery-cleaning"].revision).toBeNull();

  const ownerSession = await login(page, "dev-owner");
  expect(ownerSession.status).toBe(201);
  const servicePolicyDraft = await page.evaluate(async (csrf) => {
    const current = await fetch("/api/v1/admin/settings").then((response) => response.json()) as { latestRevision: number };
    const response = await fetch("/api/v1/admin/settings", {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ expectedRevision: current.latestRevision, icePolicy: { mode: "included" }, takeawayPackagingPolicy: { mode: "included" } }),
    });
    return { status: response.status, body: await response.json() as { revision?: number } };
  }, ownerSession.body.csrfToken!);
  expect(servicePolicyDraft.status).toBe(200);
  const servicePolicyRevision = servicePolicyDraft.body.revision!;
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${servicePolicyRevision}/verify`, { expectedRevision: servicePolicyRevision }, ownerSession.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${servicePolicyRevision}/approve`, { expectedRevision: servicePolicyRevision }, ownerSession.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${servicePolicyRevision}/publish`, { expectedRevision: servicePolicyRevision }, ownerSession.body.csrfToken!)).status).toBe(200);
  const servicePolicyReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
  });
  expect(servicePolicyReadiness.configuration.categories["preparation-delivery-cleaning"]).toMatchObject({ status: "pending_verification", revision: null });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "ตรวจสอบข้อมูลใน revision" }).click();
  await expect(page.locator(".admin-configuration-management [role='status']")).toContainText("ตรวจสอบข้อมูล revision แล้ว");
  const verifiedReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
  });
  expect(verifiedReadiness.configuration.categories["preparation-delivery-cleaning"]).toMatchObject({ status: "verified", revision: null });
  expect(verifiedReadiness.configuration.categories["preparation-delivery-cleaning"].lastVerifiedAt).toBeTruthy();
  const repeatedVerification = await mutate(page, `/api/v1/admin/preparation-stations/${stationRevision}/verify`, { expectedRevision: stationRevision }, ownerSession.body.csrfToken!);
  expect(repeatedVerification).toMatchObject({
    status: 200,
    body: { revision: stationRevision, status: "verified", verifiedAt: verifiedReadiness.configuration.categories["preparation-delivery-cleaning"].lastVerifiedAt },
  });

  const nextStationRevision = stationRevision + 1;
  await page.getByRole("button", { name: "บันทึกร่างสถานี" }).click();
  await expect(page.locator(".admin-configuration-management [role='status']")).toContainText(`บันทึกร่าง revision ${nextStationRevision}`);
  const staleVerification = await mutate(page, `/api/v1/admin/preparation-stations/${stationRevision}/verify`, { expectedRevision: stationRevision }, ownerSession.body.csrfToken!);
  expect(staleVerification.status).toBe(409);
  const newDraftReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
  });
  expect(newDraftReadiness.configuration.categories["preparation-delivery-cleaning"]).toMatchObject({ status: "pending_verification", revision: null, lastVerifiedAt: expect.any(String) });
  await page.getByRole("button", { name: "ตรวจสอบข้อมูลใน revision" }).click();
  await expect(page.locator(".admin-configuration-management [role='status']")).toContainText("ตรวจสอบข้อมูล revision แล้ว");
  await page.getByRole("button", { name: "ตรวจทาน revision" }).last().click();
  await expect(page.locator(".admin-configuration-management [role='status']")).toContainText("ตรวจทาน revision แล้ว");
  await page.getByRole("button", { name: "เผยแพร่ในเครื่อง" }).last().click();
  await expect(page.locator(".admin-configuration-management [role='status']")).toContainText("เผยแพร่ revision");
  const published = await page.evaluate(async () => {
    const response = await fetch("/api/v1/admin/configuration/readiness");
    return { status: response.status, body: await response.json() as { configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> } } };
  });
  expect(published.status).toBe(200);
  expect(published.body.configuration.categories["preparation-delivery-cleaning"]).toMatchObject({ status: "approved", revision: null });
  expect(published.body.configuration.categories["preparation-delivery-cleaning"].lastVerifiedAt).toBeTruthy();
  const stationLabels = await page.evaluate(async () => {
    const response = await fetch("/api/v1/staff/preparation-stations");
    return { status: response.status, body: await response.json() as { stations: Array<{ key: string; displayNameTh: string | null }> } };
  });
  expect(stationLabels).toEqual({ status: 200, body: { stations: [
    { key: "food", displayNameTh: "ครัวทดสอบ", displayNameEn: "Test kitchen" },
    { key: "beverage", displayNameTh: "เครื่องดื่มทดสอบ", displayNameEn: "Test beverages" },
  ] } });
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(page.getByRole("heading", { name: "ความพร้อมและสถานีปฏิบัติงาน" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const operator = await login(page, "dev-manager");
  expect(operator.status).toBe(201);
  await page.goto("/staff/");
  await page.getByRole("button", { name: "คิวครัวอาหาร" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ครัวทดสอบ" })).toBeVisible();
  await page.getByRole("button", { name: "คิวเครื่องดื่ม" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "เครื่องดื่มทดสอบ" })).toBeVisible();

  const paymentOwner = await login(page, "dev-owner");
  expect(paymentOwner.status).toBe(201);
  const paymentProfile = await page.evaluate(async () => await (await fetch("/api/v1/admin/restaurant-settings")).json() as {
    latestRevision: number; latest: { settings: ReturnType<typeof emptySettings> };
  });
  const paymentSettings = {
    ...paymentProfile.latest.settings,
    paymentPolicy: {
      ...paymentProfile.latest.settings.paymentPolicy,
      acceptedMethods: ["cash"],
      receipt: { ...paymentProfile.latest.settings.paymentPolicy.receipt, displayNameTh: "Synthetic receipt", paperWidthMm: 58, manualFallbackEnabled: false },
    },
  };
  const paymentDraft = await mutate(page, "/api/v1/admin/restaurant-settings/drafts", {
    expectedRevision: paymentProfile.latestRevision, settings: paymentSettings,
  }, paymentOwner.body.csrfToken!);
  expect(paymentDraft.status).toBe(201);
  const paymentRevision = (paymentDraft.body as { revision: number }).revision;
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${paymentRevision}/verify`, { expectedRevision: paymentRevision }, paymentOwner.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${paymentRevision}/approve`, { expectedRevision: paymentRevision }, paymentOwner.body.csrfToken!)).status).toBe(200);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${paymentRevision}/publish`, { expectedRevision: paymentRevision }, paymentOwner.body.csrfToken!)).status).toBe(200);
  const paymentReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string; revision: number | null; lastVerifiedAt: string | null }> };
  });
  expect(paymentReadiness.configuration.categories["billing-settlement-evidence"]).toMatchObject({
    status: "pending_verification", revision: paymentRevision, lastVerifiedAt: expect.any(String),
  });
  const publicPayment = await page.evaluate(async () => await (await fetch("/api/v1/public/restaurant-settings?locale=th")).json() as {
    payment?: { acceptedMethods: string[]; bankAccountNumber: string | null; promptPayIdentifier: string | null };
  });
  expect(publicPayment.payment?.acceptedMethods).toEqual(["cash"]);
  expect(publicPayment.payment).toMatchObject({ bankAccountNumber: null, promptPayIdentifier: null });
});

test("owner cannot verify a service policy that references a non-published menu item", async ({ page }) => {
  await page.goto("/en/");
  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const snapshot = await page.evaluate(async () => await (await fetch("/api/v1/admin/restaurant-settings")).json() as {
    latestRevision: number; latest: { settings: ReturnType<typeof emptySettings> } | null;
  });
  const base = snapshot.latest?.settings ?? emptySettings();
  const settings = {
    ...base,
    displayNameTh: "Synthetic local settings",
    openingHours: Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "closed" as const, opensAt: null, closesAt: null })),
    icePolicy: { mode: "menu_item" as const, menuItemId: "not-a-published-menu-item" },
  };
  const draft = await mutate(page, "/api/v1/admin/restaurant-settings/drafts", {
    expectedRevision: snapshot.latestRevision, settings,
  }, owner.body.csrfToken!);
  expect(draft.status).toBe(201);
  const revision = Number((draft.body as { revision: number }).revision);
  expect((await mutate(page, `/api/v1/admin/restaurant-settings/${revision}/verify`, { expectedRevision: revision }, owner.body.csrfToken!)).status).toBe(422);
});

test("owner resumes revisioned setup and publishes verified date, parking, and payment projections", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/");
  expect((await login(page, "dev-owner")).status).toBe(201);
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "ตั้งค่าร้านบน iPad" })).toBeVisible();
  await expect(page.locator(".admin-owner-setup progress")).toHaveAttribute("max", "15");
  await expect(page.locator(".admin-owner-setup__steps > li")).toHaveCount(15);
  await expect(page.locator('.admin-owner-setup__steps [data-category="identity-security-access"]')).toContainText("ต้องดำเนินการหรือรอหลักฐานจากภายนอก");
  await expect(page.locator('.admin-owner-setup__steps [data-category="infrastructure-integrations"] a[href="https://resend.com/domains"]')).toBeVisible();
  await expect(page.locator('.admin-owner-setup__steps [data-category="infrastructure-integrations"] a[href="https://developers.line.biz/console/"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "อัปเดตความคืบหน้าจากข้อมูลที่บันทึก" })).toBeVisible();
  await page.getByLabel("ชื่อสถานีครัว ภาษาไทย").fill("Synthetic unsaved station name");
  await page.getByRole("button", { name: "อัปเดตความคืบหน้าจากข้อมูลที่บันทึก" }).click();
  await expect(page.getByLabel("ชื่อสถานีครัว ภาษาไทย")).toHaveValue("Synthetic unsaved station name");
  await page.getByLabel("ชื่อภาษาไทย").fill("Synthetic payment setup");
  await page.getByLabel("คำแนะนำเรื่องที่จอดรถ ภาษาไทย").fill("Synthetic parking instructions");
  await page.getByLabel("Parking instructions in English").fill("Synthetic parking instructions in English");
  for (const day of ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"]) {
    await page.getByLabel(`สถานะ ${day}`).selectOption("closed");
  }
  await page.getByLabel("นโยบายน้ำแข็ง · รูปแบบ").selectOption("unconfigured");
  await page.getByLabel("นโยบายบรรจุภัณฑ์กลับบ้าน · รูปแบบ").selectOption("unconfigured");
  const priorDateOverrides = page.locator(".admin-business-settings").getByRole("button", { name: /^ลบแถววันพิเศษ/ });
  while (await priorDateOverrides.count()) await priorDateOverrides.first().click();
  await page.getByRole("button", { name: "เพิ่มวันหยุดหรือเวลาเปิดพิเศษ" }).click();
  await page.getByLabel("วันพิเศษ วันที่ 1").fill("2027-12-25");
  await page.getByLabel("สถานะวันหยุดพิเศษ 1").selectOption("open");
  await page.getByLabel("เวลาเปิดพิเศษ 1").fill("10:00");
  await page.getByLabel("เวลาปิดพิเศษ 1").fill("16:00");
  await expect(page.getByLabel("อัตรา VAT (%)")).toHaveValue("");
  const paymentQrSelector = page.getByLabel("ภาพ QR รับชำระที่อนุมัติแล้ว");
  await expect(paymentQrSelector).toHaveValue("");
  await expect(page.getByText("อัปโหลดภาพ QR ทางการใน Media Studio และรอการอนุมัติก่อนกลับมาเลือกที่นี่ได้ เว้นว่างไว้หากยังไม่มีภาพที่ยืนยันแล้ว")).toBeVisible();
  const mediaAssets = await page.evaluate(async () => await (await fetch("/api/v1/admin/media")).json() as {
    assets: { id: string; archived: boolean; rightsState: string; localDevelopmentApproved: boolean; publicationStatus: string; derivativeCount: number }[];
  });
  const expectedPaymentQrOptions = mediaAssets.assets.filter((asset) => !asset.archived && asset.rightsState === "approved"
    && (asset.localDevelopmentApproved || asset.publicationStatus === "approved") && asset.derivativeCount > 0).map((asset) => asset.id);
  const paymentQrOptions = await paymentQrSelector.locator("option").evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  expect(paymentQrOptions).toEqual(["", ...expectedPaymentQrOptions]);
  await page.getByLabel("เงินสด").setChecked(true);
  await page.getByRole("checkbox", { name: "โอนธนาคาร" }).setChecked(true);
  await page.getByRole("checkbox", { name: "พร้อมเพย์" }).setChecked(true);
  await page.getByLabel("ธนาคาร · เว้นว่างหากยังไม่เลือกโอนธนาคาร").fill("Synthetic Bank");
  await page.getByLabel("ชื่อบัญชีรับโอน").fill("Synthetic account holder");
  await page.getByLabel("เลขบัญชี · ซ่อนค่าเมื่อแสดงบนหน้าจอ").fill("1234567890");
  await page.getByLabel("หมายเลขพร้อมเพย์ · ซ่อนค่าเมื่อแสดงบนหน้าจอ").fill("0812345678");
  await page.getByLabel("ชื่อที่แสดงบนใบเสร็จ ภาษาไทย").fill("Synthetic receipt");
  await page.getByLabel("ความกว้างกระดาษ").selectOption("58");
  await page.getByLabel("มีขั้นตอนสำรองด้วยกระดาษ").selectOption("false");
  await page.getByRole("button", { name: "บันทึกร่าง revision ใหม่" }).click();
  await expect(page.locator(".admin-success")).toContainText("บันทึก revision");
  await page.getByRole("button", { name: "อัปเดตความคืบหน้าจากข้อมูลที่บันทึก" }).click();
  const savedReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string }> };
  });
  const setupCategories = await page.locator(".admin-owner-setup__steps [data-category]").evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("data-category") ?? "").filter((category) => category.length > 0));
  const readyCategoryCount = setupCategories.filter((category) =>
    ["configured", "verified", "approved"].includes(savedReadiness.configuration.categories[category]?.status ?? "")).length;
  await expect(page.locator(".admin-owner-setup progress")).toHaveAttribute("value", String(readyCategoryCount));
  await expect(page.getByText("สถานะวิธีชำระจาก revision")).toContainText("รอการยืนยันปลายทางหรือการตั้งค่าภาษีที่ยังไม่ทราบ");

  const persisted = await page.evaluate(async () => {
    const admin = await fetch("/api/v1/admin/restaurant-settings").then((response) => response.json()) as {
      latestRevision: number; latest: { state: string; settings: { paymentPolicy: { acceptedMethods: string[]; officialQrMediaAssetId: string | null; vatRatePercent: number | null; destination: { accountNumber: string | null; promptPayIdentifier: string | null }; tax: { registrationStatus: string; taxInvoiceIssuance: boolean } } } };
    };
    const publicSettings = await fetch("/api/v1/public/restaurant-settings?locale=th").then((response) => response.json()) as Record<string, unknown>;
    return { admin, publicSettings };
  });
  expect(persisted.admin.latest.settings.paymentPolicy).toMatchObject({
    acceptedMethods: ["cash", "bank_transfer", "promptpay"], officialQrMediaAssetId: null, vatRatePercent: null,
    destination: { accountNumber: "1234567890", promptPayIdentifier: "0812345678" },
    tax: { registrationStatus: "unconfigured", taxInvoiceIssuance: false },
  });
  await expect(page.getByLabel("เลขบัญชี · ซ่อนค่าเมื่อแสดงบนหน้าจอ")).toHaveAttribute("type", "password");
  await expect(page.getByLabel("หมายเลขพร้อมเพย์ · ซ่อนค่าเมื่อแสดงบนหน้าจอ")).toHaveAttribute("type", "password");
  expect(persisted.admin.latest.state).toBe("draft");
  expect(persisted.publicSettings).not.toHaveProperty("paymentPolicy");
  expect(JSON.stringify(persisted.publicSettings)).not.toContain("1234567890");
  expect(JSON.stringify(persisted.publicSettings)).not.toContain("0812345678");

  await page.locator(".admin-business-settings").getByRole("button", { name: "ยืนยันข้อมูลร้านและเวลาเปิดบริการ" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("ตรวจทานข้อมูลร้านและเวลาเปิดบริการแล้ว");
  await page.locator(".admin-business-settings").getByRole("button", { name: "ตรวจทาน revision" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("ตรวจทาน revision แล้ว");
  await page.locator(".admin-business-settings").getByRole("button", { name: "เผยแพร่ในเครื่อง" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("เผยแพร่ projection สังเคราะห์ในเครื่องแล้ว");
  let publishedSettings = await page.evaluate(async () => await (await fetch("/api/v1/public/restaurant-settings?locale=th")).json() as {
    dateOverrides?: Array<{ date: string; status: string; opensAt: string | null; closesAt: string | null }>;
    parkingInstructions?: string;
    payment?: { acceptedMethods: string[]; bankName: string | null; bankAccountNumber: string | null; promptPayIdentifier: string | null; promptPayLedgerMethod: string | null };
  });
  expect(publishedSettings.dateOverrides).toEqual([{ date: "2027-12-25", status: "open", opensAt: "10:00", closesAt: "16:00" }]);
  expect(publishedSettings.parkingInstructions).toBe("Synthetic parking instructions");
  expect(publishedSettings.payment?.acceptedMethods).toEqual(["cash"]);
  expect(publishedSettings.payment).toMatchObject({ bankAccountNumber: null, promptPayIdentifier: null });

  await page.locator(".admin-business-settings").getByRole("button", { name: "บันทึกร่าง revision ใหม่" }).click();
  await expect(page.locator(".admin-success")).toContainText("บันทึก revision");
  await page.getByRole("checkbox", { name: /ฉันตรวจสอบปลายทางที่เลือกทั้งหมด/ }).check();
  await page.getByRole("button", { name: "บันทึกผลตรวจปลายทางแยกจากข้อมูลร้าน" }).click();
  await expect(page.locator(".admin-success")).toContainText("บันทึกผลตรวจปลายทาง");
  await page.locator(".admin-business-settings").getByRole("button", { name: "ยืนยันข้อมูลร้านและเวลาเปิดบริการ" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("ตรวจทานข้อมูลร้านและเวลาเปิดบริการแล้ว");
  await page.locator(".admin-business-settings").getByRole("button", { name: "ตรวจทาน revision" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("ตรวจทาน revision แล้ว");
  await page.locator(".admin-business-settings").getByRole("button", { name: "เผยแพร่ในเครื่อง" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("เผยแพร่ projection สังเคราะห์ในเครื่องแล้ว");
  publishedSettings = await page.evaluate(async () => await (await fetch("/api/v1/public/restaurant-settings?locale=th")).json() as {
    dateOverrides?: Array<{ date: string; status: string; opensAt: string | null; closesAt: string | null }>;
    parkingInstructions?: string;
    payment?: { acceptedMethods: string[]; bankName: string | null; bankAccountNumber: string | null; promptPayIdentifier: string | null; promptPayLedgerMethod: string | null };
  });
  expect(publishedSettings.dateOverrides).toEqual([{ date: "2027-12-25", status: "open", opensAt: "10:00", closesAt: "16:00" }]);
  expect(publishedSettings.parkingInstructions).toBe("Synthetic parking instructions");
  expect(publishedSettings.payment).toMatchObject({
    acceptedMethods: ["cash", "bank_transfer", "promptpay"], bankName: "Synthetic Bank",
    bankAccountNumber: "1234567890", promptPayIdentifier: "0812345678", promptPayLedgerMethod: "bank_transfer",
  });
  const publishedReadiness = await page.evaluate(async () => await (await fetch("/api/v1/admin/configuration/readiness")).json() as {
    configuration: { categories: Record<string, { status: string }> };
  });
  expect(publishedReadiness.configuration.categories["billing-settlement-evidence"].status).toBe("pending_verification");

  const manager = await login(page, "dev-manager");
  const managerView = await page.evaluate(async () => await (await fetch("/api/v1/admin/settings")).json() as {
    redacted: boolean; latest: { settings: { paymentPolicy: { acceptedMethods: string[]; officialQrMediaAssetId: string | null; vatRatePercent: number | null; destination: { accountNumber: string | null; promptPayIdentifier: string | null }; tax: { taxInvoiceIssuance: boolean } } } };
  });
  expect(managerView.redacted).toBe(true);
  expect(managerView.latest.settings.paymentPolicy).toMatchObject({
    acceptedMethods: [], officialQrMediaAssetId: null, vatRatePercent: null,
    destination: { accountNumber: null, promptPayIdentifier: null }, tax: { taxInvoiceIssuance: false },
  });
  expect(JSON.stringify(managerView)).not.toContain("1234567890");
  expect(JSON.stringify(managerView)).not.toContain("0812345678");
  const managerMutation = await page.evaluate(async ({ csrf, expectedRevision }) => (await fetch("/api/v1/admin/settings", {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ expectedRevision, paymentPolicy: { acceptedMethods: ["cash"], officialQrMediaAssetId: null, vatRatePercent: null } }),
  })).status, { csrf: manager.body.csrfToken!, expectedRevision: persisted.admin.latestRevision });
  expect(managerMutation).toBe(403);

  const owner = await login(page, "dev-owner");
  const current = await page.evaluate(async () => await (await fetch("/api/v1/admin/restaurant-settings")).json() as {
    latestRevision: number; latest: { settings: ReturnType<typeof emptySettings> };
  });
  const invalidQr = await mutate(page, "/api/v1/admin/restaurant-settings/drafts", {
    expectedRevision: current.latestRevision,
    settings: { ...current.latest.settings, paymentPolicy: { ...current.latest.settings.paymentPolicy, officialQrMediaAssetId: "unapproved-media-id" } },
  }, owner.body.csrfToken!);
  expect(invalidQr.status).toBe(422);
});

test("authorized emergency QR suspension blocks guest actions without changing sessions, occupancy, or staff operations", async ({ page }) => {
  await page.goto("/");
  const initialManager = await login(page, "dev-manager");
  expect(initialManager.status).toBe(201);
  const original = await qrSuspension(page);
  expect(original.status).toBe(200);
  let current = original.body;

  try {
    if (current.suspended) {
      const resumed = await setQrSuspension(page, false, current.revision, initialManager.body.csrfToken!);
      expect(resumed.status).toBe(200);
      current = { suspended: false, revision: resumed.body.revision! };
    }

    const staff = await login(page, "dev-staff");
    expect(staff.status).toBe(201);
    expect((await qrSuspension(page)).status).toBe(403);
    expect((await setQrSuspension(page, true, current.revision, staff.body.csrfToken!)).status).toBe(403);
    const manager = await login(page, "dev-manager");
    expect(manager.status).toBe(201);
    expect((await setQrSuspension(page, true, current.revision, "invalid-csrf-token")).status).toBe(403);

    const prefix = `E${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const setup = await page.evaluate(async ({ csrf, prefix }) => {
      const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
      const zoneResponse = await fetch("/api/v1/admin/zones", { method: "POST", headers, body: JSON.stringify({ prefix, nameTh: "โซน QR ฉุกเฉิน", nameEn: "Emergency QR zone", capacity: 8 }) });
      const zone = await zoneResponse.json() as { id?: string };
      if (!zone.id || !zoneResponse.ok) return { status: zoneResponse.status, zoneId: "", tableId: "", secondTableId: "", locator: "", sessionId: "" };
      const createTable = async (tableNumber: number) => {
        const response = await fetch(`/api/v1/admin/zones/${zone.id}/tables`, { method: "POST", headers,
          body: JSON.stringify({ tableNumber, capacity: 4, layoutX: 20 + tableNumber * 10, layoutY: 50 }) });
        return await response.json() as { id?: string; qrLocator?: string };
      };
      const first = await createTable(1);
      const second = await createTable(2);
      if (!first.id || !first.qrLocator || !second.id) return { status: 500, zoneId: zone.id, tableId: "", secondTableId: "", locator: "", sessionId: "" };
      const opened = await fetch("/api/v1/staff/dining-sessions", { method: "POST", headers,
        body: JSON.stringify({ partySize: 2, tableIds: [first.id] }) });
      const session = await opened.json() as { id?: string };
      return { status: opened.status, zoneId: zone.id, tableId: first.id, secondTableId: second.id, locator: first.qrLocator, sessionId: session.id ?? "" };
    }, { csrf: manager.body.csrfToken!, prefix });
    expect(setup.status).toBe(201);
    const resolved = await page.evaluate(async (locator) => {
      const response = await fetch(`/api/v1/public/tables/${locator}/resolve`, { method: "POST" });
      return response.status;
    }, setup.locator);
    expect(resolved).toBe(200);
    expect((await page.evaluate(async () => (await fetch("/api/v1/public/dining/current")).status))).toBe(200);

    const suspended = await setQrSuspension(page, true, current.revision, manager.body.csrfToken!);
    expect(suspended).toMatchObject({ status: 200, body: { suspended: true, revision: current.revision + 1 } });
    current = { suspended: true, revision: suspended.body.revision! };
    expect((await setQrSuspension(page, true, current.revision - 1, manager.body.csrfToken!)).status).toBe(409);

    const guestActions = await page.evaluate(async (locator) => Promise.all([
      fetch(`/api/v1/public/tables/${locator}/resolve`, { method: "POST" }).then((response) => response.status),
      fetch("/api/v1/public/dining/current").then((response) => response.status),
      fetch("/api/v1/public/orders", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ locale: "th-TH", items: [{ itemId: "item-sample-thai-dish", quantity: 1 }] }) }).then((response) => response.status),
      fetch("/api/v1/public/service-requests").then((response) => response.status),
      fetch("/api/v1/public/service-requests", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ type: "assistance" }) }).then((response) => response.status),
    ]), setup.locator);
    expect(guestActions).toEqual([404, 200, 503, 200, 503]);

    const staffWork = await page.evaluate(async ({ csrf, zoneId, secondTableId, sessionId }) => {
      const headers = { "Content-Type": "application/json", "X-CSRF-Token": csrf };
      const sessions = await fetch("/api/v1/staff/dining-sessions");
      const sessionsBody = await sessions.json() as { sessions: Array<{ id: string }> };
      const floor = await fetch("/api/v1/admin/zones");
      const floorBody = await floor.json() as { zones: Array<{ id: string; tables: Array<{ id: string; status: string }> }> };
      const secondSession = await fetch("/api/v1/staff/dining-sessions", { method: "POST", headers,
        body: JSON.stringify({ partySize: 1, tableIds: [secondTableId] }) });
      return {
        listStatus: sessions.status,
        originalSessionStillActive: sessionsBody.sessions.some((item) => item.id === sessionId),
        originalTableStatus: floorBody.zones.find((zone) => zone.id === zoneId)?.tables.find((table) => table.id !== secondTableId)?.status,
        secondSessionStatus: secondSession.status,
      };
    }, { csrf: manager.body.csrfToken!, zoneId: setup.zoneId, secondTableId: setup.secondTableId!, sessionId: setup.sessionId });
    expect(staffWork).toEqual({ listStatus: 200, originalSessionStillActive: true, originalTableStatus: "occupied", secondSessionStatus: 201 });

    const resumed = await setQrSuspension(page, false, current.revision, manager.body.csrfToken!);
    expect(resumed).toMatchObject({ status: 200, body: { suspended: false, revision: current.revision + 1 } });
    current = { suspended: false, revision: resumed.body.revision! };
    expect(await page.evaluate(async () => (await fetch("/api/v1/public/dining/current")).status)).toBe(200);

    await page.setViewportSize({ width: 1180, height: 820 });
    await page.goto("/admin/");
    await page.getByRole("button", { name: "System Health" }).click();
    await expect(page.getByRole("heading", { name: "หยุดรับงานใหม่อย่างปลอดภัย" })).toBeVisible();
    await expect(page.getByLabel("เริ่มเซสชัน QR / รับออร์เดอร์ใหม่จากแขก")).toBeVisible();
    await expect(page.locator(".admin-operational-emergency")).toContainText("งานเดิมยังอ่าน");
  } finally {
    const manager = await login(page, "dev-manager").catch(() => null);
    if (manager?.body.csrfToken) {
      const latest = await qrSuspension(page).catch(() => null);
      if (latest?.status === 200 && latest.body.suspended !== original.body.suspended) {
        await setQrSuspension(page, original.body.suspended, latest.body.revision, manager.body.csrfToken).catch(() => null);
      }
    }
  }
});
