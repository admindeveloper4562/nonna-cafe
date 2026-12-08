import { expect, test, type Page } from "@playwright/test";
import jsQR from "jsqr";
import { PNG } from "pngjs";

test("campaign links reject unsafe input, generate a decodable QR and preserve attribution when paused", async ({ page }) => {
  test.setTimeout(60_000);
  expect((await page.request.get("/api/v1/admin/campaign-links")).status()).toBe(401);
  await page.goto("/admin/");
  await createSession(page, "dev-manager");
  const csrf = await csrfToken(page);
  const campaign = await createActiveCampaign(page, csrf);

  const unsafe = { campaignId: campaign.id, expectedCampaignRevision: campaign.revision, source: "facebook", medium: "organic-social", destinationPath: "https://evil.example" };
  expect((await api(page, "/api/v1/admin/campaign-links", { method: "POST", csrf, body: unsafe })).status).toBe(422);
  expect((await api(page, "/api/v1/admin/campaign-links", { method: "POST", csrf, body: { ...unsafe, contentId: "guest@example.com", destinationPath: "/promotions" } })).status).toBe(422);

  const created = await api(page, "/api/v1/admin/campaign-links", { method: "POST", csrf, body: { ...unsafe, destinationPath: "/promotions" } });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const value = created.body as { link: { code: string; contentId: string; id: string; revision: number; state: string }; path: string };
  expect(value.link.code).toMatch(/^[a-f0-9]{32}$/);
  expect(value.path).toBe(`/r/${value.link.code}`);

  await createSession(page, "dev-staff");
  expect((await api(page, "/api/v1/admin/campaign-links", { method: "GET" })).status).toBe(403);
  await createSession(page, "dev-manager");
  const managerCsrf = await csrfToken(page);

  await page.goto("/admin/");
  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.getByRole("button", { name: "Marketing" }).click();
  await page.getByRole("button", { name: "ลิงก์ติดตามและ QR" }).click();
  const linkCard = page.locator(".campaign-links__item").filter({ hasText: campaign.slug });
  await expect(linkCard).toBeVisible();
  await linkCard.getByRole("button", { name: "แสดง QR" }).click();
  const dataUrl = await page.locator(".campaign-links__qr img").getAttribute("src");
  expect(dataUrl).toMatch(/^data:image\/png;base64,/);
  const png = PNG.sync.read(Buffer.from(dataUrl!.split(",")[1]!, "base64"));
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  expect(decoded?.data).toBe(new URL(value.path, "http://127.0.0.1:5174").href);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "ดาวน์โหลด PNG" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^nonna-campaign-[a-f0-9]{8}\.png$/);
  await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printRequested = "true"; }; });
  await page.getByRole("button", { name: "พิมพ์ QR" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-print-requested", "true");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".campaign-links__qr")).toBeVisible();
  await expect(page.locator(".campaign-links__qr-actions")).toBeHidden();
  await expect(page.locator(".campaign-links__list")).toBeHidden();
  await page.emulateMedia({ media: null });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".local/evidence/phase5/campaign-links-ipad-landscape.png" });
  await page.setViewportSize({ width: 820, height: 1180 });
  const mobileNav = page.locator(".admin-sidebar-toggle");
  if (await mobileNav.getAttribute("aria-expanded") === "true") await mobileNav.click();
  await expect(mobileNav).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => page.locator(".admin-sidebar").evaluate((element) => element.getBoundingClientRect().right)).toBeLessThanOrEqual(0);
  const drawer = await page.locator(".admin-sidebar").evaluate((element) => ({
    width: window.innerWidth, className: element.className, right: element.getBoundingClientRect().right,
    transform: getComputedStyle(element).transform,
  }));
  expect(drawer.width).toBe(820);
  expect(drawer.className).not.toContain("is-open");
  expect(drawer.right).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ".local/evidence/phase5/campaign-links-ipad-portrait.png" });

  const firstHop = await page.request.get(new URL(value.path, page.url()).href, { maxRedirects: 0 });
  expect(firstHop.status(), await firstHop.text()).toBe(302);
  await page.goto(value.path);
  const activeDestination = new URL(page.url());
  expect(activeDestination.pathname).toBe("/promotions");
  expect(activeDestination.searchParams.get("utm_campaign")).toBe(campaign.id);
  expect(activeDestination.searchParams.get("utm_source")).toBe("facebook");
  expect(activeDestination.searchParams.get("utm_content")).toBe(value.link.contentId);
  expect(activeDestination.searchParams.get("offer")).toBeNull();

  const qrCreated = await api(page, "/api/v1/admin/campaign-links", { method: "POST", csrf: managerCsrf, body: {
    campaignId: campaign.id, expectedCampaignRevision: campaign.revision, source: "print", medium: "qr-print", destinationPath: "/menu",
  } });
  expect(qrCreated.status).toBe(201);
  const qrLink = qrCreated.body as { path: string };
  expect((await page.request.get(new URL(qrLink.path, page.url()).href, { maxRedirects: 0 })).status()).toBe(302);

  const reservationLinkCreated = await api(page, "/api/v1/admin/campaign-links", { method: "POST", csrf: managerCsrf, body: {
    campaignId: campaign.id, expectedCampaignRevision: campaign.revision, source: "facebook", medium: "organic-social", destinationPath: "/en/reservations",
  } });
  expect(reservationLinkCreated.status).toBe(201);
  const reservationLink = reservationLinkCreated.body as { path: string; link: { id: string; contentId: string } };
  // Model an approved published revision without adding fictitious restaurant privacy copy.
  await page.route("**/api/v1/public/pages/privacy*", (route) => route.fulfill({ json: {
    slug: "privacy", locale: "en", revision: 1, title: "Test privacy notice", description: "Synthetic browser fixture",
    blocks: [{ type: "paragraph", text: "Test-only published notice." }], synthetic: false,
  } }));
  await page.goto(reservationLink.path);
  expect(new URL(page.url()).searchParams.get("utm_content")).toBe(reservationLink.link.contentId);
  await page.getByLabel("Preferred date").fill(futureBusinessDate());
  await expect(page.getByLabel("Preferred time").locator('option[value="11:00"]')).toHaveCount(1);
  await page.getByLabel("Preferred time").selectOption("11:00");
  await page.getByLabel("Contact name").fill("Synthetic campaign guest");
  await page.getByLabel("Phone number or email address").fill("+66812345678");
  await page.getByLabel("How did you hear about NONNA? (optional)").selectOption("instagram");
  await page.getByLabel("I have read the published privacy notice").check();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  expect((await api(page, `/api/v1/admin/campaign-links/${reservationLink.link.id}/pause`, { method: "POST", csrf: managerCsrf, body: { expectedRevision: 1 } })).status).toBe(200);

  const replayedPromoLink = await page.request.post("/api/v1/reservations", { headers: { "Idempotency-Key": crypto.randomUUID() }, data: {
    locale: "en", businessDate: futureBusinessDate(), requestedTimeLocal: "11:00", partySize: 2, seatingPreference: null,
    guestName: "Synthetic unlinked guest", contactType: "phone", contactValue: "+66812345678", specialRequest: null,
    campaignContentId: value.link.contentId, selfReportedSource: "facebook", consentNoticeVersion: "synthetic-development-v2", privacyNoticeAccepted: true,
  } });
  expect(replayedPromoLink.status(), await replayedPromoLink.text()).toBe(201);

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const attributionResult = await api(page, `/api/v1/admin/analytics/attribution?from=${today}&to=${today}`);
  expect(attributionResult.status).toBe(200);
  const attribution = attributionResult.body as { campaigns: Array<{ campaignId: string; actual: Record<string, number | null>; synthetic: Record<string, number | null>; attributedRevenueSatang: number | null }>; syntheticReservationSources: { trackedLinkRequests: number; selfReportedOnlyRequests: number; sourceConflicts: number } };
  const attributedCampaign = attribution.campaigns.find((item) => item.campaignId === campaign.id)!;
  expect(attributedCampaign.synthetic).toMatchObject({ reservationRequests: 1, confirmedReservations: 0, arrivedReservations: 0 });
  expect(attributedCampaign.attributedRevenueSatang).toBeNull();
  expect(attribution.syntheticReservationSources).toMatchObject({ trackedLinkRequests: 1, selfReportedOnlyRequests: 1, sourceConflicts: 1 });

  expect((await api(page, `/api/v1/admin/campaign-links/${value.link.id}/pause`, { method: "POST", csrf: managerCsrf, body: { expectedRevision: 1 } })).status).toBe(200);
  expect((await api(page, `/api/v1/admin/campaign-links/${value.link.id}/resume`, { method: "POST", csrf: managerCsrf, body: { expectedRevision: 1 } })).status).toBe(409);
  await page.goto(value.path);
  const expiredDestination = new URL(page.url());
  expect(expiredDestination.searchParams.get("utm_campaign")).toBe(campaign.id);
  expect(expiredDestination.searchParams.get("offer")).toBe("expired");
  await expect(page.locator(".promotions-expired")).toContainText("ข้อเสนอจากลิงก์นี้สิ้นสุด");
  expect((await api(page, `/api/v1/admin/campaign-links/${value.link.id}/resume`, { method: "POST", csrf: managerCsrf, body: { expectedRevision: 2 } })).status).toBe(200);
  expect((await api(page, `/api/v1/admin/campaign-links/${value.link.id}/archive`, { method: "POST", csrf: managerCsrf, body: { expectedRevision: 3 } })).status).toBe(200);
  expect((await page.request.get(value.path)).status()).toBe(404);
});

async function createActiveCampaign(page: Page, csrf: string) {
  const now = Date.now();
  const slug = `link-test-${now.toString(36)}`;
  const startAt = new Date(now - 60 * 60_000).toISOString();
  const endAt = new Date(now + 24 * 60 * 60_000).toISOString();
  const result = await api(page, "/api/v1/admin/campaigns", { method: "POST", csrf, body: {
    slug, objective: "Synthetic tracking validation", targetAudience: "Test only", startAt, endAt,
    budgetSatang: null, offerRedemptionLimit: null, promotionPublicDisplay: true, isSynthetic: true,
    responsibleUserId: null, channels: ["website"],
    translations: [
      { locale: "th-TH", title: "ข้อเสนอทดสอบลิงก์", description: "ข้อมูลสังเคราะห์", offerTerms: "ใช้ในเครื่องเท่านั้น" },
      { locale: "en", title: "Synthetic tracking offer", description: "Local synthetic data", offerTerms: "Local development only." },
    ],
  } });
  expect(result.status).toBe(201);
  const campaign = (result.body as { campaign: { id: string; revision: number; slug: string } }).campaign;
  expect((await api(page, `/api/v1/admin/campaigns/${campaign.id}/approve`, { method: "POST", csrf, body: { expectedRevision: 1 } })).status).toBe(200);
  expect((await api(page, `/api/v1/admin/campaigns/${campaign.id}/activate`, { method: "POST", csrf, body: { expectedRevision: 2 } })).status).toBe(200);
  return { ...campaign, revision: 3, startAt, endAt };
}

function futureBusinessDate(daysAhead = 2) {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

async function createSession(page: Page, userId: string) {
  const result = await page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
  expect(result.status).toBe(201);
  return result.body.csrfToken;
}

async function csrfToken(page: Page) {
  return page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken);
}

async function api(page: Page, path: string, options?: { method?: string; body?: unknown; csrf?: string }) {
  return page.evaluate(async ({ url, method, body, csrf }) => {
    const response = await fetch(url, {
      method, headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(csrf ? { "X-CSRF-Token": csrf } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() as unknown };
  }, { url: path, method: options?.method ?? "GET", body: options?.body, csrf: options?.csrf });
}
