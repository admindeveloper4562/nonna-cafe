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
const testDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date("2026-12-03T12:00:00.000Z"));
const testReference = `NNA-${testDate.replaceAll("-", "")}-0001`;
const testUpdatedAt = new Date(`${testDate}T12:00:00+07:00`).toISOString();
const actualList = { synthetic: false, businessDate: testDate, zones: [
  { id: "actual-zone", nameTh: "ห้องอาหาร", nameEn: "Dining", synthetic: false as const },
], items: [{
  id: reservationId, reference: testReference, locale: "en", businessDate: testDate,
  requestedTimeLocal: "19:00", partySize: 2, status: "confirmed", updatedAt: testUpdatedAt,
  revision: 2, zoneId: "actual-zone", zoneNameTh: "ห้องอาหาร", zoneNameEn: "Dining", createdAt: testUpdatedAt, synthetic: false,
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
    zoneId: "actual-zone", updatedAt: testUpdatedAt, diningSessionId: "00000000-0000-4000-8000-000000000601", tableCount: 1 });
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

    await waitFor(() => expect(api.getStaffReservationsInScope).toHaveBeenCalledWith(
      "protected_actual", testDate, "arrived", undefined,
    ));
    expect(screen.getByLabelText("สถานะ")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("สถานะ")).toHaveProperty("value", "arrived");
    expect(screen.queryByText("กำลังโหลดรายการ…")).toBeNull();
  });

  it("reloads a synthetic history status filter and locks the fixed pending tab filter", async () => {
    const syntheticReservation = { ...actualList.items[0], status: "arrived", synthetic: true };
    api.getStaffReservationsForCurrentSession.mockResolvedValue({ scope: "synthetic", result: {
      synthetic: true, businessDate: testDate, items: [syntheticReservation],
    } });
    api.getReservationConfiguration.mockResolvedValue({ zones: [] });
    api.getStaffReservationsInScope.mockImplementation(async (_scope, date, status) => ({
      synthetic: true, businessDate: date, items: status && status !== syntheticReservation.status ? [] : [syntheticReservation],
    }));
    render(<ReservationManagement session={owner} />);

    expect(await screen.findByText(`ข้อมูลสังเคราะห์ · ${testDate}`)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "ประวัติ" }));
    const status = screen.getByLabelText("สถานะ");
    expect(status).toHaveProperty("disabled", false);
    fireEvent.change(status, { target: { value: "arrived" } });
    await waitFor(() => expect(api.getStaffReservationsInScope).toHaveBeenCalledWith(
      "synthetic", testDate, "arrived", undefined,
    ));
    await waitFor(() => expect(screen.queryByText("กำลังโหลดรายการ…")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "รออนุมัติ" }));
    expect(screen.getByLabelText("สถานะ")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("สถานะ")).toHaveProperty("value", "pending");
    await waitFor(() => expect(api.getStaffReservationsInScope).toHaveBeenCalledWith(
      "synthetic", testDate, "pending", undefined,
    ));
    await waitFor(() => expect(screen.queryByText("กำลังโหลดรายการ…")).toBeNull());
  });

  it("uses the protected actual arrival workflow without loading synthetic configuration or actions", async () => {
    render(<ReservationManagement session={owner} />);

    expect(await screen.findByText(`ข้อมูลจริงที่ได้รับการป้องกัน · ${testDate}`)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "ความจุและนโยบาย" })).toBeNull();
    expect(screen.queryByRole("button", { name: "การแจ้งเตือน" })).toBeNull();
    expect(api.getReservationConfiguration).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`19:00.*${testReference}`) }));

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
