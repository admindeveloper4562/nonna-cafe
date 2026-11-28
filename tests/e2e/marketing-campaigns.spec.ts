import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("campaigns persist drafts, enforce approval roles and reject concurrent stale edits", async ({ page }) => {
  test.setTimeout(60_000);
  expect((await page.request.get("/api/v1/admin/campaigns")).status()).toBe(401);
  expect((await page.request.get("/api/v1/admin/marketing/overview")).status()).toBe(401);
  await page.goto("/admin/");
  await page.getByRole("button", { name: /Synthetic Marketing/ }).click();
  await page.getByRole("button", { name: "Marketing" }).click();
  await expect(page.getByRole("heading", { name: "พื้นที่วางแผนการตลาด" })).toBeVisible();
  await expect(page.getByText("รายได้ที่ระบุแคมเปญ")).toBeVisible();
  await page.getByRole("button", { name: "แคมเปญ", exact: true }).click();

  const startLocal = await page.getByLabel("เริ่ม · เวลาเอเชีย/กรุงเทพฯ").inputValue();
  const endLocal = await page.getByLabel("สิ้นสุด · เวลาเอเชีย/กรุงเทพฯ").inputValue();
  const from = startLocal.slice(0, 10);
  const to = endLocal.slice(0, 10);
  const initialOverview = await api(page, `/api/v1/admin/marketing/overview?from=${from}&to=${to}`);
  expect(initialOverview.status).toBe(200);
  const baseline = initialOverview.body as {
    campaigns: { total: number; active: number; synthetic: number; nonSynthetic: number };
    content: { total: number; draft: number; synthetic: number; nonSynthetic: number };
  };

  const slug = `local-campaign-${Date.now().toString(36)}`;
  await page.getByLabel("Slug ภาษาอังกฤษ").fill(slug);
  await page.getByLabel("เป้าหมาย", { exact: true }).fill("Test approval and revision guard");
  await page.getByLabel("ชื่อแคมเปญภาษาไทย").fill("แคมเปญทดสอบในเครื่อง");
  await page.getByLabel("ชื่อแคมเปญภาษาอังกฤษ").fill("Local synthetic campaign");
  await page.getByRole("button", { name: "บันทึกฉบับร่าง" }).click();
  await expect(page.getByRole("status")).toContainText(slug);

  const csrf = await csrfToken(page);
  const listed = await api(page, "/api/v1/admin/campaigns");
  expect(listed.status).toBe(200);
  const campaign = (listed.body as { campaigns: Array<{ id: string; slug: string; revision: number; status: string; objective: string; targetAudience: string; startAt: string; endAt: string; budgetSatang: number | null; responsibleUserId: string | null; channels: string[]; translations: unknown[] }> }).campaigns.find((item) => item.slug === slug)!;
  expect(campaign).toMatchObject({ status: "draft", revision: 1, budgetSatang: null });

  const calendar = await api(page, "/api/v1/admin/calendar", { method: "POST", csrf, body: {
    campaignId: campaign.id, channel: "facebook", contentType: "facebook-post",
    scheduledAt: new Date(`${from}T12:00:00+07:00`).toISOString(), assignedUserId: null, mediaAssetId: null,
    titleTh: `synthetic ${slug}`, titleEn: null, captionTh: "", captionEn: "", hookTh: "", hookEn: "",
    ctaTh: "", ctaEn: "", hashtags: [], series: null, reviewNotes: "",
  } });
  expect(calendar.status).toBe(201);

  const edit = {
    slug, objective: campaign.objective, targetAudience: campaign.targetAudience,
    startAt: campaign.startAt, endAt: campaign.endAt, budgetSatang: campaign.budgetSatang,
    responsibleUserId: campaign.responsibleUserId, channels: campaign.channels,
    translations: campaign.translations, expectedRevision: 1,
  };
  const race = await Promise.all([
    api(page, `/api/v1/admin/campaigns/${campaign.id}`, { method: "PUT", body: { ...edit, objective: "Concurrent edit one" }, csrf }),
    api(page, `/api/v1/admin/campaigns/${campaign.id}`, { method: "PUT", body: { ...edit, objective: "Concurrent edit two" }, csrf }),
  ]);
  expect(race.map((response) => response.status).sort()).toEqual([200, 409]);
  expect((await api(page, `/api/v1/admin/campaigns/${campaign.id}/approve`, { method: "POST", body: { expectedRevision: 2 }, csrf })).status).toBe(403);

  expect(await createSession(page, "dev-manager")).toBe(201);
  await page.reload();
  const managerCsrf = await csrfToken(page);
  expect((await api(page, `/api/v1/admin/campaigns/${campaign.id}/approve`, { method: "POST", body: { expectedRevision: 2 }, csrf: managerCsrf })).status).toBe(200);
  expect((await api(page, `/api/v1/admin/campaigns/${campaign.id}/activate`, { method: "POST", body: { expectedRevision: 2 }, csrf: managerCsrf })).status).toBe(409);
  expect((await api(page, `/api/v1/admin/campaigns/${campaign.id}/activate`, { method: "POST", body: { expectedRevision: 3 }, csrf: managerCsrf })).status).toBe(200);
  const history = await api(page, `/api/v1/admin/campaigns/${campaign.id}/revisions`);
  expect((history.body as { revisions: unknown[] }).revisions).toHaveLength(4);
  const overview = await api(page, `/api/v1/admin/marketing/overview?from=${from}&to=${to}`);
  expect(overview.status).toBe(200);
  const summary = overview.body as typeof baseline & { period: { from: string; to: string; timeZone: string }; campaignRevenue: { status: string; revenueSatang: number | null } };
  expect(summary.period).toEqual({ from, to, timeZone: "Asia/Bangkok" });
  expect(summary.campaigns).toMatchObject({ total: baseline.campaigns.total + 1, active: baseline.campaigns.active + 1, synthetic: baseline.campaigns.synthetic + 1, nonSynthetic: baseline.campaigns.nonSynthetic });
  expect(summary.content).toMatchObject({ total: baseline.content.total + 1, draft: baseline.content.draft + 1, synthetic: baseline.content.synthetic + 1, nonSynthetic: baseline.content.nonSynthetic });
  expect(summary.campaignRevenue).toEqual({ status: "unavailable", revenueSatang: null });
  expect((await api(page, "/api/v1/admin/marketing/overview?from=bad&to=2026-11-28")).status).toBe(400);
  expect((await api(page, "/api/v1/admin/marketing/overview?from=2026-01-01&to=2026-04-04")).status).toBe(400);
  await page.getByRole("button", { name: "Marketing" }).click();
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.getByRole("button", { name: "ภาพรวม", exact: true }).click();
  await expect(page.getByText("รายได้ที่ระบุแคมเปญ")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(820);
  await page.screenshot({ path: ".local/evidence/phase5/marketing-overview-ipad-portrait.png" });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await createSession(page, "dev-staff");
  expect((await api(page, "/api/v1/admin/marketing/overview")).status).toBe(403);
});

async function csrfToken(page: Page) {
  return page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken);
}

async function createSession(page: Page, userId: string) {
  return page.evaluate(async (id) => (await fetch("/api/v1/auth/dev/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
  })).status, userId);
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
