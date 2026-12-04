// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";

const clients = vi.hoisted(() => ({
  getProtectedStaffDiningSessions: vi.fn(),
  submitProtectedStaffDiningOrder: vi.fn(),
  fetchAllPublicMenu: vi.fn(),
}));

vi.mock("../../src/client/zone-layout-api", () => clients);
vi.mock("../../src/client/public-api", () => ({ fetchAllPublicMenu: clients.fetchAllPublicMenu }));

import { ProtectedStaffOrderManagement } from "../../apps/admin/src/ZoneManagement";

const receptionist = {
  user: { id: "receptionist-1", email: "staff@example.test", displayName: "Receptionist", role: "staff" },
  csrfToken: "staff-csrf-token-12345678901234567890", capabilities: ["dining:write"],
} as unknown as AdminSession;

const menuItem = {
  id: "actual-item", slug: "actual-meal", categoryId: "actual-food", name: "เมนูจริง", description: "",
  allergenNote: null, priceSatang: 12_345, optionChoices: [{ id: "extra-side", name: "เครื่องเคียง", addPriceSatang: 250 }],
  currency: "THB" as const, orderable: true, available: true, soldOut: false, imageId: null, synthetic: false, revision: 3,
};

beforeEach(() => {
  for (const mock of Object.values(clients)) mock.mockReset();
  clients.getProtectedStaffDiningSessions.mockResolvedValue({ synthetic: false, sessions: [
    { id: "actual-session", partySize: 2, openedAt: "2026-12-03T11:00:00.000Z", revision: 1,
      tables: [{ displayId: "ACT-001", zoneName: "ทดสอบ" }] },
  ] });
  clients.fetchAllPublicMenu.mockResolvedValue({ syntheticContent: false, items: [menuItem] });
});

afterEach(cleanup);

describe("protected staff order entry", () => {
  it("submits only a server-listed actual session with published actual menu data", async () => {
    clients.submitProtectedStaffDiningOrder.mockResolvedValue({
      id: "e16a06ec-38f9-4cf0-930b-974d4abce237", status: "submitted", lineCount: 1,
      totalSatang: 25_190, currency: "THB", synthetic: false,
    });
    render(<ProtectedStaffOrderManagement session={receptionist} />);

    expect(await screen.findByRole("heading", { name: "บันทึกคำสั่งจากพนักงาน" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "เพิ่มรายการ" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "จำนวน" }), { target: { value: "2" } });
    fireEvent.click(screen.getByLabelText(/เครื่องเคียง/));
    fireEvent.change(screen.getByLabelText("หมายเหตุการทำอาหาร"), { target: { value: "ไม่เผ็ด" } });
    fireEvent.click(screen.getByLabelText(/ใส่ห่อกลับบ้าน/));
    fireEvent.click(screen.getByRole("button", { name: "ส่งคำสั่งไปยังครัวและเครื่องดื่ม" }));

    await waitFor(() => expect(clients.submitProtectedStaffDiningOrder).toHaveBeenCalledWith("actual-session", {
      locale: "th-TH", items: [{ itemId: "actual-item", quantity: 2, specialInstructions: "ไม่เผ็ด", takeaway: true, optionChoiceIds: ["extra-side"] }],
    }, receptionist.csrfToken, expect.any(String)));
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(clients.getProtectedStaffDiningSessions).toHaveBeenCalledTimes(1);
    expect(clients.fetchAllPublicMenu).toHaveBeenCalledWith("th-TH");
  });

  it("fails closed when published menu data contains synthetic records", async () => {
    clients.fetchAllPublicMenu.mockResolvedValue({ syntheticContent: true, items: [{ ...menuItem, synthetic: true }] });
    render(<ProtectedStaffOrderManagement session={receptionist} />);

    expect((await screen.findByRole("alert")).textContent).toContain("เมนูมีข้อมูล synthetic ปะปน");
    expect(screen.queryByRole("button", { name: "ส่งคำสั่งไปยังครัวและเครื่องดื่ม" })).toBeNull();
    expect(clients.submitProtectedStaffDiningOrder).not.toHaveBeenCalled();
  });

  it("keeps an oversized Thai-note basket editable before submitting", async () => {
    const menuItems = Array.from({ length: 20 }, (_, index) => ({
      ...menuItem, id: `actual-item-${index}`, slug: `actual-meal-${index}`, name: `เมนู ${index}`,
    }));
    clients.fetchAllPublicMenu.mockResolvedValue({ syntheticContent: false, items: menuItems });
    render(<ProtectedStaffOrderManagement session={receptionist} />);

    const menu = await screen.findByRole("combobox", { name: "เมนูที่เผยแพร่" });
    const note = "ก".repeat(300);
    for (const [index, item] of menuItems.entries()) {
      if (index > 0) fireEvent.change(menu, { target: { value: item.id } });
      fireEvent.click(screen.getByRole("button", { name: "เพิ่มรายการ" }));
      fireEvent.change(screen.getAllByLabelText("หมายเหตุการทำอาหาร")[index], { target: { value: note } });
    }
    fireEvent.click(screen.getByRole("button", { name: "ส่งคำสั่งไปยังครัวและเครื่องดื่ม" }));

    expect((await screen.findByRole("alert")).textContent).toContain("ย่อหมายเหตุ");
    expect(clients.submitProtectedStaffDiningOrder).not.toHaveBeenCalled();
    expect(screen.getAllByLabelText("หมายเหตุการทำอาหาร").every((input) => !(input as HTMLInputElement).disabled)).toBe(true);
  });

  it("does not fall back to local synthetic sessions when protected actual access fails", async () => {
    clients.getProtectedStaffDiningSessions.mockRejectedValue(new Error("Protected operation is disabled."));
    render(<ProtectedStaffOrderManagement session={receptionist} />);

    expect((await screen.findByRole("alert")).textContent).toContain("Protected operation is disabled.");
    expect(clients.submitProtectedStaffDiningOrder).not.toHaveBeenCalled();
  });

  it("unlocks corrections after a definitive 422 while keeping ambiguous retries frozen", async () => {
    clients.submitProtectedStaffDiningOrder.mockRejectedValueOnce(Object.assign(new Error("เมนูหมดแล้ว"), { status: 422 }));
    render(<ProtectedStaffOrderManagement session={receptionist} />);
    fireEvent.click(await screen.findByRole("button", { name: "เพิ่มรายการ" }));
    fireEvent.click(screen.getByRole("button", { name: "ส่งคำสั่งไปยังครัวและเครื่องดื่ม" }));

    expect((await screen.findByRole("alert")).textContent).toContain("เมนูหมดแล้ว");
    expect((screen.getByRole("spinbutton", { name: "จำนวน" }) as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "เพิ่มรายการ" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "ส่งคำสั่งไปยังครัวและเครื่องดื่ม" }) as HTMLButtonElement).disabled).toBe(false);

    cleanup();
    clients.submitProtectedStaffDiningOrder.mockClear();
    clients.submitProtectedStaffDiningOrder.mockRejectedValueOnce(Object.assign(new Error("คำสั่งใหญ่เกินไป"), { status: 413 }));
    render(<ProtectedStaffOrderManagement session={receptionist} />);
    fireEvent.click(await screen.findByRole("button", { name: "เพิ่มรายการ" }));
    fireEvent.click(screen.getByRole("button", { name: "ส่งคำสั่งไปยังครัวและเครื่องดื่ม" }));
    expect((await screen.findByRole("alert")).textContent).toContain("ใหญ่เกินไป");
    expect((screen.getByRole("spinbutton", { name: "จำนวน" }) as HTMLInputElement).disabled).toBe(false);

    cleanup();
    clients.submitProtectedStaffDiningOrder.mockClear();
    clients.submitProtectedStaffDiningOrder.mockRejectedValueOnce(new Error("network timeout"));
    render(<ProtectedStaffOrderManagement session={receptionist} />);
    fireEvent.click(await screen.findByRole("button", { name: "เพิ่มรายการ" }));
    fireEvent.click(screen.getByRole("button", { name: "ส่งคำสั่งไปยังครัวและเครื่องดื่ม" }));
    expect((await screen.findByRole("alert")).textContent).toContain("network timeout");
    expect(screen.getByRole("spinbutton", { name: "จำนวน" }).matches(":disabled")).toBe(true);
    expect((screen.getByRole("button", { name: "ลองส่งคำสั่งเดิมอีกครั้ง" }) as HTMLButtonElement).disabled).toBe(false);
    clients.submitProtectedStaffDiningOrder.mockResolvedValueOnce({
      id: "e16a06ec-38f9-4cf0-930b-974d4abce237", status: "submitted", lineCount: 1,
      totalSatang: 12_345, currency: "THB", synthetic: false,
    });
    fireEvent.click(screen.getByRole("button", { name: "ลองส่งคำสั่งเดิมอีกครั้ง" }));
    await waitFor(() => expect(clients.submitProtectedStaffDiningOrder).toHaveBeenCalledTimes(2));
    expect(clients.submitProtectedStaffDiningOrder.mock.calls[1]).toEqual(clients.submitProtectedStaffDiningOrder.mock.calls[0]);
  });
});
