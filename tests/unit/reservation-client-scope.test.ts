import { afterEach, describe, expect, it, vi } from "vitest";
import { getStaffReservationsForCurrentSession, getStaffReservationsInScope, arriveProtectedReservation } from "../../src/client/staff-reservation-api";

afterEach(() => vi.unstubAllGlobals());

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("reservation client scope selection", () => {
  it("selects actual mode only after validating the explicit protected marker", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ synthetic: false, businessDate: "2026-12-03", zones: [], items: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getStaffReservationsForCurrentSession("2026-12-03");

    expect(result).toEqual({ scope: "protected_actual", result: { synthetic: false, businessDate: "2026-12-03", zones: [], items: [] } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/staff/protected/reservations?date=2026-12-03");
  });

  it("falls back to the local synthetic list only when the protected route returns 404", async () => {
    const synthetic = { businessDate: "2026-12-03", items: [] };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ code: "NOT_FOUND", message: "Unavailable", requestId: "request-1" }, 404))
      .mockResolvedValueOnce(json(synthetic));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getStaffReservationsForCurrentSession("2026-12-03");

    expect(result).toEqual({ scope: "synthetic", result: synthetic });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual([
      "/api/v1/staff/protected/reservations?date=2026-12-03",
      "/api/v1/staff/reservations?date=2026-12-03",
    ]);
  });

  it("does not fall back after authorization errors or responses without the actual marker", async () => {
    const forbidden = vi.fn().mockResolvedValue(json({ code: "FORBIDDEN", message: "Forbidden", requestId: "request-1" }, 403));
    vi.stubGlobal("fetch", forbidden);
    await expect(getStaffReservationsForCurrentSession("2026-12-03")).rejects.toThrow("Forbidden");
    expect(forbidden).toHaveBeenCalledTimes(1);

    const unmarked = vi.fn().mockResolvedValue(json({ businessDate: "2026-12-03", items: [] }));
    vi.stubGlobal("fetch", unmarked);
    await expect(getStaffReservationsForCurrentSession("2026-12-03")).rejects.toThrow();
    expect(unmarked).toHaveBeenCalledTimes(1);
  });

  it("sends actual arrival only to its protected mutation route", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ synthetic: false, id: "00000000-0000-4000-8000-000000000501",
      status: "arrived", revision: 3, zoneId: "zone-1", updatedAt: "2026-12-03T12:00:00.000Z",
      diningSessionId: "00000000-0000-4000-8000-000000000601", tableCount: 1 }));
    vi.stubGlobal("fetch", fetchMock);

    await arriveProtectedReservation("00000000-0000-4000-8000-000000000501", {
      expectedRevision: 2, tableIds: ["table-1"],
    }, "csrf-token");

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/staff/protected/reservations/00000000-0000-4000-8000-000000000501/arrive");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: "POST", credentials: "same-origin",
      headers: { "X-CSRF-Token": "csrf-token" }, body: JSON.stringify({ expectedRevision: 2, tableIds: ["table-1"] }) });
  });

  it("sends the effective actual status and zone filters to the protected list route", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ synthetic: false, businessDate: "2026-12-03", zones: [], items: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await getStaffReservationsInScope("protected_actual", "2026-12-03", "arrived", "actual-zone");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/staff/protected/reservations?date=2026-12-03&status=arrived&zoneId=actual-zone",
    );
  });
});
