import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { expect, test, type Page } from "@playwright/test";

const require = createRequire(import.meta.url);
const wrangler = require.resolve("wrangler");

function localSql(sql: string) {
  const output = execFileSync(process.execPath, [wrangler, "d1", "execute", "nonna-local", "--local", "--persist-to", ".local/e2e-state", `--command=${sql}`, "--json"], {
    cwd: process.cwd(), encoding: "utf8", stdio: "pipe", timeout: 20_000,
  });
  return JSON.parse(output) as Array<{ results?: Array<Record<string, unknown>> }>;
}

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status };
  }, userId);
}

test("feedback stays private, supports aggregate-only marketing access and formula-safe export", async ({ page, request }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  localSql("DELETE FROM page_publications WHERE page_id = 'page_privacy' AND locale = 'en'");
  try {
    await page.goto("/en/feedback");
    await expect(page.getByRole("heading", { level: 1, name: "How was your experience?" })).toBeVisible();
    await expect(page.getByText(/stays private for the team to review and is not published publicly/)).toBeVisible();
    await expect(page.getByRole("status")).toContainText(/survey or required policy is not ready/);
    await expect(page.getByRole("button", { name: "Send feedback" })).toHaveCount(0);
    const availability = await request.get("/api/v1/feedback/availability?locale=en");
    expect(availability.status()).toBe(200);
    expect(await availability.json()).toEqual({ state: "unconfigured" });
    const unavailable = await request.post("/api/v1/feedback", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      data: { locale: "en", overallRating: 4, foodRating: null, serviceRating: null, atmosphereRating: null,
        comment: null, noticeVersion: "1", privacyNoticeAccepted: true },
    });
    expect(unavailable.status()).toBe(503);
  } finally {
    localSql(`INSERT OR REPLACE INTO page_publications (page_id,locale,revision_id,published_at)
      VALUES ('page_privacy','en','fixture-privacy-en-001','2026-12-03T00:00:00.000Z')`);
  }
  await page.reload();
  const privacyResponse = await request.get("/api/v1/public/pages/privacy?locale=en");
  expect(privacyResponse.status()).toBe(200);
  const privacyPage = await privacyResponse.json() as { revision: number };
  const noticeVersion = String(privacyPage.revision);
  const consent = page.getByLabel(new RegExp(`I acknowledge privacy notice revision ${noticeVersion}`));
  await expect(consent).toBeEnabled();
  await expect(page.getByRole("link", { name: "Read the privacy policy" })).toHaveAttribute("href", "/en/policies/privacy");
  await page.getByLabel("Overall experience · 1 to 5").selectOption("2");
  await page.getByLabel("Additional comments · optional").fill('=HYPERLINK("https://example.invalid")');
  await consent.check();
  await page.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.getByRole("heading", { name: "Feedback saved" })).toBeVisible();
  const reference = await page.locator(".feedback-receipt strong").textContent();
  expect(reference).toMatch(/^FB-[A-Z0-9]{8}$/);
  expect(await page.evaluate(async () => (await fetch("/api/v1/feedback")).status)).toBe(404);

  const duplicateKey = crypto.randomUUID();
  const duplicateBody = { locale: "en", overallRating: 4, foodRating: null, serviceRating: null, atmosphereRating: null, comment: null, noticeVersion, privacyNoticeAccepted: true };
  const first = await request.post("/api/v1/feedback", { headers: { "Idempotency-Key": duplicateKey }, data: duplicateBody });
  const replay = await request.post("/api/v1/feedback", { headers: { "Idempotency-Key": duplicateKey }, data: duplicateBody });
  expect(first.status()).toBe(201);
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(await first.json());

  const stale = await request.post("/api/v1/feedback", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: { ...duplicateBody, noticeVersion: String(privacyPage.revision - 1) },
  });
  expect(stale.status()).toBe(409);

  const marketing = await login(page, "dev-marketing");
  expect(marketing.status).toBe(201);
  const marketingAccess = await page.evaluate(async () => Promise.all([
    fetch("/api/v1/admin/feedback/summary").then((response) => response.status),
    fetch("/api/v1/admin/feedback?state=all").then((response) => response.status),
    fetch("/api/v1/admin/feedback/export").then((response) => response.status),
  ]));
  expect(marketingAccess).toEqual([200, 403, 403]);

  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await expect(page.getByRole("button", { name: "Customer Feedback" })).toBeVisible();
  await page.getByRole("button", { name: "Customer Feedback" }).click();
  const distribution = page.getByRole("img", { name: /การกระจายคะแนนโดยรวม/ });
  await expect(distribution.locator("svg")).toHaveCount(5);
  await expect(distribution.locator("svg[style]")).toHaveCount(0);
  const entry = page.locator(".admin-feedback-entry").filter({ hasText: reference ?? "" });
  await expect(entry).toContainText('=HYPERLINK("https://example.invalid")');
  await expect(entry.getByText("ข้อมูลสังเคราะห์")).toBeVisible();
  await entry.getByRole("button", { name: "ทำเครื่องหมายตรวจแล้ว" }).click();
  await expect(entry.getByText("ตรวจแล้ว")).toBeVisible();
  const csv = await page.evaluate(async () => {
    const response = await fetch("/api/v1/admin/feedback/export");
    return { status: response.status, body: await response.text() };
  });
  expect(csv.status).toBe(200);
  expect(csv.body).toContain('"\'=HYPERLINK(""https://example.invalid"")"');
  expect(csv.body).toContain('"synthetic"');
});
