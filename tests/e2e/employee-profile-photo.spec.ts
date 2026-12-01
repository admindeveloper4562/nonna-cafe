import { PNG } from "pngjs";
import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

function photo(red: number) {
  const image = new PNG({ width: 1, height: 1 });
  image.data.set([red, 0, 0, 255]);
  return PNG.sync.write(image);
}

test("employee photos require consent and stay private, scoped and revisioned", async ({ page, browser }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const employeeId = "synthetic-employee-receptionist";
  const firstPhoto = photo(12);

  const missingConsent = await page.evaluate(async ({ id, csrf, bytes }) => {
    const response = await fetch(`/api/v1/admin/employees/${id}/photo`, {
      method: "PUT", headers: { "Content-Type": "image/png", "X-CSRF-Token": csrf },
      body: new Uint8Array(bytes),
    });
    return response.status;
  }, { id: employeeId, csrf: manager.body.csrfToken!, bytes: Array.from(firstPhoto) });
  expect(missingConsent).toBe(422);

  const uploaded = await page.evaluate(async ({ id, csrf, bytes }) => {
    const response = await fetch(`/api/v1/admin/employees/${id}/photo`, {
      method: "PUT", headers: { "Content-Type": "image/png", "X-CSRF-Token": csrf, "X-Employee-Photo-Consent": "confirmed" },
      body: new Uint8Array(bytes),
    });
    return { status: response.status, cache: response.headers.get("cache-control"), body: await response.json() as { uploadedAt?: string } };
  }, { id: employeeId, csrf: manager.body.csrfToken!, bytes: Array.from(firstPhoto) });
  expect(uploaded).toMatchObject({ status: 201, cache: "no-store" });

  const firstRead = await page.evaluate(async (id) => {
    const response = await fetch(`/api/v1/admin/employees/${id}/photo`);
    return {
      status: response.status,
      contentType: response.headers.get("content-type"),
      cache: response.headers.get("cache-control"),
      nosniff: response.headers.get("x-content-type-options"),
      bytes: Array.from(new Uint8Array(await response.arrayBuffer())),
    };
  }, employeeId);
  expect(firstRead).toMatchObject({ status: 200, contentType: "image/png", cache: "private, no-store", nosniff: "nosniff", bytes: Array.from(firstPhoto) });
  expect(await page.evaluate(async (id) => fetch(`/media/private/employee-media/v1/${id}/unknown.png`).then((response) => response.status), employeeId)).toBe(404);

  const secondPhoto = photo(240);
  const replaced = await page.evaluate(async ({ id, csrf, bytes }) => {
    const response = await fetch(`/api/v1/admin/employees/${id}/photo`, {
      method: "PUT", headers: { "Content-Type": "image/png", "X-CSRF-Token": csrf, "X-Employee-Photo-Consent": "confirmed" },
      body: new Uint8Array(bytes),
    });
    return response.status;
  }, { id: employeeId, csrf: manager.body.csrfToken!, bytes: Array.from(secondPhoto) });
  expect(replaced).toBe(201);

  const history = await page.evaluate(async (id) => {
    const response = await fetch(`/api/v1/admin/employees/${id}/history`);
    return await response.json() as { profilePhotos: Array<{ contentType: string; byteSize: number; uploadedAt: string; replacedAt: string | null }> };
  }, employeeId);
  expect(history.profilePhotos).toHaveLength(2);
  expect(history.profilePhotos.filter((entry) => entry.replacedAt === null)).toHaveLength(1);
  expect(history.profilePhotos.some((entry) => entry.replacedAt !== null)).toBe(true);
  expect(JSON.stringify(history)).not.toContain("private/employee-media");

  const currentRead = await page.evaluate(async (id) => {
    const response = await fetch(`/api/v1/admin/employees/${id}/photo`);
    return Array.from(new Uint8Array(await response.arrayBuffer()));
  }, employeeId);
  expect(currentRead).toEqual(Array.from(secondPhoto));

  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const created = await page.evaluate(async (csrf) => {
    const response = await fetch("/api/v1/admin/employees", {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ classification: "R", fullName: "Synthetic Photo Scope", nickname: null, email: "synthetic.photo.scope@nonna.test", phone: null, position: "Synthetic roster", employmentStartedOn: null, internalNotes: null, employmentStatus: "active" }),
    });
    return { status: response.status, body: await response.json() as { id?: string } };
  }, owner.body.csrfToken!);
  expect(created.status).toBe(201);
  const managerAgain = await login(page, "dev-manager");
  expect(managerAgain.status).toBe(201);
  const outsideScope = await page.evaluate(async ({ id, csrf, bytes }) => {
    const headers = { "Content-Type": "image/png", "X-CSRF-Token": csrf, "X-Employee-Photo-Consent": "confirmed" };
    const history = await fetch(`/api/v1/admin/employees/${id}/history`);
    const read = await fetch(`/api/v1/admin/employees/${id}/photo`);
    const replace = await fetch(`/api/v1/admin/employees/${id}/photo`, { method: "PUT", headers, body: new Uint8Array(bytes) });
    return { history: history.status, read: read.status, replace: replace.status };
  }, { id: created.body.id!, csrf: managerAgain.body.csrfToken!, bytes: Array.from(firstPhoto) });
  expect(outsideScope).toEqual({ history: 404, read: 404, replace: 404 });

  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Employees" }).click();
  const employeeCard = page.locator("details.admin-employee-card").filter({ hasText: "Synthetic Receptionist" });
  await employeeCard.locator("summary").click();
  const photoInput = employeeCard.locator('input[type="file"]');
  const consent = employeeCard.getByRole("checkbox");
  await expect(photoInput).toBeDisabled();
  await consent.check();
  await expect(photoInput).toBeEnabled();
  await photoInput.setInputFiles({ name: "synthetic-ui-photo.png", mimeType: "image/png", buffer: firstPhoto });
  await expect(page.getByRole("status")).toContainText("อัปเดตรูปโปรไฟล์ส่วนตัว");
  await expect(consent).not.toBeChecked();
  await expect(photoInput).toBeDisabled();

  const anonymousContext = await browser.newContext();
  const anonymousPage = await anonymousContext.newPage();
  try {
    await anonymousPage.goto("/admin/");
    expect(await anonymousPage.evaluate(async (id) => fetch(`/api/v1/admin/employees/${id}/photo`).then((response) => response.status), employeeId)).toBe(401);
  } finally {
    await anonymousContext.close();
  }
});
