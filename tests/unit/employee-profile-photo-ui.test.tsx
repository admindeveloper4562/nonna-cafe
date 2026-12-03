// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";
import { EmployeeManagement } from "../../apps/admin/src/EmployeeManagement";

const api = vi.hoisted(() => ({
  getAdminEmployees: vi.fn(), uploadAdminEmployeePhoto: vi.fn(),
  createAdminEmployee: vi.fn(), updateAdminEmployee: vi.fn(), getAdminEmployeeHistory: vi.fn(),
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

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("lets an authorized protected manager view and replace an actual employee photo after consent", async () => {
  api.getAdminEmployees.mockResolvedValue({ employees: [employee], synthetic: false });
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
