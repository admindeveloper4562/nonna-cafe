import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("analytics keeps engagement, reservation cohort and redemptions separate on an iPad viewport", async ({ page, request }) => {
  expect((await request.get("/api/v1/admin/analytics/funnel?from=2026-11-26&to=2026-11-27")).status()).toBe(401);
  expect((await request.get("/api/v1/admin/analytics/attribution?from=2026-11-26&to=2026-11-27")).status()).toBe(401);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: /Synthetic Marketing/ }).click();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Analytics" }).click();
  await expect(page.getByRole("heading", { name: "เส้นทางจากเนื้อหาสู่การมาเยือน" })).toBeVisible();
  await page.getByLabel("ตั้งแต่วันที่").fill("2026-11-26");
  await page.getByLabel("ถึงวันที่").fill("2026-11-27");
  await page.getByRole("button", { name: "แสดงข้อมูล" }).click();

  const pageViews = page.locator(".analytics-metric").filter({ hasText: "Page views" });
  const menuViews = page.locator(".analytics-metric").filter({ hasText: "เปิดหน้าเมนู" });
  const requests = page.locator(".analytics-metric").filter({ hasText: "คำขอที่สร้าง" });
  const confirmed = page.locator(".analytics-metric").filter({ hasText: "คำขอที่เคยยืนยัน" });
  const arrivals = page.locator(".analytics-metric").filter({ hasText: "มาถึงแล้ว" });
  const redemptions = page.locator(".analytics-metric").filter({ hasText: "การแลกใช้คูปอง" });
  await expect(pageViews.locator("strong")).toHaveText("5");
  await expect(menuViews.locator("strong")).toHaveText("2");
  await expect(requests.locator("strong")).toHaveText("3");
  await expect(confirmed.locator("strong")).toHaveText("2");
  await expect(arrivals.locator("strong")).toHaveText("1");
  await expect(redemptions.locator("strong")).toHaveText("1");
  await expect(page.getByText(/ไม่มีสิทธิ์ดูข้อมูลการเงิน/)).toBeVisible();
  await expect(page.getByText(/ไม่ใช่จำนวนคนหรือ sessions/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "หลักฐานที่เชื่อมกับแคมเปญ" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "รายได้ที่ระบุได้" })).toBeVisible();
  await expect(page.getByText(/ไม่ใช่หลักฐานว่าคลิกหรือมาเยือน/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: ".local/evidence/phase5/analytics-funnel-ipad-portrait.png", fullPage: true });

  const response = await page.request.get("/api/v1/admin/analytics/funnel?from=2026-11-26&to=2026-11-27");
  const body = await response.json() as { synthetic: { reservationCohort: { confirmationRate: number; arrivalRate: number; arrivedPartySize: number }; engagement: { menuItemInteractions: number; reservationStarts: number } }; actual: { hasRecords: boolean } };
  expect(body.synthetic.reservationCohort).toMatchObject({ confirmationRate: 2 / 3, arrivalRate: 0.5, arrivedPartySize: 3 });
  expect(body.synthetic.engagement).toMatchObject({ menuItemInteractions: 4, reservationStarts: 3 });
  expect(body.actual.hasRecords).toBe(false);
  expect(await page.getByText(/Synthetic funnel guest/).count()).toBe(0);

  await page.evaluate(async () => fetch("/api/v1/auth/dev/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-staff" }),
  }));
  const staffStatus = await page.evaluate(async () => (await fetch("/api/v1/admin/analytics/funnel?from=2026-11-26&to=2026-11-27")).status);
  expect(staffStatus).toBe(403);
  const staffAttributionStatus = await page.evaluate(async () => (await fetch("/api/v1/admin/analytics/attribution?from=2026-11-26&to=2026-11-27")).status);
  expect(staffAttributionStatus).toBe(403);
});
