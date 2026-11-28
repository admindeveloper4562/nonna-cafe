import { expect, test, type Page } from "@playwright/test";

test("calendar drafts use Bangkok time, stay role-checked and retain revision history", async ({ page }) => {
  test.setTimeout(60_000);
  expect((await page.request.get("/api/v1/admin/calendar?from=2026-11-01T00%3A00%3A00%2B07%3A00&to=2026-12-01T00%3A00%3A00%2B07%3A00")).status()).toBe(401);
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: /Synthetic Marketing/ }).click();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Content Studio" }).click();
  await expect(page.getByRole("heading", { name: "สตูดิโอผลิตเนื้อหา" })).toBeVisible();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Content Calendar" }).click();
  await expect(page.getByRole("heading", { name: "ปฏิทินเนื้อหา" })).toBeVisible();
  await expect(page.getByRole("button", { name: "เปิดเมนูจัดการ" })).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.getByRole("button", { name: "สัปดาห์" }).click();
  await expect(page.getByRole("button", { name: "สัปดาห์" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "รายการ" }).click();
  await page.getByRole("button", { name: "เดือน" }).click();
  await page.getByRole("button", { name: "＋ สร้างเนื้อหา" }).click();
  const title = `ปฏิทินทดสอบ ${Date.now().toString(36)}`;
  await page.getByLabel("หัวข้อภาษาไทย").fill(title);
  const scheduled = `${new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10)}T14:30`;
  await page.getByLabel("เวลาที่วางแผน · กรุงเทพฯ").fill(scheduled);
  await page.getByLabel("ภาพที่อนุมัติสำหรับสภาพแวดล้อมนี้").selectOption({ index: 1 });
  await page.getByRole("button", { name: "บันทึกฉบับร่าง" }).click();
  await expect(page.getByRole("status")).toContainText("บันทึกฉบับร่างในปฏิทินแล้ว");
  const event = page.getByRole("button", { name: new RegExp(title) });
  await expect(event).toBeVisible();
  await page.locator(".calendar-filters select").nth(0).selectOption("instagram");
  await expect(event).toHaveCount(0);
  await page.locator(".calendar-filters select").nth(0).selectOption("facebook");
  await expect(event).toBeVisible();
  await event.click();
  await expect(page.locator("#calendar-detail-title")).toHaveText(title);
  await page.screenshot({ path: ".local/evidence/phase5/content-calendar-ipad-landscape.png" });
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(250);
  await expect(page.getByRole("button", { name: "เปิดเมนูจัดการ" })).toHaveAttribute("aria-expanded", "false");
  await page.screenshot({ path: ".local/evidence/phase5/content-calendar-ipad-portrait.png" });
  await page.setViewportSize({ width: 1366, height: 1024 });
  const rescheduled = `${scheduled.slice(0, 10)}T16:15`;
  await page.getByLabel("เวลาใหม่ · กรุงเทพฯ").fill(rescheduled);
  await page.getByRole("button", { name: "บันทึกเวลาใหม่" }).click();
  await expect(page.getByRole("status")).toContainText("ปรับเวลาในฉบับร่างแล้ว");
  const stored = await page.evaluate(async ({ month, title: itemTitle }) => {
    const from = new Date(`${month}-01T00:00:00+07:00`).toISOString();
    const to = new Date(`${month}-01T00:00:00+07:00`); to.setUTCMonth(to.getUTCMonth() + 1);
    const result = await (await fetch(`/api/v1/admin/calendar?${new URLSearchParams({ from, to: to.toISOString() })}`)).json() as { items: Array<{ id: string; titleTh: string; scheduledAt: string; revision: number }> };
    return result.items.find((item) => item.titleTh === itemTitle)!;
  }, { month: scheduled.slice(0, 7), title });
  expect(stored.scheduledAt).toBe(new Date(`${rescheduled}:00+07:00`).toISOString());
  const csrf = await page.evaluate(async () => (await (await fetch("/api/v1/auth/session")).json() as { csrfToken: string }).csrfToken);
  const staleScheduleStatus = await page.evaluate(async ({ id, csrfToken, scheduledAt }) => (await fetch(`/api/v1/admin/calendar/${id}/schedule`, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify({ expectedRevision: 1, scheduledAt }),
  })).status, { id: stored.id, csrfToken: csrf, scheduledAt: new Date(`${scheduled}:00+07:00`).toISOString() });
  expect(staleScheduleStatus).toBe(409);
  await page.getByRole("button", { name: "แก้ไขเนื้อหา" }).click();
  await page.getByLabel("หัวเปิดเรื่องภาษาไทย").fill("เรื่องราวจากฉบับทดสอบ");
  await page.getByLabel("คำบรรยายภาษาไทย").fill("ข้อความประกอบภาพสังเคราะห์");
  await page.getByLabel("คำเชิญให้ดำเนินการภาษาไทย").fill("เปิดดูรายละเอียด");
  await page.getByLabel("แฮชแท็ก · คั่นด้วยเว้นวรรคหรือบรรทัดใหม่").fill("#NONNA #MomentsAtNONNA");
  await page.getByLabel("ชุดเนื้อหา · ข้อเสนอ").fill("Moments at NONNA");
  await page.getByRole("button", { name: "บันทึกการแก้ไข" }).click();
  await expect(page.getByRole("article", { name: /ตัวอย่าง facebook/ }).getByText("เรื่องราวจากฉบับทดสอบ")).toBeVisible();
  await page.getByRole("button", { name: "Content Studio" }).click();
  await expect(page.getByRole("heading", { name: "สตูดิโอผลิตเนื้อหา" })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await expect(page.locator(".studio-media-fallback")).toBeVisible();
  await expect(page.locator(".studio-preview-card img")).toHaveCount(0);
  await page.screenshot({ path: ".local/evidence/phase5/content-studio-ipad-landscape.png" });
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: ".local/evidence/phase5/content-studio-ipad-portrait.png" });
  await page.setViewportSize({ width: 1366, height: 1024 });
  await page.getByRole("button", { name: "Reels / Story" }).click();
  await expect(page.getByRole("button", { name: "Reels / Story" })).toHaveAttribute("aria-pressed", "true");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "คัดลอกข้อความภาษาไทย" }).click();
  await expect(page.getByRole("status")).toContainText("คัดลอกข้อความภาษาไทยแล้ว");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("#NONNA #MomentsAtNONNA");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "ส่งออกชุดเนื้อหา JSON" }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/^nonna-content-.*\.json$/);
  await page.getByRole("button", { name: "Content Calendar" }).click();
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await page.getByRole("button", { name: "ส่งตรวจ" }).click();
  await expect(page.getByText("ส่งฉบับร่างเข้าตรวจแล้ว")).toBeVisible();
  await expect(page.getByRole("button", { name: /อนุมัติ/ })).toHaveCount(0);

  expect(await createSession(page, "dev-manager")).toBe(201);
  await page.reload();
  await page.getByRole("button", { name: "Content Calendar" }).click();
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await page.getByRole("button", { name: "อนุมัติฉบับ" }).click();
  await expect(page.getByText("อนุมัติเนื้อหาในเครื่องแล้ว")).toBeVisible();
  await expect(page.getByRole("link", { name: "ดาวน์โหลดภาพที่อนุมัติสำหรับสภาพแวดล้อมนี้" })).toHaveCount(0);
  await page.getByRole("button", { name: "ประวัติฉบับแก้ไข" }).click();
  await expect(page.getByText(/Revision 5 · อนุมัติแล้ว/)).toBeVisible();
  expect(scheduled).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
});

async function createSession(page: Page, userId: string) {
  return page.evaluate(async (id) => (await fetch("/api/v1/auth/dev/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
  })).status, userId);
}
