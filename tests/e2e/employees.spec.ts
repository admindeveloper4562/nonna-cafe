import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }),
    });
    return { status: response.status, body: await response.json() as { csrfToken?: string } };
  }, userId);
}

test("manager manages scoped roster while owner controls privileged classifications and ID history", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Employees" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "พนักงาน" })).toBeVisible();
  const createForm = page.locator("form.admin-employee-form");
  await createForm.getByLabel("ชื่อ-นามสกุล").fill("Synthetic Receptionist");
  await createForm.getByLabel("อีเมล").fill("synthetic.receptionist@nonna.test");
  await createForm.getByLabel("ตำแหน่ง").fill("Reception");
  await createForm.getByRole("button", { name: "เพิ่มในทะเบียน" }).click();
  await expect(page.getByRole("status")).toContainText(/R\d{3,}/);

  const managerRequests = await page.evaluate(async ({ csrf }) => {
    const response = await fetch("/api/v1/admin/employees", { headers: { Accept: "application/json" } });
    const list = await response.json() as { employees: Array<{ id: string; employeeId: string; revision: number; classification: string; email: string }> };
    const forbidden = await fetch("/api/v1/admin/employees", {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ classification: "M", fullName: "Not Allowed", nickname: null, email: "manager.create@nonna.test", phone: null, position: "Manager", employmentStartedOn: null, internalNotes: null, employmentStatus: "active" }),
    });
    return { status: response.status, employees: list.employees, forbidden: forbidden.status };
  }, { csrf: manager.body.csrfToken! });
  expect(managerRequests).toMatchObject({ status: 200, forbidden: 403 });
  const receptionist = managerRequests.employees.find((employee) => employee.email === "synthetic.receptionist@nonna.test")!;
  expect(receptionist.employeeId).toMatch(/^R\d{3,}$/);
  expect(managerRequests.employees.map((employee) => employee.employeeId)).toContain("S001");
  const concurrent = await page.evaluate(async ({ csrf }) => {
    const inputs = ["one", "two"].map((suffix) => ({
      classification: "R", fullName: `Synthetic Roster ${suffix}`, nickname: null,
      email: `synthetic.roster.${suffix}@nonna.test`, phone: null, position: "Reception",
      employmentStartedOn: null, internalNotes: null, employmentStatus: "active",
    }));
    const send = async (input: typeof inputs[number]) => {
      const response = await fetch("/api/v1/admin/employees", {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(input),
      });
      return { status: response.status, input, body: await response.json() as { employeeId?: string } };
    };
    const initial = await Promise.all(inputs.map(send));
    const retried = await Promise.all(initial.filter((result) => result.status === 409).map(({ input }) => send(input)));
    return [...initial.filter((result) => result.status === 201), ...retried].map((result) => ({ status: result.status, employeeId: result.body.employeeId }));
  }, { csrf: manager.body.csrfToken! });
  expect(concurrent).toHaveLength(2);
  expect(concurrent.every((result) => result.status === 201)).toBe(true);
  expect(new Set(concurrent.map((result) => result.employeeId)).size).toBe(2);

  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const ownerRequests = await page.evaluate(async ({ csrf, id, revision }) => {
    const change = await fetch(`/api/v1/admin/employees/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ classification: "C", fullName: "Synthetic Receptionist", nickname: null, email: "synthetic.receptionist@nonna.test", phone: null, position: "Reception", employmentStartedOn: null, internalNotes: null, employmentStatus: "vacation_leave", expectedRevision: revision }),
    });
    const stale = await fetch(`/api/v1/admin/employees/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ classification: "C", fullName: "Synthetic Receptionist", nickname: null, email: "synthetic.receptionist@nonna.test", phone: null, position: "Reception", employmentStartedOn: null, internalNotes: null, employmentStatus: "vacation_leave", expectedRevision: revision }),
    });
    const history = await fetch(`/api/v1/admin/employees/${id}/history`).then((response) => response.json()) as { history: Array<{ displayId: string; retiredAt: string | null }> };
    const list = await fetch("/api/v1/admin/employees").then((response) => response.json()) as { employees: Array<{ id: string; employeeId: string; classification: string; employmentStatus: string; accessStatus: string; revision: number }> };
    const managerRecord = await fetch("/api/v1/admin/employees", {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify({ classification: "M", fullName: "Synthetic Manager Record", nickname: null, email: "synthetic.manager.record@nonna.test", phone: null, position: "Manager", employmentStartedOn: null, internalNotes: null, employmentStatus: "active" }),
    });
    return { change: change.status, changed: await change.json() as { employeeId: string; revision: number }, stale: stale.status, history: history.history, employee: list.employees.find((row) => row.id === id), managerRecord: await managerRecord.json() as { id: string; employeeId: string } };
  }, { csrf: owner.body.csrfToken!, id: receptionist.id, revision: receptionist.revision });
  expect(ownerRequests.change).toBe(200);
  expect(ownerRequests.changed.employeeId).toMatch(/^C\d{3,}$/);
  expect(ownerRequests.changed.employeeId).not.toBe(receptionist.employeeId);
  expect(ownerRequests.changed.revision).toBe(receptionist.revision + 1);
  expect(ownerRequests.stale).toBe(409);
  expect(ownerRequests.history).toHaveLength(2);
  expect(ownerRequests.history.find((entry) => entry.displayId === receptionist.employeeId)?.retiredAt).toBeTruthy();
  expect(ownerRequests.history.find((entry) => entry.displayId === ownerRequests.changed.employeeId)?.retiredAt).toBeNull();
  expect(ownerRequests.employee).toMatchObject({ employeeId: ownerRequests.changed.employeeId, classification: "C", employmentStatus: "vacation_leave", accessStatus: "not_provisioned" });
  expect(ownerRequests.managerRecord.employeeId).toMatch(/^M\d{3,}$/);

  const nextManager = await login(page, "dev-manager");
  expect(nextManager.status).toBe(201);
  const outsideScope = await page.evaluate(async ({ id }) => {
    const response = await fetch(`/api/v1/admin/employees/${id}/history`);
    return response.status;
  }, { id: ownerRequests.managerRecord.id });
  expect(outsideScope).toBe(404);
});

test("protected roster exposes scoped history and only uses the protected PIN setup flow", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  await page.route("**/api/v1/admin/employees", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await route.fulfill({ json: { synthetic: false, photoWriteEnabled: false, employees: [{
      id: "actual-employee-sample", userId: null, supervisorUserId: null, employeeId: "R999",
      classification: "R", fullName: "Roster sample", nickname: null, email: "roster.sample@example.test",
      phone: null, position: "Reception", employmentStartedOn: null, internalNotes: null,
      employmentStatus: "active", accessStatus: "not_provisioned", pinSetupStatus: "not_started",
      pinSetupExpiresAt: null, profilePhotoUploadedAt: null, revision: 1,
    }] } });
  });
  await page.route("**/api/v1/admin/employees/actual-employee-sample/history", async (route) => {
    await route.fulfill({ json: { employeeId: "R999", photoDispositionEnabled: false, history: [], profilePhotos: [{
      photoId: "protected-photo-sample",
      contentType: "image/png", byteSize: 16, uploadedAt: "2026-10-01T00:00:00.000Z", replacedAt: "2026-10-01T00:00:00.000Z",
      dispositionStatus: "retained", reasonCode: "photo_replaced_30_days", eligibilityAt: "2026-10-31T00:00:00.000Z",
      eligible: false, activeLegalHold: true, activeException: false,
    }] } });
  });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Employees" }).click();

  await expect(page.getByText("บุคลากร · protected actual roster")).toBeVisible();
  await expect(page.getByText(/ข้อมูลจริงแยกจากชุดสังเคราะห์.*แสดงครั้งเดียว และไม่ส่งทางอีเมล/)).toBeVisible();
  await expect(page.getByText(/รหัสเริ่มต้น 000000/)).toHaveCount(0);
  await expect(page.getByText("Roster sample")).toBeVisible();
  const employeeCard = page.locator("details.admin-employee-card").filter({ hasText: "Roster sample" });
  await employeeCard.locator("summary").click();
  const historyButton = employeeCard.getByRole("button", { name: "ประวัติพนักงานและรูปภาพ" });
  await expect(historyButton).toBeVisible();
  await historyButton.click();
  await expect(page.getByText(/มี legal hold/)).toBeVisible();
  await expect(employeeCard.getByLabel("รูปโปรไฟล์ส่วนตัว")).toHaveCount(0);

  const protectedSetupRequests: unknown[] = [];
  const syntheticSetupRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/pin-reset")) syntheticSetupRequests.push(request.url());
  });
  const fixtureSetupCode = "a".repeat(64);
  await page.route("**/api/v1/admin/employees/actual-employee-sample/protected-pin-setup", async (route) => {
    protectedSetupRequests.push({ method: route.request().method(), body: route.request().postDataJSON() });
    await route.fulfill({ json: { employeeId: "R999", setupExpiresAt: "2027-01-01T00:00:00.000Z",
      pinSetupStatus: "pending", revision: 2, setupCode: fixtureSetupCode } });
  });
  await employeeCard.getByRole("button", { name: "เปิดการตั้งค่า PIN", exact: true }).click();
  await expect(page.getByText("รหัสตั้งค่า PIN แบบใช้ครั้งเดียวสำหรับ R999")).toBeVisible();
  await expect(page.locator(".employee-pin-setup-code")).toHaveText(fixtureSetupCode);
  expect(protectedSetupRequests).toEqual([{ method: "POST", body: { expectedRevision: 1 } }]);
  expect(syntheticSetupRequests).toEqual([]);
  await page.getByRole("button", { name: "ซ่อนรหัส" }).click();
  await expect(page.locator(".employee-pin-setup-code")).toHaveCount(0);
});
