// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://staging-nonna.example.test"}
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";

const api = vi.hoisted(() => ({
  getReservationConfiguration: vi.fn(), getStaffReservationsForCurrentSession: vi.fn(), getStaffReservationsInScope: vi.fn(),
  getStaffReservationInScope: vi.fn(), getReservationArrivalOptionsInScope: vi.fn(), arriveProtectedReservation: vi.fn(),
  updateStaffReservation: vi.fn(), draftReservationPolicy: vi.fn(), transitionReservationPolicy: vi.fn(), updateReservationZone: vi.fn(),
  createReservationWindow: vi.fn(), updateReservationWindow: vi.fn(), createReservationBlackout: vi.fn(), updateReservationBlackout: vi.fn(),
}));

vi.mock("../../src/client/staff-reservation-api", () => api);
vi.mock("../../src/client/operations-api", () => ({
  getNotificationQueue: vi.fn(), getRmsNotificationQueue: vi.fn(), deliverRmsNotification: vi.fn(),
  processRmsNotification: vi.fn(), processSyntheticNotifications: vi.fn(), retrySyntheticNotification: vi.fn(),
  sendReservationEmail: vi.fn(),
}));

import { ReservationManagement } from "../../apps/admin/src/ReservationManagement";

const owner = {
  user: { id: "owner-1", email: "owner@example.test", displayName: "Owner", role: "owner" },
  csrfToken: "owner-csrf-token", capabilities: ["*"],
} as unknown as AdminSession;
const reservationId = "00000000-0000-4000-8000-000000000501";
const actualList = { synthetic: false, businessDate: "2026-12-03", zones: [
  { id: "actual-zone", nameTh: "ห้องอาหาร", nameEn: "Dining", synthetic: false as const },
], items: [{
  id: reservationId, reference: "NNA-20261203-0001", locale: "en", businessDate: "2026-12-03",
  requestedTimeLocal: "19:00", partySize: 2, status: "confirmed", updatedAt: "2026-12-03T12:00:00.000Z",
  revision: 2, zoneId: "actual-zone", zoneNameTh: "ห้องอาหาร", zoneNameEn: "Dining", createdAt: "2026-12-03T12:00:00.000Z", synthetic: false,
}] };
const record = { ...actualList.items[0]!, guestName: "Guest", contactType: "phone", contactValue: "+66812345678", specialRequest: null };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T12:00:00.000Z"));
  for (const mock of Object.values(api)) mock.mockReset();
  api.getStaffReservationsForCurrentSession.mockResolvedValue({ scope: "protected_actual", result: actualList });
  api.getStaffReservationsInScope.mockResolvedValue(actualList);
  api.getStaffReservationInScope.mockResolvedValue(record);
  api.getReservationArrivalOptionsInScope.mockResolvedValue({ synthetic: false, zoneId: "actual-zone", partySize: 2,
    tables: [{ id: "actual-table", displayId: "DINING-1", capacity: 4 }], compatiblePairs: [], assignedTableIds: [] });
  api.arriveProtectedReservation.mockResolvedValue({ synthetic: false, id: reservationId, status: "arrived", revision: 3,
    zoneId: "actual-zone", updatedAt: "2026-12-03T12:01:00.000Z", diningSessionId: "00000000-0000-4000-8000-000000000601", tableCount: 1 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("reservation management execution scope", () => {
  it("loads authorized actual zones and requests arrived history from the server", async () => {
    render(<ReservationManagement session={owner} />);

    expect(await screen.findByRole("option", { name: "ห้องอาหาร" })).toBeTruthy();
    expect(api.getReservationConfiguration).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "มาถึงแล้ว" }));

    await waitFor(() => expect(api.getStaffReservationsInScope).toHaveBeenLastCalledWith(
      "protected_actual", "2026-12-03", "arrived", undefined,
    ));
    expect(screen.getByLabelText("สถานะ")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("สถานะ")).toHaveProperty("value", "arrived");
    expect(screen.queryByText("กำลังโหลดรายการ…")).toBeNull();
  });

  it("reloads a synthetic history status filter and locks the fixed pending tab filter", async () => {
    const syntheticReservation = { ...actualList.items[0], status: "arrived", synthetic: true };
    api.getStaffReservationsForCurrentSession.mockResolvedValue({ scope: "synthetic", result: {
      synthetic: true, businessDate: "2026-12-03", items: [syntheticReservation],
    } });
    api.getReservationConfiguration.mockResolvedValue({ zones: [] });
    api.getStaffReservationsInScope.mockImplementation(async (_scope, date, status) => ({
      synthetic: true, businessDate: date, items: status && status !== syntheticReservation.status ? [] : [syntheticReservation],
    }));
    render(<ReservationManagement session={owner} />);

    expect(await screen.findByText("ข้อมูลสังเคราะห์ · 2026-12-03")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "ประวัติ" }));
    const status = screen.getByLabelText("สถานะ");
    expect(status).toHaveProperty("disabled", false);
    fireEvent.change(status, { target: { value: "arrived" } });
    await waitFor(() => expect(api.getStaffReservationsInScope).toHaveBeenCalledWith(
      "synthetic", "2026-12-03", "arrived", undefined,
    ));
    await waitFor(() => expect(screen.queryByText("กำลังโหลดรายการ…")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "รออนุมัติ" }));
    expect(screen.getByLabelText("สถานะ")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("สถานะ")).toHaveProperty("value", "pending");
    await waitFor(() => expect(api.getStaffReservationsInScope).toHaveBeenCalledWith(
      "synthetic", "2026-12-03", "pending", undefined,
    ));
    await waitFor(() => expect(screen.queryByText("กำลังโหลดรายการ…")).toBeNull());
  });

  it("uses the protected actual arrival workflow without loading synthetic configuration or actions", async () => {
    render(<ReservationManagement session={owner} />);

    expect(await screen.findByText("ข้อมูลจริงที่ได้รับการป้องกัน · 2026-12-03")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "ความจุและนโยบาย" })).toBeNull();
    expect(screen.queryByRole("button", { name: "การแจ้งเตือน" })).toBeNull();
    expect(api.getReservationConfiguration).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /19:00.*NNA-20261203-0001/ }));

    expect(await screen.findByText("Guest")).toBeTruthy();
    const table = await screen.findByLabelText(/DINING-1/);
    fireEvent.click(table);
    const arrive = screen.getByRole("button", { name: "บันทึกแขกมาถึงและจัดโต๊ะ" });
    expect(arrive).toHaveProperty("disabled", false);
    fireEvent.click(arrive);

    await waitFor(() => expect(api.arriveProtectedReservation).toHaveBeenCalledWith(reservationId,
      { expectedRevision: 2, tableIds: ["actual-table"] }, owner.csrfToken));
    expect(api.updateStaffReservation).not.toHaveBeenCalled();
  });
});
