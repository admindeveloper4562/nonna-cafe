// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://staging-nonna.example.test"}
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";

const api = vi.hoisted(() => ({
  getQrOrderingSuspension: vi.fn(), setQrOrderingSuspension: vi.fn(),
  getProtectedQrOrderingSuspension: vi.fn(), setProtectedQrOrderingSuspension: vi.fn(),
}));
vi.mock("../../src/client/business-settings-api", () => api);

import { QrOrderingEmergencyControl } from "../../apps/admin/src/QrOrderingEmergencyControl";

const owner = {
  user: { id: "owner", email: "owner@example.test", displayName: "Owner", role: "owner" },
  csrfToken: "owner-csrf-token", capabilities: ["*"],
} as unknown as AdminSession;
const manager = {
  user: { id: "manager", email: "manager@example.test", displayName: "Manager", role: "manager" },
  csrfToken: "manager-csrf-token", capabilities: ["settings:read", "settings:write"],
} as unknown as AdminSession;

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("protected QR emergency control", () => {
  it("lets the owner explicitly initialize a missing actual setting through the protected API", async () => {
    api.getProtectedQrOrderingSuspension.mockResolvedValue({ configured: false, suspended: null, revision: 0 });
    api.setProtectedQrOrderingSuspension.mockResolvedValue({ configured: true, suspended: false, revision: 1 });
    render(<QrOrderingEmergencyControl session={owner} localDevelopment={false} />);

    fireEvent.click(await screen.findByRole("button", { name: "ตั้งค่าเริ่มต้นและอนุญาต QR" }));
    await waitFor(() => expect(api.setProtectedQrOrderingSuspension).toHaveBeenCalledWith(false, 0, owner.csrfToken));
    expect(await screen.findByText("บันทึกการตั้งค่าความปลอดภัย QR แล้ว")).toBeTruthy();
    expect(api.getQrOrderingSuspension).not.toHaveBeenCalled();
    expect(api.setQrOrderingSuspension).not.toHaveBeenCalled();
  });

  it("lets a manager suspend actual QR ordering and does not offer manager resume", async () => {
    api.getProtectedQrOrderingSuspension.mockResolvedValue({ configured: true, suspended: false, revision: 4 });
    api.setProtectedQrOrderingSuspension.mockResolvedValue({ configured: true, suspended: true, revision: 5 });
    render(<QrOrderingEmergencyControl session={manager} localDevelopment={false} />);

    fireEvent.click(await screen.findByRole("button", { name: "หยุด QR สำหรับแขกฉุกเฉิน" }));
    await waitFor(() => expect(api.setProtectedQrOrderingSuspension).toHaveBeenCalledWith(true, 4, manager.csrfToken));
    expect(await screen.findByText("หยุดอยู่ · revision 5")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "เปิด QR สำหรับแขกอีกครั้ง" })).toBeNull();
  });

  it("does not fall back to synthetic QR settings when protected loading fails", async () => {
    api.getProtectedQrOrderingSuspension.mockRejectedValue(new Error("protected feature is disabled"));
    render(<QrOrderingEmergencyControl session={owner} localDevelopment={false} />);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /QR/ })).toBeNull();
    expect(api.getQrOrderingSuspension).not.toHaveBeenCalled();
  });
});
