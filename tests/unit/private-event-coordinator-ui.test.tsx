// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSession, PrivateEvent } from "../../packages/contracts/src";

const api = vi.hoisted(() => ({
  approvePrivateEventPreorders: vi.fn(), createPrivateEventDeposit: vi.fn(), convertPrivateEventPreorders: vi.fn(),
  createPrivateEventDepositPolicyDraft: vi.fn(), createPrivateEvent: vi.fn(), draftPrivateEventPreorders: vi.fn(),
  getPrivateEventPreorders: vi.fn(), getPrivateEventDeposits: vi.fn(), getPrivateEventDepositPolicy: vi.fn(),
  getPrivateEvents: vi.fn(), getPrivateEventCoordinators: vi.fn(), assignPrivateEventCoordinator: vi.fn(),
  transitionPrivateEventDepositPolicy: vi.fn(), verifyPrivateEventDepositPolicy: vi.fn(),
  verifyPrivateEventDeposit: vi.fn(), rejectPrivateEventDeposit: vi.fn(),
  getAdminMenu: vi.fn(), applyPrivateEventDeposit: vi.fn(), getStaffReservations: vi.fn(),
}));

vi.mock("../../src/client/private-events-api", () => api);
vi.mock("../../src/client/admin-api", () => ({ getAdminMenu: api.getAdminMenu }));
vi.mock("../../src/client/billing-api", () => ({ applyPrivateEventDeposit: api.applyPrivateEventDeposit }));
vi.mock("../../src/client/staff-reservation-api", () => ({ getStaffReservations: api.getStaffReservations }));

import { PrivateEventManagement } from "../../apps/admin/src/PrivateEventManagement";

const id = "00000000-0000-4000-8000-000000000501";
const secondId = "00000000-0000-4000-8000-000000000503";
const timestamp = "2026-12-04T10:00:00.000Z";
const event: PrivateEvent = {
  id, reservationId: "00000000-0000-4000-8000-000000000502", eventLabel: "Synthetic gathering",
  status: "scheduled", revision: 1, businessDate: "2026-12-04", requestedTimeLocal: "18:00", partySize: 4,
  zoneId: "S", coordinatorUserId: null, coordinatorDisplayName: null, diningSessionId: null,
  preorderStatus: "none", preorderRevision: 0, preorderOrderId: null, preorderOrderTotalSatang: null,
  preorderReviewReason: null, depositPolicyRevision: null, depositPolicy: { mode: "unconfigured" },
  depositPolicyStatus: "unconfigured", synthetic: true, createdAt: timestamp, updatedAt: timestamp,
};
const session = {
  user: { id: "manager-1", email: "manager@example.test", displayName: "Synthetic Manager", role: "manager" },
  csrfToken: "synthetic-csrf", capabilities: ["reservations:read", "reservations:write"],
} as unknown as AdminSession;

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset();
  api.getPrivateEvents.mockResolvedValue({ events: [event], synthetic: true });
  api.getPrivateEventCoordinators.mockResolvedValue({ coordinators: [{ id: "manager-1", displayName: "Synthetic Manager" }], synthetic: true });
  api.getPrivateEventDepositPolicy.mockResolvedValue({ current: null, latest: null, latestRevision: 0 });
  api.getPrivateEventPreorders.mockResolvedValue({ event, items: [], conversionStatus: "not_ready", synthetic: true });
  api.getPrivateEventDeposits.mockResolvedValue({ privateEventId: id, deposits: [], synthetic: true });
  api.getAdminMenu.mockResolvedValue({ items: [] });
  api.getStaffReservations.mockResolvedValue({ items: [] });
  api.assignPrivateEventCoordinator.mockResolvedValue({ ...event, revision: 2, coordinatorUserId: "manager-1", coordinatorDisplayName: "Synthetic Manager" });
});
afterEach(cleanup);

describe("private event coordinator UI", () => {
  it("shows only manager display names and saves the current event revision", async () => {
    const { container } = render(<PrivateEventManagement session={session} />);
    fireEvent.click(await screen.findByRole("button", { name: /Synthetic gathering/ }));

    const assignment = await screen.findByLabelText("ผู้จัดการผู้ประสานงาน");
    expect(assignment.textContent).toContain("Synthetic Manager");
    expect(container.textContent).not.toContain("manager@example.test");

    fireEvent.change(assignment, { target: { value: "manager-1" } });
    fireEvent.click(screen.getByRole("button", { name: "บันทึกผู้ประสานงาน" }));
    await waitFor(() => expect(api.assignPrivateEventCoordinator).toHaveBeenCalledWith(id,
      { expectedRevision: 1, coordinatorUserId: "manager-1" }, session));
    expect(await screen.findByText("มอบหมายผู้ประสานงาน Synthetic Manager แล้ว")).toBeTruthy();
  });

  it("prevents switching event while coordinator assignment is saving", async () => {
    let finishAssignment!: (value: PrivateEvent) => void;
    api.getPrivateEvents.mockResolvedValue({ events: [event, { ...event, id: secondId, eventLabel: "Another gathering" }], synthetic: true });
    api.assignPrivateEventCoordinator.mockReturnValue(new Promise((resolve) => { finishAssignment = resolve; }));

    render(<PrivateEventManagement session={session} />);
    fireEvent.click(await screen.findByRole("button", { name: /Synthetic gathering/ }));
    fireEvent.change(await screen.findByLabelText("ผู้จัดการผู้ประสานงาน"), { target: { value: "manager-1" } });
    fireEvent.click(screen.getByRole("button", { name: "บันทึกผู้ประสานงาน" }));

    const otherEvent = await screen.findByRole("button", { name: /Another gathering/ });
    await waitFor(() => expect((otherEvent as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(otherEvent);
    finishAssignment({ ...event, revision: 2, coordinatorUserId: "manager-1", coordinatorDisplayName: "Synthetic Manager" });

    expect(await screen.findByRole("heading", { name: "Synthetic gathering" })).toBeTruthy();
  });
});
