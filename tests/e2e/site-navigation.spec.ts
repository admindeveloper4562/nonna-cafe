import { expect, test } from "@playwright/test";

test("owner publishes revisioned Thai and English header and footer navigation", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: /Synthetic Owner/ }).click();
  await expect(page.getByRole("heading", { name: "วันนี้ในพื้นที่จัดการ" })).toBeVisible();
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Website" }).click();
  const editor = page.getByRole("region", { name: "เมนูและลิงก์ท้ายหน้า" });
  const before = await page.request.get("/api/v1/public/site-navigation?locale=th");
  const beforeStatus = before.status();
  const beforeNavigation = beforeStatus === 200 ? await before.json() : null;
  const rows = editor.locator(".admin-site-navigation__list > li");
  if (await rows.count() === 0) await editor.getByRole("button", { name: "เพิ่มลิงก์" }).click();
  const story = rows.first();
  const suffix = Date.now();
  const thaiLabel = `เรื่องราวทดสอบ${suffix}`;
  const englishLabel = `Test story ${suffix}`;
  await story.getByLabel("ป้ายชื่อภาษาไทย").fill(thaiLabel);
  await story.getByLabel("English label").fill(englishLabel);
  await story.getByLabel("แสดงที่เมนูหลัก").check();
  await story.getByLabel("แสดงท้ายหน้า").check();

  await editor.getByRole("button", { name: "บันทึกร่าง revision ใหม่" }).click();
  await expect(editor.getByRole("status")).toContainText("ยังไม่แสดงต่อสาธารณะ");
  const afterDraft = await page.request.get("/api/v1/public/site-navigation?locale=th");
  expect(afterDraft.status()).toBe(beforeStatus);
  if (beforeNavigation) expect(await afterDraft.json()).toEqual(beforeNavigation);

  await editor.getByRole("button", { name: "เจ้าของตรวจสอบข้อมูลนี้" }).click();
  await editor.getByRole("button", { name: "อนุมัติ revision" }).click();
  await editor.getByRole("button", { name: "เผยแพร่เมนู" }).click();
  await expect(editor.getByRole("status")).toContainText("เผยแพร่เมนูเว็บไซต์แล้ว");

  await page.goto("/");
  await page.getByRole("button", { name: "เปิดเมนูหลัก" }).click();
  await expect(page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: thaiLabel })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("navigation", { name: "เมนูท้ายหน้า" }).getByRole("link", { name: thaiLabel })).toBeVisible();
  await page.goto("/en/");
  await page.getByRole("button", { name: "Open main menu" }).click();
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: englishLabel })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("navigation", { name: "Footer navigation" }).getByRole("link", { name: englishLabel })).toBeVisible();
});
