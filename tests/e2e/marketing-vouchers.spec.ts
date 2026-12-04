import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

test("synthetic offers issue private codes and enforce staff redemption, replay, and campaign limits", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/admin/");
  expect((await api(page, "/api/v1/admin/promotions/00000000-0000-4000-8000-000000000000/vouchers")).status).toBe(401);

  await createSession(page, "dev-manager");
  const managerCsrf = await csrfToken(page);
  const primary = await createActiveCampaign(page, managerCsrf, "voucher-main", 3);
  const first = await issueVoucherInAdmin(page, primary);
  const second = await issueVoucher(page, managerCsrf, primary);
  const third = await issueVoucher(page, managerCsrf, primary);
  expect(first.code).toMatch(/^NONNA(?:-[0-9A-F]{4}){8}$/);

  const listed = await api(page, `/api/v1/admin/promotions/${primary.id}/vouchers`);
  expect(listed.status).toBe(200);
  expect(JSON.stringify(listed.body)).not.toContain(first.code);
  const offers = await api(page, "/api/v1/public/promotions?locale=th-TH");
  expect((offers.body as { items: Array<{ slug: string; synthetic: boolean }> }).items).toContainEqual(expect.objectContaining({ slug: primary.slug, synthetic: true }));
  await page.goto("/promotions");
  await expect(page.getByRole("heading", { name: "โปรโมชัน" })).toBeVisible();
  await expect(page.getByRole("heading", { name: primary.titleTh, exact: true })).toBeVisible();
  await page.goto("/en/promotions");
  await expect(page.getByRole("heading", { name: "Offers" })).toBeVisible();

  await createSession(page, "dev-marketing");
  const marketingCsrf = await csrfToken(page);
  expect((await api(page, `/api/v1/admin/promotions/${primary.id}/vouchers`)).status).toBe(403);
  expect((await api(page, `/api/v1/admin/promotions/${primary.id}/vouchers`, { method: "POST", csrf: marketingCsrf, body: { usageLimit: 1, validFrom: primary.startAt, validUntil: primary.endAt, expectedCampaignRevision: primary.revision } })).status).toBe(403);
  expect((await api(page, "/api/v1/staff/vouchers/verify", { method: "POST", csrf: marketingCsrf, body: { code: first.code } })).status).toBe(403);

  await createSession(page, "dev-staff");
  const staffCsrf = await csrfToken(page);
  expect((await api(page, "/api/v1/staff/vouchers/verify", { method: "POST", csrf: staffCsrf, body: { code: first.code } })).status).toBe(200);
  const key = crypto.randomUUID();
  const redeemed = await api(page, "/api/v1/staff/vouchers/redeem", { method: "POST", csrf: staffCsrf, body: { code: first.code, idempotencyKey: key } });
  const replay = await api(page, "/api/v1/staff/vouchers/redeem", { method: "POST", csrf: staffCsrf, body: { code: first.code, idempotencyKey: key } });
  expect(redeemed.status).toBe(201);
  expect(replay.status).toBe(200);
  expect(replay.body).toEqual(redeemed.body);
  expect((await api(page, "/api/v1/staff/vouchers/redeem", { method: "POST", csrf: staffCsrf, body: { code: first.code, idempotencyKey: crypto.randomUUID() } })).status).toBe(409);

  let releaseFirstSessionRead!: () => void;
  const firstSessionReadGate = new Promise<void>((resolve) => { releaseFirstSessionRead = resolve; });
  let finishFirstSessionRead!: () => void;
  const firstSessionReadFinished = new Promise<void>((resolve) => { finishFirstSessionRead = resolve; });
  let sessionReadCount = 0;
  await page.route("**/api/v1/auth/session", async (route) => {
    const readNumber = ++sessionReadCount;
    const response = await route.fetch();
    if (readNumber === 1) {
      await firstSessionReadGate;
      await route.fulfill({ response });
      finishFirstSessionRead();
      return;
    }
    await route.fulfill({ response });
  });
  await page.goto("/staff/");
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect.poll(() => sessionReadCount).toBeGreaterThanOrEqual(2);
  await page.getByRole("button", { name: "ตรวจสอบวอเชอร์" }).click();
  await expect(page.getByRole("heading", { name: "ตรวจสอบรหัสแลกใช้" })).toBeVisible();
  releaseFirstSessionRead();
  await firstSessionReadFinished;
  await expect(page.getByRole("heading", { name: "ตรวจสอบรหัสแลกใช้" })).toBeVisible();
  await page.getByLabel("รหัสจากลูกค้า").fill(second.code);
  const verifyButton = page.getByRole("button", { name: "ตรวจสอบสิทธิ์" });
  await expect(verifyButton).toBeEnabled();
  await verifyButton.click();
  await expect(page.getByRole("heading", { name: primary.titleTh, exact: true })).toBeVisible();
  mkdirSync(".local/evidence/phase5", { recursive: true });
  await page.screenshot({ path: ".local/evidence/phase5/voucher-staff-ipad-portrait.png", fullPage: true });
  await page.getByRole("button", { name: "ยืนยันการแลกใช้" }).click();
  await expect(page.getByRole("status")).toContainText(second.code.slice(-4));

  await createSession(page, "dev-manager");
  const stateCsrf = await csrfToken(page);
  const paused = await api(page, `/api/v1/admin/vouchers/${third.voucher.id}/pause`, { method: "POST", csrf: stateCsrf, body: { expectedRevision: 1 } });
  expect(paused).toMatchObject({ status: 200, body: { state: "paused", revision: 2 } });
  expect((await api(page, "/api/v1/staff/vouchers/verify", { method: "POST", csrf: stateCsrf, body: { code: third.code } })).status).toBe(404);
  expect(await api(page, `/api/v1/admin/vouchers/${third.voucher.id}/resume`, { method: "POST", csrf: stateCsrf, body: { expectedRevision: 2 } })).toMatchObject({ status: 200, body: { state: "active", revision: 3 } });
  expect(await api(page, `/api/v1/admin/vouchers/${third.voucher.id}/archive`, { method: "POST", csrf: stateCsrf, body: { expectedRevision: 3 } })).toMatchObject({ status: 200, body: { state: "archived", revision: 4 } });
  expect((await api(page, "/api/v1/staff/vouchers/verify", { method: "POST", csrf: stateCsrf, body: { code: third.code } })).status).toBe(404);

  await createSession(page, "dev-manager");
  const latestCsrf = await csrfToken(page);
  const capped = await createActiveCampaign(page, latestCsrf, "voucher-cap", 1);
  const codeA = await issueVoucher(page, latestCsrf, capped);
  const codeB = await issueVoucher(page, latestCsrf, capped);
  await createSession(page, "dev-staff");
  const finalStaffCsrf = await csrfToken(page);
  const attempts = await Promise.all([codeA, codeB].map(({ code }) => api(page, "/api/v1/staff/vouchers/redeem", {
    method: "POST", csrf: finalStaffCsrf, body: { code, idempotencyKey: crypto.randomUUID() },
  })));
  expect(attempts.map(({ status }) => status).sort()).toEqual([201, 409]);
});

type Campaign = { id: string; slug: string; revision: number; startAt: string; endAt: string; titleTh: string };
type Issued = { code: string; voucher: { id: string; revision: number } };

async function createActiveCampaign(page: Page, csrf: string, prefix: string, cap: number): Promise<Campaign> {
  const now = Date.now();
  const startAt = new Date(now - 60 * 60_000).toISOString();
  const endAt = new Date(now + 24 * 60 * 60_000).toISOString();
  const slug = `${prefix}-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const titleTh = `ข้อเสนอทดสอบ ${slug.slice(-6)}`;
  const titleEn = `Synthetic offer ${slug.slice(-6)}`;
  const created = await api(page, "/api/v1/admin/campaigns", { method: "POST", csrf, body: {
    slug, objective: "Synthetic voucher acceptance", targetAudience: "Test only", startAt, endAt,
    budgetSatang: null, offerRedemptionLimit: cap, promotionPublicDisplay: true, isSynthetic: true,
    responsibleUserId: null, channels: ["website"],
    translations: [
      { locale: "th-TH", title: titleTh, description: "ข้อมูลสังเคราะห์", offerTerms: "ใช้ทดสอบในเครื่องเท่านั้น" },
      { locale: "en", title: titleEn, description: "Synthetic development data", offerTerms: "For local testing only." },
    ],
  } });
  expect(created.status).toBe(201);
  const campaign = (created.body as { campaign: Campaign }).campaign;
  expect((await api(page, `/api/v1/admin/campaigns/${campaign.id}/approve`, { method: "POST", csrf, body: { expectedRevision: 1 } })).status).toBe(200);
  expect((await api(page, `/api/v1/admin/campaigns/${campaign.id}/activate`, { method: "POST", csrf, body: { expectedRevision: 2 } })).status).toBe(200);
  return { ...campaign, revision: 3, titleTh };
}

async function issueVoucher(page: Page, csrf: string, campaign: Campaign): Promise<Issued> {
  const result = await api(page, `/api/v1/admin/promotions/${campaign.id}/vouchers`, { method: "POST", csrf, body: {
    usageLimit: 1, validFrom: campaign.startAt, validUntil: campaign.endAt, expectedCampaignRevision: campaign.revision,
  } });
  expect(result.status, JSON.stringify(result.body)).toBe(201);
  return result.body as Issued;
}

async function issueVoucherInAdmin(page: Page, campaign: Campaign): Promise<Issued> {
  await page.goto("/admin/");
  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.getByRole("button", { name: "Marketing" }).click();
  await page.getByRole("button", { name: "แคมเปญ", exact: true }).click();
  const card = page.locator(".marketing-campaign-card").filter({ hasText: campaign.slug });
  await card.getByRole("button", { name: "สร้างรหัสสังเคราะห์" }).click();
  const code = card.locator(".voucher-once code");
  await expect(code).toBeVisible();
  mkdirSync(".local/evidence/phase5", { recursive: true });
  await page.screenshot({ path: ".local/evidence/phase5/voucher-admin-ipad-landscape.png", fullPage: true });
  const value = (await code.innerText()).trim();
  const listed = await api(page, `/api/v1/admin/promotions/${campaign.id}/vouchers`);
  const voucher = (listed.body as { vouchers: Array<{ id: string; codeHint: string; revision: number }> }).vouchers.find((item) => item.codeHint === value.slice(-4))!;
  return { code: value, voucher };
}

async function csrfToken(page: Page) {
  return page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken);
}

async function createSession(page: Page, userId: string) {
  const response = await page.evaluate(async (id) => (await fetch("/api/v1/auth/dev/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
  })).status, userId);
  expect(response).toBe(201);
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
