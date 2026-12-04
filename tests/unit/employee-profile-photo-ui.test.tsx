// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";
import { EmployeeManagement } from "../../apps/admin/src/EmployeeManagement";

const api = vi.hoisted(() => ({
  getAdminEmployees: vi.fn(), uploadAdminEmployeePhoto: vi.fn(),
  createAdminEmployee: vi.fn(), updateAdminEmployee: vi.fn(), getAdminEmployeeHistory: vi.fn(), disposeAdminEmployeePhoto: vi.fn(),
  releaseExpiredEmployeeId: vi.fn(), startEmployeePinSetup: vi.fn(),
}));
vi.mock("../../src/client/employees-api", () => api);
vi.mock("../../src/client/admin-api", () => api);

const employee = {
  id: "actual-employee", employeeId: "R001", classification: "R", fullName: "Configured receptionist", nickname: null,
  email: "employee@example.test", phone: null, position: "Reception", employmentStartedOn: null, internalNotes: null,
  employmentStatus: "active", userId: null, supervisorUserId: "manager-1", accessStatus: "not_provisioned",
  pinSetupStatus: "not_started", pinSetupExpiresAt: null, profilePhotoUploadedAt: "2026-12-03T00:00:00.000Z", revision: 1,
};
const manager = {
  user: { id: "manager-1", email: "manager@example.test", displayName: "Manager", role: "manager" },
  csrfToken: "manager-csrf", capabilities: ["employees:read", "employees:write"],
} as unknown as AdminSession;

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); });

it("lets an authorized protected manager replace an actual photo only when writes are enabled and consent is confirmed", async () => {
  api.getAdminEmployees.mockResolvedValue({ employees: [employee], synthetic: false, photoWriteEnabled: true });
  api.uploadAdminEmployeePhoto.mockResolvedValue({ contentType: "image/png", byteSize: 8, uploadedAt: "2026-12-03T00:01:00.000Z" });
  const { container } = render(<EmployeeManagement session={manager} />);

  expect(await screen.findByRole("heading", { name: "พนักงาน" })).toBeTruthy();
  fireEvent.click(screen.getByText(/R001 · Configured receptionist/));
  expect(screen.getByRole("img", { name: "รูปโปรไฟล์ Configured receptionist" }).getAttribute("src"))
    .toContain("/api/v1/admin/employees/actual-employee/photo");
  const consent = screen.getByRole("checkbox");
  const upload = screen.getByLabelText("รูปโปรไฟล์ส่วนตัว") as HTMLInputElement;
  expect(upload.disabled).toBe(true);
  fireEvent.click(consent);
  expect(upload.disabled).toBe(false);
  const file = new File([new Uint8Array([1, 2, 3])], "portrait.png", { type: "image/png" });
  fireEvent.change(upload, { target: { files: [file] } });

  await waitFor(() => expect(api.uploadAdminEmployeePhoto).toHaveBeenCalledWith("actual-employee", file, "manager-csrf"));
  expect(api.getAdminEmployees).toHaveBeenCalledTimes(2);
  expect(container.querySelector(".admin-employee-photo-history")).toBeNull();
});

it("offers manual employee-photo disposition only to the protected owner for eligible history", async () => {
  const owner = {
    user: { id: "owner-1", email: "owner@example.test", displayName: "Owner", role: "owner" },
    csrfToken: "owner-csrf", capabilities: ["*"],
  } as unknown as AdminSession;
  const history = {
    employeeId: "R001", photoDispositionEnabled: true, history: [], profilePhotos: [{ photoId: "eligible-photo",
      contentType: "image/png", byteSize: 64, uploadedAt: "2026-10-01T00:00:00.000Z", replacedAt: "2026-10-02T00:00:00.000Z",
      dispositionStatus: "retained", reasonCode: "photo_replaced_30_days", eligibilityAt: "2026-11-01T00:00:00.000Z",
      eligible: true, activeLegalHold: false, activeException: false }],
  };
  api.getAdminEmployees.mockResolvedValue({ employees: [employee], synthetic: false, photoWriteEnabled: false });
  api.getAdminEmployeeHistory.mockResolvedValue(history);
  api.disposeAdminEmployeePhoto.mockResolvedValue({ id: "eligible-photo", dispositionType: "employee_photo", status: "disposed" });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(<EmployeeManagement session={owner} />);

  fireEvent.click(await screen.findByText(/R001 · Configured receptionist/));
  fireEvent.click(screen.getByRole("button", { name: "ประวัติพนักงานและรูปภาพ" }));
  fireEvent.click(await screen.findByRole("button", { name: "ดำเนินการลบรูปที่เข้าเกณฑ์" }));

  await waitFor(() => expect(api.disposeAdminEmployeePhoto).toHaveBeenCalledWith(
    "eligible-photo", "2026-11-01T00:00:00.000Z", "owner-csrf",
  ));
  expect(window.confirm).toHaveBeenCalledTimes(1);
});

it("shows an owner retry action for a photo disposition left in progress", async () => {
  const owner = {
    user: { id: "owner-1", email: "owner@example.test", displayName: "Owner", role: "owner" },
    csrfToken: "owner-csrf", capabilities: ["*"],
  } as unknown as AdminSession;
  api.getAdminEmployees.mockResolvedValue({ employees: [employee], synthetic: false, photoWriteEnabled: false });
  api.getAdminEmployeeHistory.mockResolvedValue({ employeeId: "R001", photoDispositionEnabled: true, history: [], profilePhotos: [{
    photoId: "pending-photo", contentType: "image/png", byteSize: 64, uploadedAt: "2026-10-01T00:00:00.000Z",
    replacedAt: "2026-10-02T00:00:00.000Z", dispositionStatus: "disposing", reasonCode: "photo_replaced_30_days",
    eligibilityAt: "2026-11-01T00:00:00.000Z", eligible: true, activeLegalHold: false, activeException: false,
  }] });
  api.disposeAdminEmployeePhoto.mockResolvedValue({ id: "pending-photo", dispositionType: "employee_photo", status: "disposed" });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(<EmployeeManagement session={owner} />);

  fireEvent.click(await screen.findByText(/R001 · Configured receptionist/));
  fireEvent.click(screen.getByRole("button", { name: "ประวัติพนักงานและรูปภาพ" }));
  fireEvent.click(await screen.findByRole("button", { name: "ลองดำเนินการรูปที่ค้างต่อ" }));

  await waitFor(() => expect(api.disposeAdminEmployeePhoto).toHaveBeenCalledWith(
    "pending-photo", "2026-11-01T00:00:00.000Z", "owner-csrf",
  ));
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("ดำเนินการก่อนหน้า"));
});

it("keeps protected actual photo controls hidden while the write flag is off", async () => {
  api.getAdminEmployees.mockResolvedValue({ employees: [employee], synthetic: false, photoWriteEnabled: false });
  render(<EmployeeManagement session={manager} />);

  fireEvent.click(await screen.findByText(/R001 · Configured receptionist/));

  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByLabelText("รูปโปรไฟล์ส่วนตัว")).toBeNull();
  expect(api.uploadAdminEmployeePhoto).not.toHaveBeenCalled();
});
