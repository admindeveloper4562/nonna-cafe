// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";

const adminApi = vi.hoisted(() => ({
  getAdminSession: vi.fn(),
  getAdminOverview: vi.fn(),
  isLocalDevelopmentBrowser: vi.fn(),
}));
vi.mock("../../src/client/admin-api", () => adminApi);
vi.mock("../../apps/admin/src/ZoneManagement", () => ({
  ZoneManagement: () => <p>Zone layout editor</p>,
  ProtectedStaffOrderManagement: () => <p>Protected actual staff order UI</p>,
}));
vi.mock("../../apps/admin/src/AccountAccessPanel", () => ({ AccountAccessPanel: () => <div /> }));

import { AdminApp } from "../../apps/admin/src/AdminApp";

afterEach(cleanup);

it("gives a receptionist Staff Orders without granting the Zones and Tables navigation", async () => {
  const session = {
    user: { id: "receptionist-1", email: "staff@example.test", displayName: "Receptionist", role: "staff" },
    csrfToken: "staff-csrf-token-12345678901234567890", capabilities: ["dining:write"],
  } as unknown as AdminSession;
  adminApi.getAdminSession.mockResolvedValue(session);
  adminApi.getAdminOverview.mockResolvedValue({ counts: { pages: 0, menuItems: 0, publishedMenuItems: 0, mediaAssets: 0, pendingMediaReview: 0 } });
  adminApi.isLocalDevelopmentBrowser.mockReturnValue(false);
  render(<AdminApp />);

  const staffOrders = await screen.findByRole("button", { name: "Staff Orders" });
  expect(screen.queryByRole("button", { name: "Zones and Tables" })).toBeNull();
  fireEvent.click(staffOrders);
  expect(await screen.findByText("Protected actual staff order UI")).toBeTruthy();
});

it("does not expose the protected actual order entry to local development authentication", async () => {
  const session = {
    user: { id: "local-owner", email: "owner@example.test", displayName: "Owner", role: "owner" },
    csrfToken: "local-owner-csrf-token-1234567890123456", capabilities: ["*"],
  } as unknown as AdminSession;
  adminApi.getAdminSession.mockResolvedValue(session);
  adminApi.getAdminOverview.mockResolvedValue({ counts: { pages: 0, menuItems: 0, publishedMenuItems: 0, mediaAssets: 0, pendingMediaReview: 0 } });
  adminApi.isLocalDevelopmentBrowser.mockReturnValue(true);
  render(<AdminApp />);

  await screen.findByRole("heading", { name: "วันนี้ในพื้นที่จัดการ" });
  expect(screen.queryByRole("button", { name: "Staff Orders" })).toBeNull();
});
