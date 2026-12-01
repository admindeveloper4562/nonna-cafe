import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, userId: string) {
  return page.evaluate(async (id) => {
    const response = await fetch("/api/v1/auth/dev/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }) });
    return { status: response.status, body: await response.json() as { csrfToken?: string; user?: { role: string } } };
  }, userId);
}

async function edit(page: Page, id: string, revision: number, role: string, status: string, csrf: string) {
  return page.evaluate(async (input) => {
    const response = await fetch(`/api/v1/admin/users/${input.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": input.csrf },
      body: JSON.stringify({ expectedRevision: input.revision, role: input.role, status: input.status }),
    });
    return { status: response.status, body: await response.json() };
  }, { id, revision, role, status, csrf });
}

test.afterEach(async ({ page }) => {
  const ownerId = await page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/dev/accounts");
    if (!response.ok) return null;
    const body = await response.json() as { accounts: Array<{ id: string; role: string }> };
    return body.accounts.find((account) => account.role === "owner")?.id ?? null;
  });
  if (!ownerId) return;

  const owner = await login(page, ownerId);
  if (owner.status !== 201 || !owner.body.csrfToken) throw new Error("Could not restore the synthetic owner fixture.");
  let csrf = owner.body.csrfToken;
  let users = await page.evaluate(async () => await (await fetch("/api/v1/admin/users")).json() as { users: Array<{ id: string; role: string; status: string; revision: number }> });
  const desiredOwner = users.users.find((user) => user.id === "dev-owner");
  if (desiredOwner && desiredOwner.role !== "owner") {
    const promoted = await edit(page, desiredOwner.id, desiredOwner.revision, "owner", "active", csrf);
    if (promoted.status !== 200) throw new Error("Could not restore the synthetic owner role.");
    const restoredOwner = await login(page, "dev-owner");
    if (restoredOwner.status !== 201 || !restoredOwner.body.csrfToken) throw new Error("Could not refresh the synthetic owner session.");
    csrf = restoredOwner.body.csrfToken;
    users = await page.evaluate(async () => await (await fetch("/api/v1/admin/users")).json() as { users: Array<{ id: string; role: string; status: string; revision: number }> });
  }

  const roles = { "dev-manager": "manager", "dev-marketing": "marketing", "dev-staff": "staff" } as const;
  for (const [id, role] of Object.entries(roles)) {
    const user = users.users.find((item) => item.id === id);
    if (user && (user.role !== role || user.status !== "active")) {
      const restored = await edit(page, id, user.revision, role, "active", csrf);
      if (restored.status !== 200) throw new Error(`Could not restore the synthetic ${id} fixture.`);
    }
  }
});

test("owner controls only synthetic accounts, revoking sessions when role or access changes", async ({ page, browser }) => {
  await page.goto("/en/reservations");
  const managerContext = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const managerPage = await managerContext.newPage();
  await managerPage.goto("/en/reservations");
  expect((await login(managerPage, "dev-manager")).status).toBe(201);
  expect(await managerPage.evaluate(async () => (await fetch("/api/v1/admin/users")).status)).toBe(403);
  const owner = await login(page, "dev-owner");
  expect(owner.status).toBe(201);
  const list = await page.evaluate(async () => await (await fetch("/api/v1/admin/users")).json() as { users: Array<{ id: string; role: string; status: string; revision: number; activeSessions: number }> });
  const ownerRow = list.users.find((user) => user.id === "dev-owner")!;
  const managerRow = list.users.find((user) => user.id === "dev-manager")!;
  const marketingRow = list.users.find((user) => user.id === "dev-marketing")!;
  const staffRow = list.users.find((user) => user.id === "dev-staff")!;
  expect(ownerRow.activeSessions).toBe(1);

  expect((await edit(page, ownerRow.id, ownerRow.revision, "manager", "active", owner.body.csrfToken!)).status).toBe(409);
  expect((await edit(page, managerRow.id, managerRow.revision, "owner", "active", owner.body.csrfToken!)).status).toBe(200);
  expect(await managerPage.evaluate(async () => (await fetch("/api/v1/auth/session")).status)).toBe(401);
  expect((await edit(page, ownerRow.id, ownerRow.revision, "manager", "active", owner.body.csrfToken!)).status).toBe(200);
  expect(await page.evaluate(async () => (await fetch("/api/v1/auth/session")).status)).toBe(401);

  const nextOwner = await login(page, "dev-manager");
  expect(nextOwner.body.user?.role).toBe("owner");
  expect((await login(managerPage, "dev-marketing")).status).toBe(201);
  const marketingState = await edit(page, marketingRow.id, marketingRow.revision, "marketing", "disabled", nextOwner.body.csrfToken!);
  expect(marketingState).toMatchObject({ status: 200, body: { status: "disabled", revision: 2 } });
  expect(await managerPage.evaluate(async () => (await fetch("/api/v1/auth/session")).status)).toBe(401);
  expect((await login(page, "dev-marketing")).status).toBe(401);
  await managerContext.close();

  expect((await login(page, "dev-staff")).status).toBe(201);
  const restoredOwner = await login(page, "dev-manager");
  const revoked = await page.evaluate(async ({ id, csrf }) => {
    const response = await fetch(`/api/v1/admin/users/${id}/revoke-sessions`, { method: "POST", headers: { "X-CSRF-Token": csrf } });
    return { status: response.status, body: await response.json() as { revokedSessions: number } };
  }, { id: staffRow.id, csrf: restoredOwner.body.csrfToken! });
  expect(revoked).toMatchObject({ status: 200, body: { revokedSessions: 1 } });
  const refreshedUsers = await page.evaluate(async () => await (await fetch("/api/v1/admin/users")).json() as { users: Array<{ id: string; activeSessions: number }> });
  expect(refreshedUsers.users.find((user) => user.id === staffRow.id)?.activeSessions).toBe(0);

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/admin/");
  await page.getByRole("button", { name: "เปิดเมนูจัดการ" }).click();
  await page.getByRole("button", { name: "Users and Permissions" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "ผู้ใช้และสิทธิ์" })).toBeVisible();
  await expect(page.getByText(/identity provider/)).toBeVisible();
  await expect(page.getByText("manager@nonna.test")).toBeVisible();
});
