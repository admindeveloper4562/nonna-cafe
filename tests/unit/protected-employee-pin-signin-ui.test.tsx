// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EmployeePinSignIn } from "../../src/components/EmployeePinSignIn";

const api = vi.hoisted(() => ({
  setupProtectedEmployeePin: vi.fn(), createProtectedEmployeePinSession: vi.fn(),
  requestProtectedManagerEmailVerification: vi.fn(), completeProtectedEmailVerification: vi.fn(),
}));
vi.mock("../../src/client/admin-api", () => api);

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("lets an employee submit the one-time setup code without showing a default PIN", async () => {
  api.setupProtectedEmployeePin.mockResolvedValue({ enrolled: true, employeeId: "R001", emailVerificationRequired: false });
  render(<EmployeePinSignIn protectedIdentity onAuthenticated={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "ตั้ง PIN ครั้งแรก" }));
  fireEvent.change(screen.getByLabelText("รหัสพนักงาน"), { target: { value: "r001" } });
  fireEvent.change(screen.getByLabelText("รหัสตั้งค่าแบบใช้ครั้งเดียว"), { target: { value: "a".repeat(64) } });
  fireEvent.change(screen.getByLabelText("เลือก PIN ส่วนตัว 6 หลัก"), { target: { value: "246810" } });
  fireEvent.change(screen.getByLabelText("ยืนยัน PIN อีกครั้ง"), { target: { value: "246810" } });
  expect(screen.queryByLabelText("PIN เริ่มต้น")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "บันทึก PIN" }));
  await waitFor(() => expect(api.setupProtectedEmployeePin).toHaveBeenCalledWith({
    employeeId: "R001", setupCode: "a".repeat(64), pin: "246810", pinConfirmation: "246810",
  }));
  expect((await screen.findByRole("status")).textContent).toContain("บันทึก PIN แล้ว");
});

it("requires manager recovery-email verification before allowing sign-in", async () => {
  api.setupProtectedEmployeePin.mockResolvedValue({ enrolled: true, employeeId: "M001", emailVerificationRequired: true });
  api.requestProtectedManagerEmailVerification.mockResolvedValue({ accepted: true });
  api.completeProtectedEmailVerification.mockResolvedValue({ verified: true });
  const authenticated = vi.fn();
  render(<EmployeePinSignIn protectedIdentity onAuthenticated={authenticated} />);
  fireEvent.click(screen.getByRole("button", { name: "ตั้ง PIN ครั้งแรก" }));
  fireEvent.change(screen.getByLabelText("รหัสพนักงาน"), { target: { value: "M001" } });
  fireEvent.change(screen.getByLabelText("รหัสตั้งค่าแบบใช้ครั้งเดียว"), { target: { value: "b".repeat(64) } });
  fireEvent.change(screen.getByLabelText("เลือก PIN ส่วนตัว 6 หลัก"), { target: { value: "135790" } });
  fireEvent.change(screen.getByLabelText("ยืนยัน PIN อีกครั้ง"), { target: { value: "135790" } });
  fireEvent.click(screen.getByRole("button", { name: "บันทึก PIN" }));
  expect(await screen.findByRole("heading", { name: "ยืนยัน recovery email ผู้จัดการ" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "ขอรหัสยืนยันทางอีเมล" }));
  await waitFor(() => expect(api.requestProtectedManagerEmailVerification).toHaveBeenCalledWith("M001"));
  fireEvent.change(screen.getByLabelText("รหัสยืนยันจากอีเมล"), { target: { value: "c".repeat(64) } });
  fireEvent.click(screen.getByRole("button", { name: "ยืนยันอีเมล" }));
  await waitFor(() => expect(api.completeProtectedEmailVerification).toHaveBeenCalledWith("c".repeat(64)));
  expect(authenticated).not.toHaveBeenCalled();
  expect((await screen.findByRole("status")).textContent).toContain("ยืนยัน recovery email แล้ว");
});
