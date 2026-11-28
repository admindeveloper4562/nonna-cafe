import { expect, test, type Page } from "@playwright/test";

test("campaigns persist drafts, enforce approval roles and reject concurrent stale edits", async ({ page }) => {
  test.setTimeout(60_000);
  expect((await page.request.get("/api/v1/admin/campaigns")).status()).toBe(401);
  await page.goto("/admin/");
  await page.getByRole("button", { name: /Synthetic Marketing/ }).click();
  await page.getByRole("button", { name: "Marketing" }).click();
  await expect(page.getByRole("heading", { name: "พื้นที่วางแผนการตลาด" })).toBeVisible();
  await page.getByRole("button", { name: "แคมเปญ" }).click();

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
  const overview = await api(page, "/api/v1/admin/marketing/overview");
  expect(overview.status).toBe(200);
  expect((overview.body as { activeCount: number }).activeCount).toBe(1);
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
