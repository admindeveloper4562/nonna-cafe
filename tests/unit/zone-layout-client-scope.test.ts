import { afterEach, describe, expect, it, vi } from "vitest";
import { createZone, getZoneLayoutForCurrentSession } from "../../src/client/zone-layout-api";

afterEach(() => vi.unstubAllGlobals());

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("zone layout session scope selection", () => {
  it("selects actual only after validating the explicit protected marker", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ synthetic: false, zones: [], compatibility: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getZoneLayoutForCurrentSession();

    expect(result).toEqual({ scope: "protected_actual", layout: { synthetic: false, zones: [], compatibility: [] } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/admin/protected/zones");
  });

  it("uses the local synthetic route only after a protected-route 404", async () => {
    const synthetic = { zones: [{ id: "zone-1", prefix: "A", nameTh: "ห้อง", nameEn: "Room", capacity: 4,
      active: true, revision: 1, synthetic: true, tables: [] }], compatibility: [] };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ code: "NOT_FOUND", message: "Unavailable", requestId: "request-1" }, 404))
      .mockResolvedValueOnce(json(synthetic));
    vi.stubGlobal("fetch", fetchMock);

    const result = await getZoneLayoutForCurrentSession();

    expect(result).toEqual({ scope: "synthetic", layout: synthetic });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/admin/protected/zones");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/v1/admin/zones");
  });

  it("does not fall back to synthetic after an authorization error or an unmarked response", async () => {
    const forbidden = vi.fn().mockResolvedValue(json({ code: "FORBIDDEN", message: "Forbidden", requestId: "request-1" }, 403));
    vi.stubGlobal("fetch", forbidden);
    await expect(getZoneLayoutForCurrentSession()).rejects.toThrow("Forbidden");
    expect(forbidden).toHaveBeenCalledTimes(1);

    const unmarked = vi.fn().mockResolvedValue(json({ zones: [], compatibility: [] }));
    vi.stubGlobal("fetch", unmarked);
    await expect(getZoneLayoutForCurrentSession()).rejects.toThrow("could not be verified");
    expect(unmarked).toHaveBeenCalledTimes(1);
  });

  it("rejects synthetic rows even if a protected response claims an actual scope", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ synthetic: false, zones: [{ id: "zone-1", prefix: "A", nameTh: "Room",
      nameEn: "Room", capacity: 4, active: true, revision: 1, synthetic: true, tables: [] }], compatibility: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getZoneLayoutForCurrentSession()).rejects.toThrow("unexpected synthetic record");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends actual-layout mutations only to the protected route family", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ id: "zone-1", prefix: "A", nameTh: "ห้อง", nameEn: "Room",
      capacity: 12, active: true, revision: 1, synthetic: false, tables: [] }, 201));
    vi.stubGlobal("fetch", fetchMock);

    await createZone({ prefix: "A", nameTh: "ห้อง", nameEn: "Room", capacity: 12 }, "csrf-token", "protected_actual");

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/admin/protected/zones");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: "POST", credentials: "same-origin" });
  });
});
