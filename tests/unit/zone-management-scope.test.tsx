// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://staging-nonna.admin.workers.dev"}
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";

const api = vi.hoisted(() => ({
  getZoneLayoutForCurrentSession: vi.fn(), getZoneLayoutInScope: vi.fn(),
  createZone: vi.fn(), createDiningTable: vi.fn(), createTableCompatibility: vi.fn(),
  editDiningTable: vi.fn(), editTableCompatibility: vi.fn(), editZone: vi.fn(),
}));

vi.mock("../../src/client/zone-layout-api", () => api);

import { ZoneManagement } from "../../apps/admin/src/ZoneManagement";

const owner = {
  user: { id: "owner-1", email: "owner@example.test", displayName: "Owner", role: "owner" },
  csrfToken: "owner-csrf-token", capabilities: ["*"],
} as unknown as AdminSession;

const emptyLayout = { zones: [], compatibility: [] };

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset();
  api.getZoneLayoutInScope.mockResolvedValue(emptyLayout);
  api.createZone.mockResolvedValue({});
});
afterEach(cleanup);

describe("zone management scope", () => {
  it("keeps the local default synthetic editor unchanged", async () => {
    api.getZoneLayoutForCurrentSession.mockResolvedValue({ scope: "synthetic", layout: emptyLayout });
    render(<ZoneManagement session={owner} />);

    expect(await screen.findByText((_, element) => Boolean(element?.classList.contains("admin-kicker")
      && element.textContent?.includes("พื้นที่ตัวอย่างในเครื่อง")))).toBeTruthy();
    expect(screen.getByRole("button", { name: "เพิ่มโซนตัวอย่าง" })).toBeTruthy();
    expect(screen.getByLabelText("ขีดจำกัดความจุสำหรับการจอง")).toHaveProperty("value", "4");
  });

  it("uses protected actual writes only after the API returns the protected actual scope", async () => {
    api.getZoneLayoutForCurrentSession.mockResolvedValue({ scope: "protected_actual", layout: emptyLayout });
    render(<ZoneManagement session={owner} />);

    expect(await screen.findByText((_, element) => Boolean(element?.classList.contains("admin-kicker")
      && element.textContent?.includes("พื้นที่กำหนดค่าที่ได้รับการป้องกัน")))).toBeTruthy();
    expect(screen.getByText((_, element) => Boolean(element?.tagName === "P"
      && element.textContent?.includes("การสั่งงานร้านยังไม่เปิดใช้งานจากหน้านี้")))).toBeTruthy();
    expect(screen.getByRole("button", { name: "เพิ่มโซน" })).toBeTruthy();
    expect(screen.getByLabelText("ขีดจำกัดความจุสำหรับการจอง")).toHaveProperty("value", "");

    fireEvent.change(screen.getByLabelText("รหัสโซน"), { target: { value: "A" } });
    fireEvent.change(screen.getByLabelText("ชื่อภาษาไทย"), { target: { value: "โซนจริง" } });
    fireEvent.change(screen.getByLabelText("ชื่อภาษาอังกฤษ"), { target: { value: "Actual zone" } });
    fireEvent.change(screen.getByLabelText("ขีดจำกัดความจุสำหรับการจอง"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "เพิ่มโซน" }));

    await waitFor(() => expect(api.createZone).toHaveBeenCalledWith({ prefix: "A", nameTh: "โซนจริง", nameEn: "Actual zone", capacity: 20 }, "owner-csrf-token", "protected_actual"));
    expect(api.getZoneLayoutInScope).toHaveBeenCalledWith("protected_actual");
  });

  it("keeps the editor unavailable when neither protected actual nor local synthetic scope resolves", async () => {
    api.getZoneLayoutForCurrentSession.mockRejectedValue(new Error("Access denied"));
    render(<ZoneManagement session={owner} />);

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "เพิ่มโซน" })).toBeNull();
    expect(screen.queryByRole("button", { name: "เพิ่มโซนตัวอย่าง" })).toBeNull();
  });

  it("keeps actual QR export pending on the staging workers.dev origin", async () => {
    api.getZoneLayoutForCurrentSession.mockResolvedValue({ scope: "protected_actual", layout: {
      zones: [{ id: "zone-1", prefix: "A", nameTh: "โซน", nameEn: "Zone", capacity: 8, active: true, revision: 1,
        synthetic: false, tables: [{ id: "table-1", zoneId: "zone-1", tableNumber: 1, displayId: "A-1", capacity: 4,
          layoutX: 50, layoutY: 50, qrLocator: "b".repeat(48), status: "available", revision: 1, synthetic: false }] }],
      compatibility: [],
    } });
    render(<ZoneManagement session={owner} />);

    expect(window.location.hostname).toBe("staging-nonna.admin.workers.dev");
    expect(await screen.findByText(/QR export pending/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "แสดง QR A-1" })).toBeNull();
    expect(screen.queryByRole("img", { name: "QR สั่งอาหารสำหรับโต๊ะ A-1" })).toBeNull();
    expect(screen.queryByRole("link", { name: "ดาวน์โหลด PNG" })).toBeNull();
  });

  it("keeps synthetic QR preview unavailable on a remote origin", async () => {
    api.getZoneLayoutForCurrentSession.mockResolvedValue({ scope: "synthetic", layout: {
      zones: [{ id: "zone-1", prefix: "S", nameTh: "โซนตัวอย่าง", nameEn: "Synthetic zone", capacity: 8, active: true, revision: 1,
        synthetic: true, tables: [{ id: "table-1", zoneId: "zone-1", tableNumber: 1, displayId: "S-1", capacity: 4,
          layoutX: 50, layoutY: 50, qrLocator: "c".repeat(48), status: "available", revision: 1, synthetic: true }] }],
      compatibility: [],
    } });
    render(<ZoneManagement session={owner} />);

    expect(window.location.hostname).toBe("staging-nonna.admin.workers.dev");
    expect(await screen.findByText(/QR ตัวอย่างแสดงได้เฉพาะในเครื่อง loopback/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "แสดง QR S-1" })).toBeNull();
    expect(screen.queryByRole("img", { name: "QR สั่งอาหารสำหรับโต๊ะ S-1" })).toBeNull();
    expect(screen.queryByRole("link", { name: "ดาวน์โหลด PNG" })).toBeNull();
  });
});
