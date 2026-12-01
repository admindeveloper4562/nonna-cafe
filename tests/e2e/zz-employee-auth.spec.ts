import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const require = createRequire(import.meta.url);
const wrangler = require.resolve("wrangler");

type ApiResult = { status: number; body: Record<string, unknown> };

async function api(page: Page, path: string, body?: unknown, csrf?: string): Promise<ApiResult> {
  return page.evaluate(async ({ path, body, csrf }) => {
    const response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(csrf ? { "X-CSRF-Token": csrf } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  }, { path, body, csrf });
}

async function patch(page: Page, path: string, body: unknown, csrf: string): Promise<ApiResult> {
  return page.evaluate(async ({ path, body, csrf }) => {
    const response = await fetch(path, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  }, { path, body, csrf });
}

async function createEmployee(page: Page, csrf: string, classification: "S" | "R" | "C" | "M", email: string) {
  return api(page, "/api/v1/admin/employees", {
    classification,
    fullName: `Synthetic ${classification} PIN Test`,
    nickname: null,
    email,
    phone: null,
    position: "Synthetic test record",
    employmentStartedOn: null,
    internalNotes: null,
    employmentStatus: "active",
  }, csrf);
}

async function login(page: Page, userId: string) {
  return api(page, "/api/v1/auth/dev/session", { userId });
}

function expireSetup(employeeRecordId: string) {
  const safeId = employeeRecordId.replaceAll("'", "''");
  execFileSync(process.execPath, [
    wrangler, "d1", "execute", "nonna-local", "--local", "--persist-to", ".local/e2e-state",
    "--command", `UPDATE employee_auth_credentials SET setup_expires_at = '2000-01-01T00:00:00.000Z' WHERE employee_record_id = '${safeId}'`,
    "--json",
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function queryLocalD1(sql: string) {
  const output = execFileSync(process.execPath, [
    wrangler, "d1", "execute", "nonna-local", "--local", "--persist-to", ".local/e2e-state",
    "--command", sql, "--json",
  ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const lineStart = output.lastIndexOf("\n[");
  const jsonStart = lineStart >= 0 ? lineStart + 1 : output.indexOf("[\n");
  if (jsonStart < 0) throw new Error("Wrangler did not return local D1 JSON results.");
  return (JSON.parse(output.slice(jsonStart)) as Array<{ results?: Array<Record<string, unknown>> }>).flatMap((result) => result.results ?? []);
}

test("employee PIN setup, cooldown, reset revocation, role and three-session limit", async ({ page, browser }) => {
  await page.goto("/admin/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const csrf = manager.body.csrfToken as string;
  const created = await createEmployee(page, csrf, "C", "synthetic.employee.pin@nonna.test");
  expect(created.status).toBe(201);
  const employee = created.body as { id: string; employeeId: string; revision: number; setupExpiresAt: string };
  expect(employee.employeeId).toMatch(/^C\d{3,}$/);
  expect(Date.parse(employee.setupExpiresAt)).toBeGreaterThan(Date.now());

  const employeeContext = await browser.newContext();
  const employeePage = await employeeContext.newPage();
  await employeePage.goto("/admin/");
  const badInitialPins: ApiResult[] = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    badInitialPins.push(await api(employeePage, "/api/v1/auth/employee/setup", {
      employeeId: employee.employeeId, initialPin: "111111", pin: "246810", pinConfirmation: "246810",
    }));
  }
  expect(badInitialPins.map((result) => result.status)).toEqual([401, 401, 401, 401, 429]);
  expect((await api(employeePage, "/api/v1/auth/employee/setup", {
    employeeId: employee.employeeId, initialPin: "000000", pin: "246810", pinConfirmation: "246810",
  })).status).toBe(429);

  const reset = await api(page, `/api/v1/admin/employees/${employee.id}/pin-reset`, { expectedRevision: employee.revision }, csrf);
  expect(reset).toMatchObject({ status: 200, body: { employeeId: employee.employeeId, pinSetupStatus: "pending", revision: 2 } });
  const mismatch = await api(employeePage, "/api/v1/auth/employee/setup", {
    employeeId: employee.employeeId, initialPin: "000000", pin: "246810", pinConfirmation: "246811",
  });
  expect(mismatch.status).toBe(422);
  await expect(employeePage.getByRole("heading", { name: "เข้าสู่ระบบพนักงาน" })).toBeVisible();
  await employeePage.getByRole("button", { name: "ตั้ง PIN ครั้งแรก" }).click();
  await employeePage.getByLabel("รหัสพนักงาน").fill(employee.employeeId);
  await employeePage.getByLabel("PIN เริ่มต้น").fill("000000");
  await employeePage.getByLabel("เลือก PIN ส่วนตัว 6 หลัก").fill("246810");
  await employeePage.getByLabel("ยืนยัน PIN อีกครั้ง").fill("246810");
  await employeePage.getByRole("button", { name: "ตั้งค่าและเข้าสู่ระบบ" }).click();
  await expect(employeePage.getByText("Synthetic C PIN Test")).toBeVisible();
  const employeeSession = await api(employeePage, "/api/v1/auth/session");
  expect(employeeSession).toMatchObject({ status: 200, body: { user: { role: "staff" }, capabilities: expect.arrayContaining(["kitchen:read", "kitchen:write"]) } });

  const badPins: ApiResult[] = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    badPins.push(await api(employeePage, "/api/v1/auth/employee/session", {
      employeeId: employee.employeeId, pin: "135790",
    }));
  }
  expect(badPins.map((result) => result.status)).toEqual([401, 401, 401, 401, 429]);
  expect((await api(employeePage, "/api/v1/auth/employee/session", { employeeId: employee.employeeId, pin: "246810" })).status).toBe(429);

  const activeBeforeReset = await api(employeePage, "/api/v1/auth/session");
  expect(activeBeforeReset.status).toBe(200);
  const resetAgain = await api(page, `/api/v1/admin/employees/${employee.id}/pin-reset`, { expectedRevision: 3 }, csrf);
  expect(resetAgain).toMatchObject({ status: 200, body: { revision: 4 } });
  expect((await api(employeePage, "/api/v1/auth/session")).status).toBe(401);

  const reactivated = await api(employeePage, "/api/v1/auth/employee/setup", {
    employeeId: employee.employeeId, initialPin: "000000", pin: "246810", pinConfirmation: "246810",
  });
  expect(reactivated.status).toBe(201);
  const concurrent = await Promise.all(Array.from({ length: 4 }, () => api(employeePage, "/api/v1/auth/employee/session", {
    employeeId: employee.employeeId, pin: "246810",
  })));
  expect(concurrent.filter((result) => result.status === 201)).toHaveLength(2);
  expect(concurrent.filter((result) => result.status === 429)).toHaveLength(2);

  const activatedRelease = await api(page, `/api/v1/admin/employees/${employee.id}/release-expired-id`, { expectedRevision: 5 }, csrf);
  expect(activatedRelease.status).toBe(409);
  const suspended = await patch(page, `/api/v1/admin/employees/${employee.id}`, {
    classification: "C", fullName: "Synthetic C PIN Test", nickname: null, email: "synthetic.employee.pin@nonna.test",
    phone: null, position: "Synthetic test record", employmentStartedOn: null, internalNotes: null,
    employmentStatus: "suspended", expectedRevision: 5,
  }, csrf);
  expect(suspended.status).toBe(200);
  expect((await api(employeePage, "/api/v1/auth/session")).status).toBe(401);
  expect((await api(employeePage, "/api/v1/auth/employee/session", { employeeId: employee.employeeId, pin: "246810" })).status).toBe(401);
  const resumed = await patch(page, `/api/v1/admin/employees/${employee.id}`, {
    classification: "C", fullName: "Synthetic C PIN Test", nickname: null, email: "synthetic.employee.pin@nonna.test",
    phone: null, position: "Synthetic test record", employmentStartedOn: null, internalNotes: null,
    employmentStatus: "active", expectedRevision: 6,
  }, csrf);
  expect(resumed).toMatchObject({ status: 200, body: { revision: 7 } });
  expect((await api(employeePage, "/api/v1/auth/session")).status).toBe(401);
  expect((await api(employeePage, "/api/v1/auth/employee/session", { employeeId: employee.employeeId, pin: "246810" })).status).toBe(201);
  const resigned = await patch(page, `/api/v1/admin/employees/${employee.id}`, {
    classification: "C", fullName: "Synthetic C PIN Test", nickname: null, email: "synthetic.employee.pin@nonna.test",
    phone: null, position: "Synthetic test record", employmentStartedOn: null, internalNotes: null,
    employmentStatus: "resigned", expectedRevision: 7,
  }, csrf);
  expect(resigned).toMatchObject({ status: 200, body: { revision: 8 } });
  expect((await api(employeePage, "/api/v1/auth/session")).status).toBe(401);
  expect((await api(employeePage, "/api/v1/auth/employee/session", { employeeId: employee.employeeId, pin: "246810" })).status).toBe(401);
  const audit = queryLocalD1(`SELECT action, details_json FROM audit_events WHERE entity_id = '${employee.id}'`);
  const auditActions = audit.map((entry) => entry.action);
  expect(auditActions).toEqual(expect.arrayContaining([
    "employee.auth.attempt.failed", "employee.auth.enrolled", "employee.auth.pin.reset", "employee.auth.session.created",
    "employee.employment.status.changed",
  ]));
  const employmentChanges = audit.filter((entry) => entry.action === "employee.employment.status.changed")
    .map((entry) => JSON.parse(String(entry.details_json)) as { employmentStatus: string; previousEmploymentStatus: string });
  expect(employmentChanges).toEqual(expect.arrayContaining([
    expect.objectContaining({ previousEmploymentStatus: "active", employmentStatus: "suspended" }),
    expect.objectContaining({ previousEmploymentStatus: "suspended", employmentStatus: "active" }),
    expect.objectContaining({ previousEmploymentStatus: "active", employmentStatus: "resigned" }),
  ]));
  expect(audit.map((entry) => entry.details_json).join(" ")).not.toContain("246810");
  expect(audit.map((entry) => entry.details_json).join(" ")).not.toContain("000000");
  await employeeContext.close();
});

test("approved employee leave keeps authentication available", async ({ page, browser }) => {
  await page.goto("/admin/");
  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const csrf = owner.body.csrfToken as string;
  const created = await createEmployee(page, csrf, "R", "synthetic.employee.leave@nonna.test");
  expect(created.status).toBe(201);
  const employee = created.body as { id: string; employeeId: string };

  const employeeContext = await browser.newContext();
  const employeePage = await employeeContext.newPage();
  await employeePage.goto("/admin/");
  expect((await api(employeePage, "/api/v1/auth/employee/setup", {
    employeeId: employee.employeeId, initialPin: "000000", pin: "246810", pinConfirmation: "246810",
  })).status).toBe(201);

  try {
    for (const [index, employmentStatus] of ["sick_leave", "vacation_leave"] .entries()) {
      const changed = await patch(page, `/api/v1/admin/employees/${employee.id}`, {
        classification: "R", fullName: "Synthetic R PIN Test", nickname: null,
        email: "synthetic.employee.leave@nonna.test", phone: null, position: "Synthetic test record",
        employmentStartedOn: null, internalNotes: null, employmentStatus, expectedRevision: index + 2,
      }, csrf);
      expect(changed.status, `${employmentStatus} can be set by the owner`).toBe(200);
      expect((await api(employeePage, "/api/v1/auth/session")).status,
        `existing session stays active during ${employmentStatus}`).toBe(200);

      const reauthentication = await browser.newContext();
      try {
        const signInPage = await reauthentication.newPage();
        await signInPage.goto("/admin/");
        expect((await api(signInPage, "/api/v1/auth/employee/session", {
          employeeId: employee.employeeId, pin: "246810",
        })).status, `employee can sign in during ${employmentStatus}`).toBe(201);
      } finally {
        await reauthentication.close();
      }
    }
  } finally {
    await employeeContext.close();
  }
});

test("employee PIN sessions receive only their job capabilities", async ({ page, browser }) => {
  await page.goto("/admin/");
  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const csrf = owner.body.csrfToken as string;
  const cases = [
    {
      classification: "R" as const,
      allowed: ["/api/v1/staff/dining-sessions", "/api/v1/staff/beverages/orders", "/api/v1/staff/billing/sessions",
        "/api/v1/staff/tables/cleaning"],
      denied: ["/api/v1/staff/kitchen/orders", "/api/v1/staff/fulfillment/orders"],
    },
    {
      classification: "C" as const,
      allowed: ["/api/v1/staff/kitchen/orders"],
      denied: ["/api/v1/staff/beverages/orders", "/api/v1/staff/dining-sessions", "/api/v1/staff/billing/sessions",
        "/api/v1/staff/fulfillment/orders", "/api/v1/staff/tables/cleaning"],
    },
    {
      classification: "S" as const,
      allowed: ["/api/v1/staff/fulfillment/orders", "/api/v1/staff/tables/cleaning"],
      denied: ["/api/v1/staff/kitchen/orders", "/api/v1/staff/beverages/orders", "/api/v1/staff/dining-sessions",
        "/api/v1/staff/billing/sessions"],
    },
  ];
  const contexts: BrowserContext[] = [];
  try {
    for (const entry of cases) {
      const created = await createEmployee(page, csrf, entry.classification,
        `synthetic.capability.${entry.classification.toLowerCase()}@nonna.test`);
      expect(created.status).toBe(201);
      const employee = created.body as { employeeId: string };
      const employeeContext = await browser.newContext();
      contexts.push(employeeContext);
      const employeePage = await employeeContext.newPage();
      await employeePage.goto("/admin/");
      expect((await api(employeePage, "/api/v1/auth/employee/setup", {
        employeeId: employee.employeeId, initialPin: "000000", pin: "246810", pinConfirmation: "246810",
      })).status).toBe(201);
      const session = await api(employeePage, "/api/v1/auth/session");
      expect(session.status).toBe(200);
      for (const path of entry.allowed) {
        expect((await api(employeePage, path)).status, `${entry.classification} must access ${path}`).toBe(200);
      }
      for (const path of entry.denied) {
        expect((await api(employeePage, path)).status, `${entry.classification} must not access ${path}`).toBe(403);
      }
      if (entry.classification === "R") {
        const voucher = await api(employeePage, "/api/v1/staff/vouchers/verify", {
          code: "NONNA-0000-0000-0000-0000-0000-0000-0000-0000",
        }, session.body.csrfToken as string);
        expect(voucher.status, "reception can validate an otherwise unknown voucher code").toBe(404);
      }
      const tableWrite = await api(employeePage, "/api/v1/staff/tables/not-a-table/status", {
        expectedRevision: 1, nextStatus: "needs_cleaning", reasonCode: "table_marked_dirty",
      }, session.body.csrfToken as string);
      expect(tableWrite.status, `${entry.classification} table cleaning permission`).toBe(entry.classification === "C" ? 403 : 404);
      await employeePage.goto("/staff/");
      const expectedWorkspace = entry.classification === "R" ? "รายการสำรองที่นั่ง"
        : entry.classification === "C" ? "คิวครัวอาหาร" : "อาหารพร้อมรับและนำส่ง";
      await expect(employeePage.getByRole("heading", { level: 1, name: expectedWorkspace })).toBeVisible();
    }
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test("only the owner can promote an employee role, and promotion revokes old capabilities", async ({ page, browser }) => {
  await page.goto("/admin/");
  const manager = await login(page, "dev-manager");
  expect(manager.status).toBe(201);
  const created = await createEmployee(page, manager.body.csrfToken as string, "C", "synthetic.role.promotion@nonna.test");
  expect(created.status).toBe(201);
  const employee = created.body as { id: string; employeeId: string };

  const employeeContext = await browser.newContext();
  const employeePage = await employeeContext.newPage();
  await employeePage.goto("/admin/");
  expect((await api(employeePage, "/api/v1/auth/employee/setup", {
    employeeId: employee.employeeId, initialPin: "000000", pin: "246810", pinConfirmation: "246810",
  })).status).toBe(201);
  const originalSession = await api(employeePage, "/api/v1/auth/session");
  expect(originalSession.body).toMatchObject({ user: { role: "staff" }, capabilities: expect.arrayContaining(["kitchen:write"]) });

  const promotion = {
    classification: "M", fullName: "Synthetic C PIN Test", nickname: null,
    email: "synthetic.role.promotion@nonna.test", phone: null, position: "Synthetic test record",
    employmentStartedOn: null, internalNotes: null, employmentStatus: "active", expectedRevision: 2,
  };
  expect((await patch(page, `/api/v1/admin/employees/${employee.id}`, promotion, manager.body.csrfToken as string)).status).toBe(403);

  const ownerContext = await browser.newContext();
  const ownerPage = await ownerContext.newPage();
  await ownerPage.goto("/admin/");
  const owner = await login(ownerPage, "dev-owner");
  expect(owner.status).toBe(201);
  const users = await api(ownerPage, "/api/v1/admin/users");
  const employeeAccount = (users.body.users as Array<{ id: string; email: string; role: string; status: string; revision: number }>)
    .find((user) => user.email === "synthetic.role.promotion@nonna.test");
  expect(employeeAccount).toBeDefined();
  expect((await patch(ownerPage, `/api/v1/admin/users/${employeeAccount!.id}`, {
    expectedRevision: employeeAccount!.revision, role: "manager", status: "active",
  }, owner.body.csrfToken as string)).status).toBe(403);
  const promoted = await patch(ownerPage, `/api/v1/admin/employees/${employee.id}`, promotion, owner.body.csrfToken as string);
  expect(promoted).toMatchObject({ status: 200, body: { classification: "M", revision: 3 } });
  const managerEmployeeId = promoted.body.employeeId as string;
  expect(managerEmployeeId).toMatch(/^M\d{3,}$/);
  expect((await api(employeePage, "/api/v1/auth/session")).status).toBe(401);
  expect((await api(employeePage, "/api/v1/auth/employee/session", { employeeId: employee.employeeId, pin: "246810" })).status).toBe(401);
  expect((await api(employeePage, "/api/v1/auth/employee/session", { employeeId: managerEmployeeId, pin: "246810" })).status).toBe(201);
  const promotedSession = await api(employeePage, "/api/v1/auth/session");
  expect(promotedSession.body).toMatchObject({ user: { role: "manager" }, capabilities: expect.arrayContaining(["employees:read"]) });

  const demoted = await patch(ownerPage, `/api/v1/admin/employees/${employee.id}`, {
    ...promotion, classification: "C", expectedRevision: 3,
  }, owner.body.csrfToken as string);
  expect(demoted).toMatchObject({ status: 200, body: { classification: "C", revision: 4 } });
  const receptionistEmployeeId = demoted.body.employeeId as string;
  expect(receptionistEmployeeId).toMatch(/^C\d{3,}$/);
  expect([employee.employeeId, managerEmployeeId]).not.toContain(receptionistEmployeeId);
  expect((await api(employeePage, "/api/v1/auth/session")).status).toBe(401);
  expect((await api(employeePage, "/api/v1/auth/employee/session", { employeeId: managerEmployeeId, pin: "246810" })).status).toBe(401);
  expect((await api(employeePage, "/api/v1/auth/employee/session", { employeeId: receptionistEmployeeId, pin: "246810" })).status).toBe(201);
  const receptionistSession = await api(employeePage, "/api/v1/auth/session");
  expect(receptionistSession.body).toMatchObject({ user: { role: "staff" }, capabilities: expect.arrayContaining(["kitchen:write"]) });
  expect((receptionistSession.body.capabilities as string[])).not.toContain("employees:read");

  const history = await api(ownerPage, `/api/v1/admin/employees/${employee.id}/history`);
  expect(history.body.history).toEqual(expect.arrayContaining([
    expect.objectContaining({ displayId: employee.employeeId, retiredReason: "classification_changed", retiredAt: expect.any(String) }),
    expect.objectContaining({ displayId: managerEmployeeId, retiredReason: "classification_changed", retiredAt: expect.any(String) }),
    expect.objectContaining({ displayId: receptionistEmployeeId, retiredAt: null }),
  ]));
  expect(queryLocalD1(`SELECT action FROM audit_events WHERE entity_id = '${employee.id}'`)
    .map((row) => row.action).filter((action) => action === "employee.classification.changed"))
    .toHaveLength(2);

  await Promise.all([employeeContext.close(), ownerContext.close()]);
});

test("manager reset hierarchy and expired never-activated ID reuse", async ({ page, browser }) => {
  await page.goto("/admin/");
  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const ownerCsrf = owner.body.csrfToken as string;
  const managerRecord = await createEmployee(page, ownerCsrf, "M", "synthetic.manager.pin@nonna.test");
  expect(managerRecord.status).toBe(201);
  const manager = managerRecord.body as { id: string; employeeId: string; revision: number };

  const managerContext = await browser.newContext();
  const managerPage = await managerContext.newPage();
  await managerPage.goto("/admin/");
  const managerSession = await login(managerPage, "dev-manager");
  expect(managerSession.status).toBe(201);
  expect((await api(managerPage, `/api/v1/admin/employees/${manager.id}/pin-reset`, { expectedRevision: manager.revision }, managerSession.body.csrfToken as string)).status).toBe(404);
  expect((await api(page, `/api/v1/admin/employees/${manager.id}/pin-reset`, { expectedRevision: manager.revision }, ownerCsrf)).status).toBe(200);
  await managerContext.close();

  const receptionist = await createEmployee(page, ownerCsrf, "R", "synthetic.expired.pin@nonna.test");
  expect(receptionist.status).toBe(201);
  const unused = receptionist.body as { id: string; employeeId: string; revision: number };
  expireSetup(unused.id);
  const expiredSetup = await api(page, "/api/v1/auth/employee/setup", {
    employeeId: unused.employeeId, initialPin: "000000", pin: "864210", pinConfirmation: "864210",
  });
  expect(expiredSetup.status).toBe(410);
  const released = await api(page, `/api/v1/admin/employees/${unused.id}/release-expired-id`, { expectedRevision: unused.revision }, ownerCsrf);
  expect(released).toMatchObject({ status: 200, body: { employeeId: unused.employeeId, released: true } });
  expect((await api(page, `/api/v1/admin/employees/${unused.id}/history`)).status).toBe(404);

  const replacement = await createEmployee(page, ownerCsrf, "R", "synthetic.replacement.pin@nonna.test");
  expect(replacement.status).toBe(201);
  expect(replacement.body.employeeId).toBe(unused.employeeId);
  const employees = await api(page, "/api/v1/admin/employees");
  expect(employees.status).toBe(200);
  const replacementEmployee = (employees.body.employees as Array<{ id: string; employeeId: string }>).find((entry) => entry.id === replacement.body.id);
  expect(replacementEmployee?.employeeId).toBe(unused.employeeId);
  const reuseAudit = queryLocalD1(`SELECT action FROM audit_events WHERE details_json LIKE '%${unused.employeeId}%'`);
  expect(reuseAudit.map((entry) => entry.action)).toEqual(expect.arrayContaining(["employee.setup.id.released", "employee.id.reused"]));
});

test("employee PIN sign-in controls are available on both local workspaces", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "เข้าสู่ระบบพนักงาน" })).toBeVisible();
  await page.getByRole("button", { name: "ตั้ง PIN ครั้งแรก" }).click();
  await expect(page.getByLabel("PIN เริ่มต้น")).toBeVisible();

  await page.goto("/staff/");
  await expect(page.getByRole("heading", { name: "เข้าสู่ระบบพนักงาน" })).toBeVisible();
  await page.getByRole("button", { name: "ตั้ง PIN ครั้งแรก" }).click();
  await expect(page.getByLabel("ยืนยัน PIN อีกครั้ง")).toBeVisible();
});
