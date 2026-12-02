import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { AdminSystemHealthSchema } from "../../packages/contracts/src";

test("system health shows bounded local diagnostics and enforces owner capability", async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const ownerId = await page.evaluate(async () => {
    const { accounts } = await (await fetch("/api/v1/auth/dev/accounts")).json() as { accounts: Array<{ id: string; role: string }> };
    return accounts.find((account) => account.role === "owner")?.id;
  });
  expect(ownerId).toBeTruthy();
  const ownerStatus = await page.evaluate(async (userId) => (await fetch("/api/v1/auth/dev/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId }),
  })).status, ownerId!);
  expect(ownerStatus).toBe(201);

  const response = await page.evaluate(async () => {
    const result = await fetch("/api/v1/admin/system-health");
    return { status: result.status, cacheControl: result.headers.get("cache-control"), body: await result.json() };
  });
  expect(response.status).toBe(200);
  expect(response.cacheControl).toBe("no-store");
  const health = AdminSystemHealthSchema.parse(response.body);
  expect(health.applicationVersion).toMatch(/^\d+\.\d+\.\d+$/);
  expect(health.environment).toBe("development");
  expect(health.database.appliedMigrations).toBeGreaterThanOrEqual(22);
  expect(health.mediaBinding).toBe("bound");
  expect(health.externalMonitoring).toBe("not_configured");
  expect(health.providerBackups).toBe("not_configured");

  expect((await request.get("/api/v1/admin/system-health")).status()).toBe(401);
  await page.goto("/admin/");
  await page.getByRole("button", { name: /System Health/ }).click();
  await expect(page.getByRole("heading", { name: "System Health" })).toBeVisible();
  await expect(page.getByText("Provider backups")).toBeVisible();
  await mkdir(".local/evidence/phase6/surfaces", { recursive: true });
  for (const [width, height, name] of [[1366, 1024, "landscape"], [820, 1180, "portrait"]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const cards = page.locator(".admin-health-grid .admin-panel");
    await expect(cards).toHaveCount(4);
    for (const card of await cards.all()) {
      const bounds = await card.boundingBox();
      expect(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width).toBe(true);
    }
    await page.screenshot({ path: `.local/evidence/phase6/surfaces/admin-system-health-ipad-${name}.jpg`, type: "jpeg", quality: 78 });
  }

  const marketingId = await page.evaluate(async () => {
    const { accounts } = await (await fetch("/api/v1/auth/dev/accounts")).json() as { accounts: Array<{ id: string; role: string }> };
    return accounts.find((account) => account.role === "marketing")?.id;
  });
  expect(marketingId).toBeTruthy();
  expect(await page.evaluate(async (userId) => (await fetch("/api/v1/auth/dev/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId }),
  })).status, marketingId!)).toBe(201);
  expect(await page.evaluate(async () => (await fetch("/api/v1/admin/system-health")).status)).toBe(403);
});

test("manager can use verified incident and notification controls without health access", async ({ page }) => {
  await page.goto("/");
  const managerId = await page.evaluate(async () => {
    const { accounts } = await (await fetch("/api/v1/auth/dev/accounts")).json() as { accounts: Array<{ id: string; role: string }> };
    return accounts.find((account) => account.role === "manager")?.id;
  });
  expect(managerId).toBeTruthy();
  const sessionStatus = await page.evaluate(async (userId) => (await fetch("/api/v1/auth/dev/session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId }),
  })).status, managerId!);
  expect(sessionStatus).toBe(201);
  const access = await page.evaluate(async () => ({
    health: (await fetch("/api/v1/admin/system-health")).status,
    notifications: (await fetch("/api/v1/admin/system-notifications")).status,
  }));
  expect(access).toEqual({ health: 403, notifications: 200 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: /System Health/ }).click();
  await expect(page.getByRole("heading", { name: "System Health" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Internal privacy and system notifications" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "บันทึกเหตุวิกฤตที่ตรวจสอบแล้ว" })).toBeVisible();
  await expect(page.getByText("Provider backups")).toHaveCount(0);
});
