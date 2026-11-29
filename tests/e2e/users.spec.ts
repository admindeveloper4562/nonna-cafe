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

test("owner controls only synthetic accounts, with last-owner and session safeguards", async ({ page }) => {
  await page.goto("/en/reservations");
  expect((await login(page, "dev-manager")).status).toBe(201);
  expect(await page.evaluate(async () => (await fetch("/api/v1/admin/users")).status)).toBe(403);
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
  expect((await edit(page, ownerRow.id, ownerRow.revision, "manager", "active", owner.body.csrfToken!)).status).toBe(200);

  const nextOwner = await login(page, "dev-manager");
  expect(nextOwner.body.user?.role).toBe("owner");
  const marketingState = await edit(page, marketingRow.id, marketingRow.revision, "marketing", "disabled", nextOwner.body.csrfToken!);
  expect(marketingState).toMatchObject({ status: 200, body: { status: "disabled", revision: 2 } });
  expect((await login(page, "dev-marketing")).status).toBe(401);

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
