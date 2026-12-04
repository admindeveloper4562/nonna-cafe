// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost:5173/admin"}
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSession, OperationalEmergencyState } from "../../packages/contracts/src";

const api = vi.hoisted(() => ({ getOperationalEmergency: vi.fn(), setOperationalEmergency: vi.fn() }));
vi.mock("../../src/client/business-settings-api", () => api);

import { OperationalEmergencyControl } from "../../apps/admin/src/OperationalEmergencyControl";

const manager = {
  user: { id: "manager", email: "manager@example.test", displayName: "Manager", role: "manager" },
  csrfToken: "manager-csrf-token", capabilities: ["settings:read", "settings:write"],
} as unknown as AdminSession;
const suspendedState: OperationalEmergencyState = {
  configured: true, revision: 2, suspendedModules: ["reservations"], reasonCode: "operational_capacity",
  updatedAt: "2026-12-04T00:00:00.000Z",
};

beforeEach(() => {
  api.getOperationalEmergency.mockReset().mockResolvedValue(suspendedState);
  api.setOperationalEmergency.mockReset().mockResolvedValue({
    configured: true, revision: 3, suspendedModules: [], reasonCode: null, updatedAt: "2026-12-04T00:01:00.000Z",
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("local synthetic operational emergency controls", () => {
  it("allows a manager with settings write capability to resume suspended work", async () => {
    render(<OperationalEmergencyControl session={manager} />);

    const reservations = await screen.findByRole("checkbox", { name: /รับการจองใหม่/ });
    expect((reservations as HTMLInputElement).disabled).toBe(false);
    fireEvent.click(reservations);
    fireEvent.click(screen.getByRole("button", { name: "บันทึกสถานะการรับงาน" }));

    await waitFor(() => expect(api.setOperationalEmergency).toHaveBeenCalledWith(true, {
      expectedRevision: 2, suspendedModules: [], reasonCode: null,
    }, manager.csrfToken));
    expect(await screen.findByText("เปิดการรับงานใหม่แล้ว")).toBeTruthy();
  });
});
