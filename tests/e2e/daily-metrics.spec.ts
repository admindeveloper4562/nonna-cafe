import { expect, test, type Page } from "@playwright/test";

type ApiResult = { status: number; body: Record<string, unknown> };

async function signIn(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

async function mutate(page: Page, method: "PUT" | "POST", path: string, body: unknown, csrf: string): Promise<ApiResult> {
  return page.evaluate(async ({ method, path, body, csrf }) => {
    const response = await fetch(path, { method, headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  }, { method, path, body, csrf });
}

const values = {
  revenueSatang: 250000, guests: 4, transactions: 2, foodRevenueSatang: null,
  beverageRevenueSatang: null, adCostSatang: 0, operatingExpenseSatang: null,
  valueBasis: "synthetic", sourceType: "manual", sourceReference: "synthetic BI-003 test",
  verificationState: "unverified",
};

test("daily metrics preserve revisions, approval, role boundaries and atomic CSV imports", async ({ page, request }) => {
  await page.goto("/admin/");
  expect((await request.put("/api/v1/admin/metrics/daily/2099-01-01", { data: {} })).status()).toBe(401);

  const manager = await signIn(page, "dev-manager");
  expect(manager.status).toBe(201);
  const csrf = manager.body.csrfToken!;
  const base = "/api/v1/admin/metrics/daily/2099-01-01";
  const created = await mutate(page, "PUT", base, { ...values, expectedRevision: 0 }, csrf);
  expect(created).toMatchObject({ status: 200, body: { record: { currentRevision: 1, approvedRevision: null, approvalState: "pending", completeness: "complete" } } });
  expect((await mutate(page, "POST", `${base}/approve`, { expectedRevision: 1 }, csrf)).status).toBe(403);

  const stale = await mutate(page, "PUT", base, { ...values, revenueSatang: 1, expectedRevision: 0 }, csrf);
  expect(stale.status).toBe(409);
  const negative = await mutate(page, "PUT", "/api/v1/admin/metrics/daily/2099-01-03", { ...values, guests: -1, expectedRevision: 0 }, csrf);
  expect(negative.status).toBe(422);

  const marketing = await signIn(page, "dev-marketing");
  expect(marketing.status).toBe(201);
  expect(await page.evaluate(async () => (await fetch("/api/v1/admin/metrics/daily?from=2099-01-01&to=2099-01-03")).status)).toBe(403);
  expect(await page.evaluate(async () => (await fetch("/api/v1/admin/metrics/daily/2099-01-01/revisions")).status)).toBe(403);
  expect((await mutate(page, "PUT", "/api/v1/admin/metrics/daily/2099-01-02", { ...values, expectedRevision: 0 }, marketing.body.csrfToken!)).status).toBe(403);

  const owner = await signIn(page, "dev-owner");
  expect(owner.status).toBe(201);
  expect((await mutate(page, "POST", `${base}/approve`, { expectedRevision: 1 }, owner.body.csrfToken!)).status).toBe(200);
  const managerAgain = await signIn(page, "dev-manager");
  const correction = await mutate(page, "PUT", base, { ...values, revenueSatang: 275000, expectedRevision: 1 }, managerAgain.body.csrfToken!);
  expect(correction).toMatchObject({ status: 200, body: { record: { currentRevision: 2, approvedRevision: 1, approvalState: "pending", revenueSatang: 275000 } } });
  const ownerAgain = await signIn(page, "dev-owner");
  expect((await mutate(page, "POST", `${base}/approve`, { expectedRevision: 2 }, ownerAgain.body.csrfToken!)).status).toBe(200);
  const ownerFunnel = await page.evaluate(async () => await (await fetch("/api/v1/admin/analytics/funnel?from=2099-01-01&to=2099-01-01")).json() as { financials: { actual: { status: string }; synthetic: { status: string; revenueSatang: number | null; transactionCount: number | null; guestCount: number | null } } });
  expect(ownerFunnel.financials).toMatchObject({ actual: { status: "unavailable" }, synthetic: { status: "complete", revenueSatang: 275000, transactionCount: 2, guestCount: 4 } });
  await signIn(page, "dev-marketing");
  const marketingFunnel = await page.evaluate(async () => await (await fetch("/api/v1/admin/analytics/funnel?from=2099-01-01&to=2099-01-01")).json() as { financials: { actual: { status: string; revenueSatang: number | null }; synthetic: { status: string; revenueSatang: number | null } } });
  expect(marketingFunnel.financials).toMatchObject({ actual: { status: "restricted", revenueSatang: null }, synthetic: { status: "restricted", revenueSatang: null } });

  const csv = [
    "business_date,revenue_satang,guests,transactions,food_revenue_satang,beverage_revenue_satang,ad_cost_satang,operating_expense_satang,value_basis,source_type,source_reference,verification_state",
    '2099-01-02,12500,,,,,0,,synthetic,manual,"synthetic close, imported",unverified',
  ].join("\n");
  const importer = await signIn(page, "dev-manager");
  const preview = await page.evaluate(async ({ csv, csrf }) => {
    const response = await fetch("/api/v1/admin/metrics/import/preview", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ csv }) });
    return { status: response.status, body: await response.json() as { valid: boolean; sha256: string; rows: unknown[] } };
  }, { csv, csrf: importer.body.csrfToken! });
  expect(preview).toMatchObject({ status: 200, body: { valid: true, rows: [{ businessDate: "2099-01-02", revenueSatang: 12500, sourceReference: "synthetic close, imported" }] } });
  const commitStatuses = await page.evaluate(async ({ csv, sha256, csrf }) => Promise.all([0, 1].map(async () => {
    const response = await fetch("/api/v1/admin/metrics/import/commit", {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify({ csv, sha256 }),
    });
    return response.status;
  })), { csv, sha256: preview.body.sha256, csrf: importer.body.csrfToken! });
  expect(commitStatuses.sort()).toEqual([201, 409]);

  const list = await page.evaluate(async () => await (await fetch("/api/v1/admin/metrics/daily?from=2099-01-01&to=2099-01-02")).json() as { records: Array<{ businessDate: string; entryMethod: string; approvalState: string; guests: number | null }> });
  expect(list.records).toEqual(expect.arrayContaining([
    expect.objectContaining({ businessDate: "2099-01-01", currentRevision: 2, approvedRevision: 2, approvalState: "approved", guests: 4 }),
    expect.objectContaining({ businessDate: "2099-01-02", entryMethod: "csv_import", approvalState: "pending", guests: null }),
  ]));
  const history = await page.evaluate(async () => await (await fetch("/api/v1/admin/metrics/daily/2099-01-01/revisions")).json() as { revisions: Array<{ revision: number; revenueSatang: number }> });
  expect(history.revisions.map(({ revision, revenueSatang }) => [revision, revenueSatang])).toEqual([[2, 275000], [1, 250000]]);
});

test("daily metrics editor works at iPad portrait viewport", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  expect((await signIn(page, "dev-manager")).status).toBe(201);
  await page.reload();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Analytics" }).click();
  await expect(page.getByRole("heading", { name: "บันทึกข้อมูลธุรกิจรายวัน" })).toBeVisible();
  await page.getByLabel("วันที่ธุรกิจ (ไทย)").fill("2099-01-03");
  await page.getByLabel("รายได้รวม (บาท)").fill("25.00");
  await page.getByLabel("จำนวนลูกค้า").fill("2");
  await page.getByLabel("จำนวนธุรกรรม").fill("1");
  await page.getByLabel("ที่มา / เลขอ้างอิง").fill("synthetic tablet test");
  await page.getByRole("button", { name: "บันทึกเป็นร่าง" }).click();
  await expect(page.getByRole("status").filter({ hasText: "บันทึก revision 1" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: ".local/evidence/phase5/daily-metrics-ipad-portrait.png", fullPage: true });
});
