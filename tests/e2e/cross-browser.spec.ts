import { expect, test } from "@playwright/test";

test("public routes and a protected administration session work in this browser engine", async ({ page }) => {
  // Model an approved published revision so this cross-engine smoke can exercise the public form.
  await page.route("**/api/v1/public/pages/privacy*", (route) => route.fulfill({ json: {
    slug: "privacy", locale: "en", revision: 1, title: "Test privacy notice", description: "Synthetic browser fixture",
    blocks: [{ type: "paragraph", text: "Test-only published notice." }], synthetic: false,
  } }));
  await page.goto("/");
  const securityHeaders = await page.evaluate(async () => {
    const response = await fetch("/healthz");
    return { status: response.status, policy: response.headers.get("content-security-policy") };
  });
  expect(securityHeaders.status).toBe(200);
  expect(securityHeaders.policy).toContain("frame-ancestors 'none'");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ความสุขกลาง");

  await page.goto("/en/menu");
  await expect(page.getByRole("heading", { level: 1, name: "A taste of NONNA" })).toBeVisible();
  await page.getByRole("button", { name: "Coffee", exact: true }).click();
  await page.getByRole("button", { name: /Sample coffee/ }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Sample coffee" })).toBeVisible();

  await page.goto("/en/reservations");
  await expect(page.getByLabel("Contact name")).toBeVisible();

  const signIn = await page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/accounts");
    const { accounts } = await response.json() as { accounts: Array<{ id: string; role: string }> };
    const owner = accounts.find(({ role }) => role === "owner");
    if (!owner) return 500;
    const created = await fetch("/api/v1/auth/dev/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: owner.id }),
    });
    return created.status;
  });
  expect(signIn).toBe(201);
  await page.goto("/admin/");
  await expect(page.getByRole("navigation", { name: "เมนูจัดการ" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Digital Menu" })).toBeVisible();
});
