// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";
import type { StaffServiceRequest } from "../../packages/contracts/src/service-requests";

const api = vi.hoisted(() => ({ list: vi.fn(), update: vi.fn(), requestBill: vi.fn() }));
vi.mock("../../src/client/service-requests-api", () => ({
  getStaffServiceRequests: api.list,
  updateStaffServiceRequest: api.update,
}));
vi.mock("../../src/client/billing-api", () => ({ requestBill: api.requestBill }));

import { ServiceRequestsDesk } from "../../apps/staff/src/ServiceRequestsDesk";

function request(id: string, type: StaffServiceRequest["type"], pricingState: StaffServiceRequest["pricingState"]): StaffServiceRequest {
  const timestamp = "2026-11-30T04:00:00.000Z";
  return {
    id, type, quantity: 1, status: "requested", revision: 1, pricingState,
    unitPriceSatang: null, totalSatang: null, createdAt: timestamp, updatedAt: timestamp,
    synthetic: true, sessionId: "session-synthetic", tableDisplay: "SR-1", zoneNames: "Synthetic zone",
    acknowledgedBy: null, acknowledgedAt: null, completedBy: null, completedAt: null,
    rejectedBy: null, rejectedAt: null, resolutionReason: null, billId: null,
  };
}

test("desk persists staff acknowledgement, completion, and reasoned rejection", async () => {
  const assistance = request("00000000-0000-4000-8000-000000000001", "assistance", "no_charge");
  const ice = request("00000000-0000-4000-8000-000000000002", "ice", "awaiting_policy");
  const records = new Map([[assistance.id, assistance], [ice.id, ice]]);
  api.list.mockImplementation(async () => ({ requests: [...records.values()].map((record) => ({ ...record })) }));
  api.update.mockImplementation(async (id: string, input: { action: string; reason?: string }) => {
    const record = records.get(id)!;
    record.status = input.action === "acknowledge" ? "acknowledged" : input.action === "complete" ? "completed" : "rejected";
    record.revision += 1;
    if (input.action === "reject") record.resolutionReason = input.reason ?? null;
    return { id, status: record.status, revision: record.revision, action: input.action, billReference: null, synthetic: true };
  });

  const session = { csrfToken: "synthetic-csrf", capabilities: ["service-requests:read"] } as unknown as AdminSession;
  render(<ServiceRequestsDesk session={session} />);
  const assistanceHeading = await screen.findByRole("heading", { name: "ขอความช่วยเหลือ" });
  const assistanceArticle = assistanceHeading.closest("article");
  if (!assistanceArticle) throw new Error("Assistance request card was not rendered.");
  await fireEvent.click(within(assistanceArticle).getByRole("button", { name: "รับทราบ" }));
  await waitFor(() => expect(within(assistanceArticle).getByText("รับทราบแล้ว")).toBeTruthy());
  await fireEvent.click(within(assistanceArticle).getByRole("button", { name: "ทำเครื่องหมายว่าเสร็จ" }));
  await waitFor(() => expect(within(assistanceArticle).getByText("เสร็จแล้ว")).toBeTruthy());

  const iceHeading = screen.getByRole("heading", { name: "ขอน้ำแข็ง" });
  const iceArticle = iceHeading.closest("article");
  if (!iceArticle) throw new Error("Ice request card was not rendered.");
  expect(within(iceArticle).getByText("รอยืนยันนโยบาย")).toBeTruthy();
  expect(within(iceArticle).queryByRole("button", { name: "ทำเครื่องหมายว่าเสร็จ" })).toBeNull();
  await fireEvent.click(within(iceArticle).getByRole("button", { name: "ปฏิเสธพร้อมเหตุผล" }));
  let reason = within(iceArticle).getByRole("textbox", { name: "เหตุผลที่ปฏิเสธ (จำเป็น)" });
  let submit = within(iceArticle).getByRole("button", { name: "ยืนยันการปฏิเสธ" });
  expect((submit as HTMLButtonElement).disabled).toBe(true);
  await fireEvent.change(reason, { target: { value: "   " } });
  expect((submit as HTMLButtonElement).disabled).toBe(true);
  await fireEvent.click(within(iceArticle).getByRole("button", { name: "ยกเลิก" }));
  expect(within(iceArticle).queryByRole("textbox", { name: "เหตุผลที่ปฏิเสธ (จำเป็น)" })).toBeNull();
  expect(api.update).toHaveBeenCalledTimes(2);

  await fireEvent.click(within(iceArticle).getByRole("button", { name: "ปฏิเสธพร้อมเหตุผล" }));
  reason = within(iceArticle).getByRole("textbox", { name: "เหตุผลที่ปฏิเสธ (จำเป็น)" });
  submit = within(iceArticle).getByRole("button", { name: "ยืนยันการปฏิเสธ" });
  expect((reason as HTMLTextAreaElement).value).toBe("");
  await fireEvent.change(reason, { target: { value: "นโยบายยังไม่ผ่านการอนุมัติ" } });
  await fireEvent.click(submit);
  await waitFor(() => expect(within(iceArticle).getByText("ปฏิเสธ")).toBeTruthy());

  expect(records.get(assistance.id)?.status).toBe("completed");
  expect(records.get(ice.id)).toMatchObject({ status: "rejected", resolutionReason: "นโยบายยังไม่ผ่านการอนุมัติ" });
  expect(api.update).toHaveBeenLastCalledWith(ice.id, expect.objectContaining({ action: "reject", reason: "นโยบายยังไม่ผ่านการอนุมัติ" }), "synthetic-csrf", expect.any(String));
});

beforeEach(() => {
  api.list.mockReset();
  api.update.mockReset();
  api.requestBill.mockReset();
  vi.restoreAllMocks();
});
