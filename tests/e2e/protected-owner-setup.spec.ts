import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const wrangler = require.resolve("wrangler");
type SqlResult = Array<{ results?: Array<Record<string, unknown>> }>;

function localSql(sql: string) {
  const output = execFileSync(process.execPath, [wrangler, "d1", "execute", "nonna-local", "--local", "--persist-to", ".local/e2e-state", `--command=${sql}`, "--json"], {
    cwd: process.cwd(), encoding: "utf8", stdio: "pipe", timeout: 20_000,
  });
  return JSON.parse(output) as SqlResult;
}

function rows(sql: string) {
  return localSql(sql)[0]?.results ?? [];
}

async function settingsPage(page: Page) {
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "ตั้งค่าร้านบน iPad" })).toBeVisible();
}

test("owner bootstraps, configures and resumes protected setup through the hosted iPad UI", async ({ page }) => {
  const browserErrors: string[] = [];
  const failedStaticRequests: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(error.message.slice(0, 300)));
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(message.text().slice(0, 300));
  });
  page.on("requestfailed", (request) => {
    const path = new URL(request.url()).pathname;
    if (/\.(?:js|tsx?|css)$/.test(path) || path.startsWith("/@vite/")) {
      failedStaticRequests.push(`${request.method()} ${path}: ${request.failure()?.errorText ?? "failed"}`);
    }
  });
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "NONNA" })).toBeVisible();
  await expect(page.getByText("เว็บไซต์กำลังจัดเตรียม")).toBeVisible();
  await expect(page.getByText("Synthetic restaurant")).toHaveCount(0);

  const adminResponse = await page.goto("/admin/");
  const signInHeading = page.getByRole("heading", { name: "พื้นที่จัดการร้าน" });
  try {
    await expect(signInHeading).toBeVisible({ timeout: 10_000 });
  } catch {
    const diagnostics = await page.evaluate(() => ({
      readyState: document.readyState,
      bodyHtml: document.body.innerHTML.slice(0, 2000),
      scripts: [...document.scripts].map((script) => new URL(script.src, location.href).pathname),
    })).catch(() => ({ readyState: "unavailable", bodyHtml: "", scripts: [] as string[] }));
    throw new Error(`Protected owner app did not render (HTTP ${adminResponse?.status() ?? "no response"}, ${page.url()}): ${JSON.stringify({ ...diagnostics, browserErrors, failedStaticRequests })}`);
  }
  await expect(page.getByText("PROTECTED SESSION")).toHaveCount(0);
  await expect(page.getByText("DEVELOPMENT WORKSPACE")).toHaveCount(0);
  expect(rows("SELECT COUNT(*) AS count FROM users")[0]?.count).toBe(0);
  expect(rows("SELECT COUNT(*) AS count FROM settings_revisions")[0]?.count).toBe(0);

  const developmentAuth = await page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "dev-owner" }),
    });
    return response.status;
  });
  expect(developmentAuth).toBe(404);

  await page.getByRole("button", { name: "ตั้งค่าบัญชีเจ้าของ" }).click();
  await page.getByRole("button", { name: "ส่งรหัสยืนยัน" }).click();
  await expect(page.getByLabel("รหัสยืนยันจากอีเมล")).toBeVisible();

  const queuedRows = rows("SELECT token_id AS tokenId, message_json AS messageJson FROM e2e_auth_email_sink ORDER BY created_at DESC LIMIT 1");
  expect(queuedRows).toHaveLength(1);
  const queued = queuedRows[0] as { tokenId: string; messageJson: string };
  const message = JSON.parse(queued.messageJson) as { to: string[]; subject: string; text: string };
  expect(message.to).toEqual(["owner@example.test"]);
  expect(message.subject).toContain("Verify your NONNA email");
  const token = message.text.match(/[a-f0-9]{64}$/)?.[0];
  expect(token).toMatch(/^[a-f0-9]{64}$/);

  const queuedToken = rows(`SELECT token_hash AS tokenHash, delivery_status AS delivery, provider_request_id AS providerRequestId
    FROM auth_email_tokens WHERE id='${queued.tokenId}'`)[0] as { tokenHash: string; delivery: string; providerRequestId: string | null };
  expect(queuedToken).toMatchObject({ delivery: "delivered", providerRequestId: null });
  expect(queuedToken.tokenHash).not.toBe(token);
  localSql("DELETE FROM e2e_auth_email_sink");
  expect(rows("SELECT COUNT(*) AS count FROM e2e_auth_email_sink")[0]?.count).toBe(0);

  await page.getByLabel("รหัสยืนยันจากอีเมล").fill(token!);
  await page.getByLabel("สร้างรหัสผ่าน").fill("Nonna-isolated-owner-password");
  await page.getByLabel("ยืนยันรหัสผ่าน").fill("Nonna-isolated-owner-password");
  await page.getByRole("button", { name: "ยืนยันและสร้างบัญชี" }).click();
  await expect(page.getByText("ยืนยันอีเมลและตั้งบัญชีเจ้าของแล้ว เข้าสู่ระบบได้เลย")).toBeVisible();

  await page.getByLabel("อีเมล", { exact: true }).fill("owner@example.test");
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill("Nonna-isolated-owner-password");
  await page.locator("form").getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page.getByText("PROTECTED SESSION")).toBeVisible();
  await expect(page.getByText("Owner", { exact: true })).toBeVisible();

  const ownerRows = rows(`SELECT user.id, user.is_synthetic AS isSynthetic, user.email, credential.email_verified_at AS verifiedAt,
      credential.password_hash AS passwordHash, identity.auth_method AS authMethod
    FROM users user JOIN protected_owner_bootstrap bootstrap ON bootstrap.user_id=user.id
    JOIN account_auth_credentials credential ON credential.user_id=user.id
    JOIN protected_auth_identities identity ON identity.user_id=user.id WHERE bootstrap.singleton_id=1`);
  expect(ownerRows).toHaveLength(1);
  expect(ownerRows[0]).toMatchObject({ isSynthetic: 0, email: "owner@example.test", authMethod: "email_password" });
  expect((ownerRows[0] as { verifiedAt: string | null }).verifiedAt).toBeTruthy();
  expect((ownerRows[0] as { passwordHash: string | null }).passwordHash).toBeTruthy();

  await settingsPage(page);
  await expect(page.getByLabel("ชื่อภาษาไทย")).toHaveValue("");
  await page.getByLabel("ชื่อภาษาไทย").fill("ร้านทดสอบการตั้งค่า");
  for (const day of ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"]) {
    await page.getByLabel(`สถานะ ${day}`).selectOption("closed");
  }
  await page.getByRole("button", { name: "บันทึกร่าง revision ใหม่" }).click();
  await expect(page.locator(".admin-business-settings .admin-success")).toContainText("บันทึก revision");
  await page.getByRole("button", { name: "อัปเดตความคืบหน้าจากข้อมูลที่บันทึก" }).click();
  await expect(page.locator('[data-category="business-identity"] .admin-configuration-status')).toHaveText("รอตรวจสอบ");

  const savedProfile = rows(`SELECT revision, state, author_id AS authorId, value_json AS valueJson
    FROM settings_revisions WHERE setting_key='restaurant_profile' ORDER BY revision DESC LIMIT 1`)[0] as {
      revision: number; state: string; authorId: string; valueJson: string;
    };
  expect(savedProfile).toMatchObject({ revision: 1, state: "draft" });
  expect(savedProfile.authorId).toBe((ownerRows[0] as { id: string }).id);
  const savedSettings = JSON.parse(savedProfile.valueJson) as {
    displayNameTh: string | null; openingHours: Array<{ weekday: number; status: string }>;
  };
  expect(savedSettings.displayNameTh).toBe("ร้านทดสอบการตั้งค่า");
  expect(savedSettings.openingHours).toHaveLength(7);
  expect(savedSettings.openingHours.every((day) => day.status === "closed")).toBe(true);

  await page.reload();
  await expect(page.getByText("PROTECTED SESSION")).toBeVisible();
  await settingsPage(page);
  await expect(page.getByLabel("ชื่อภาษาไทย")).toHaveValue("ร้านทดสอบการตั้งค่า");
  await page.getByRole("button", { name: "อัปเดตความคืบหน้าจากข้อมูลที่บันทึก" }).click();
  await expect(page.locator('[data-category="business-identity"] .admin-configuration-status')).toHaveText("รอตรวจสอบ");
  expect(rows("SELECT COUNT(*) AS count FROM settings_revisions WHERE setting_key='restaurant_profile' AND state='published'")[0]?.count).toBe(0);
  expect(rows("SELECT COUNT(*) AS count FROM protected_auth_identities WHERE auth_method='email_password' AND is_synthetic=0")[0]?.count).toBe(1);
});
