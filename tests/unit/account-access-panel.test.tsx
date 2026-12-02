// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";

const api = vi.hoisted(() => ({
  setupPassword: vi.fn(), verifyAccount: vi.fn(), requestVerification: vi.fn(), requestRecovery: vi.fn(),
  recoverAccount: vi.fn(), managerVerification: vi.fn(), requestPinRecovery: vi.fn(), recoverPin: vi.fn(), mailbox: vi.fn(),
}));
vi.mock("../../src/client/admin-api", () => ({
  setupDevelopmentEmailPassword: api.setupPassword,
  completeAccountEmailVerification: api.verifyAccount,
  requestAccountEmailVerification: api.requestVerification,
  requestAccountPasswordRecovery: api.requestRecovery,
  completeAccountPasswordRecovery: api.recoverAccount,
  requestManagerEmailVerification: api.managerVerification,
  requestManagerPinRecovery: api.requestPinRecovery,
  completeManagerPinRecovery: api.recoverPin,
  getDevelopmentMailbox: api.mailbox,
}));

import { AccountAccessPanel } from "../../apps/admin/src/AccountAccessPanel";

const owner = {
  user: { id: "owner-1", email: "owner@nonna.test", displayName: "Synthetic owner", role: "owner" },
  csrfToken: "synthetic-csrf", capabilities: ["*"],
} as unknown as AdminSession;
const manager = {
  user: { id: "manager-1", email: "manager@nonna.test", displayName: "Synthetic manager", role: "manager" },
  csrfToken: "synthetic-manager-csrf", capabilities: ["employees:write"],
} as unknown as AdminSession;

test("owner can set up and verify their own email-password account from the admin screen", async () => {
  api.setupPassword.mockResolvedValue({ accepted: true });
  api.mailbox.mockResolvedValue({ messages: [{
    idempotencyKey: "auth-account_email_verification:synthetic-id",
    to: ["owner@nonna.test"], subject: "Verify", text: `Use this one-time code: ${"a".repeat(64)}`,
    createdAt: "2026-12-02T04:00:00.000Z",
  }] });
  api.verifyAccount.mockResolvedValue({ verified: true });
  render(<AccountAccessPanel session={owner} />);

  fireEvent.change(screen.getByLabelText("กำหนดรหัสผ่านสำหรับบัญชี"), { target: { value: "synthetic-owner-password" } });
  fireEvent.change(screen.getByLabelText("ยืนยันรหัสผ่าน"), { target: { value: "synthetic-owner-password" } });
  fireEvent.click(screen.getByRole("button", { name: "ตั้งรหัสผ่าน" }));
  await waitFor(() => expect(api.setupPassword).toHaveBeenCalledWith("synthetic-owner-password", "synthetic-owner-password", "synthetic-csrf"));
  fireEvent.click(screen.getByRole("button", { name: "เปิดกล่องจดหมายสังเคราะห์ในเครื่อง" }));
  await waitFor(() => expect(api.mailbox).toHaveBeenCalledWith("owner@nonna.test"));
  fireEvent.click(screen.getByRole("button", { name: "ดำเนินการต่อ" }));
  await waitFor(() => expect(api.verifyAccount).toHaveBeenCalledWith("a".repeat(64)));
  expect(await screen.findByText("ยืนยันอีเมลของบัญชีนี้แล้ว")).toBeTruthy();
  expect(screen.queryByText("manager@nonna.test")).toBeNull();
});

test("owner can request and complete password recovery for only their own account", async () => {
  api.requestRecovery.mockResolvedValue({ accepted: true });
  api.mailbox.mockResolvedValue({ messages: [{
    idempotencyKey: "auth-account_password_recovery:synthetic-id",
    to: ["owner@nonna.test"], subject: "Recover", text: `Use this one-time code: ${"b".repeat(64)}`,
    createdAt: "2026-12-02T04:00:00.000Z",
  }] });
  api.recoverAccount.mockResolvedValue({ recovered: true });
  render(<AccountAccessPanel session={owner} />);

  fireEvent.click(screen.getByRole("button", { name: "ขอรหัสกู้คืนรหัสผ่าน" }));
  await waitFor(() => expect(api.requestRecovery).toHaveBeenCalledWith("owner@nonna.test"));
  fireEvent.click(screen.getByRole("button", { name: "เปิดกล่องจดหมายสังเคราะห์ในเครื่อง" }));
  await waitFor(() => expect(api.mailbox).toHaveBeenCalledWith("owner@nonna.test"));
  fireEvent.change(screen.getByLabelText("รหัสผ่านใหม่"), { target: { value: "synthetic-owner-password" } });
  fireEvent.change(screen.getByLabelText("ยืนยันรหัสผ่านใหม่"), { target: { value: "synthetic-owner-password" } });
  fireEvent.click(screen.getByRole("button", { name: "ดำเนินการต่อ" }));
  await waitFor(() => expect(api.recoverAccount).toHaveBeenCalledWith("b".repeat(64), "synthetic-owner-password", "synthetic-owner-password"));
  expect(await screen.findByText("เปลี่ยนรหัสผ่านแล้ว กรุณาเข้าสู่ระบบใหม่")).toBeTruthy();
});

test("manager receives only self-service email verification and PIN recovery actions", async () => {
  api.managerVerification.mockResolvedValue({ accepted: true });
  api.requestPinRecovery.mockResolvedValue({ accepted: true });
  api.mailbox.mockResolvedValue({ messages: [{
    idempotencyKey: "auth-manager_pin_recovery:synthetic-id",
    to: ["manager@nonna.test"], subject: "Reset", text: `Use this one-time code: ${"c".repeat(64)}`,
    createdAt: "2026-12-02T04:00:00.000Z",
  }] });
  api.recoverPin.mockResolvedValue({ recovered: true });
  render(<AccountAccessPanel session={manager} />);
  expect(screen.getByText("จัดการได้เฉพาะบัญชีของคุณ: manager@nonna.test")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "ส่งรหัสยืนยันอีเมลของฉัน" }));
  await waitFor(() => expect(api.managerVerification).toHaveBeenCalledWith("synthetic-manager-csrf"));
  fireEvent.click(screen.getByRole("button", { name: "ขอรหัสกู้คืน PIN ของฉัน" }));
  await waitFor(() => expect(api.requestPinRecovery).toHaveBeenCalledWith("manager@nonna.test"));
  fireEvent.click(screen.getByRole("button", { name: "เปิดกล่องจดหมายสังเคราะห์ในเครื่อง" }));
  await waitFor(() => expect(api.mailbox).toHaveBeenCalledWith("manager@nonna.test"));
  fireEvent.change(screen.getByLabelText("PIN ใหม่ 6 หลัก"), { target: { value: "135790" } });
  fireEvent.change(screen.getByLabelText("ยืนยัน PIN ใหม่"), { target: { value: "135790" } });
  fireEvent.click(screen.getByRole("button", { name: "ดำเนินการต่อ" }));
  await waitFor(() => expect(api.recoverPin).toHaveBeenCalledWith("c".repeat(64), "135790", "135790"));
  expect(await screen.findByText("เปลี่ยน PIN แล้ว เซสชันเดิมถูกเพิกถอน")).toBeTruthy();
  expect(screen.queryByLabelText("รหัสผ่านใหม่")).toBeNull();
  expect(screen.queryByText("owner@nonna.test")).toBeNull();
});

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset();
});

afterEach(cleanup);
