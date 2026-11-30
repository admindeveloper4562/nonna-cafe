import { expect, test } from "@playwright/test";

test("a manager opens and closes a service day from the staff workspace", async ({ page }) => {
  await page.goto("/staff/");
  expect(await page.evaluate(async () => (await fetch("/api/v1/auth/dev/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-manager" }),
  })).status)).toBe(201);
  await page.reload();

  await page.getByRole("button", { name: "วันบริการ" }).click();
  await expect(page.getByRole("heading", { name: "วันบริการ" })).toBeVisible();
  await page.getByRole("button", { name: "เปิดวันบริการวันนี้" }).click();
  await expect(page.getByRole("heading", { name: "เปิดให้บริการ" })).toBeVisible();

  const close = page.getByRole("button", { name: "ปิดวันบริการ" });
  if (await close.isEnabled()) {
    await close.click();
    await expect(page.getByRole("heading", { name: "ปิดวันแล้ว" })).toBeVisible();
  } else {
    await expect(page.getByText(/รอบโต๊ะที่ยังเปิด: [1-9]/)).toBeVisible();
  }

  const staffStatus = await page.evaluate(async () => {
    await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-staff" }),
    });
    return (await fetch("/api/v1/staff/service-days/current")).status;
  });
  expect(staffStatus).toBe(403);
});
