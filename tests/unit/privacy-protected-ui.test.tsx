// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AdminSession } from "../../packages/contracts/src";
import { PrivacyManagement } from "../../apps/admin/src/PrivacyManagement";

const manager = {
  user: { id: "manager-1", email: "manager@example.test", displayName: "Synthetic manager", role: "manager" },
  csrfToken: "manager-csrf-token", capabilities: ["privacy:read"],
} as unknown as AdminSession;

const actualPreview = {
  scope: "actual", environment: "staging", previewOnly: true, deletionPerformed: false,
  asOf: "2026-12-03T03:00:00.000Z",
  records: [
    { recordType: "reservation", policyStatus: "active", policyRevision: 4, retentionDays: 30, eligibleCount: 3 },
    { recordType: "feedback", policyStatus: "draft", policyRevision: 2, retentionDays: 90, eligibleCount: 1 },
  ],
  exclusions: {
    paymentEvidence: "manual_owner_disposition_360_days",
    financialRecords: "excluded_pending_legal_retention_policy",
    employeePhotos: "listed_in_employee_history_and_manual_owner_disposition",
    employeeMetadata: "excluded_pending_actual_employee_metadata_lifecycle",
  },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows the manager's protected preview as read-only and requests no synthetic data", async () => {
  const calls: Array<{ path: string; init?: RequestInit }> = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ path: String(input), init });
    return json(actualPreview);
  }));

  render(<PrivacyManagement session={manager} localDevelopment={false} />);

  expect(await screen.findByText("Eligible records: 3")).toBeTruthy();
  expect(screen.getByText("Eligible records: 1")).toBeTruthy();
  expect(screen.getByText(/production retention/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Dispose|Delete|Activate|Execute/i })).toBeNull();
  expect(calls.map(({ path }) => path)).toEqual(["/api/v1/admin/privacy/protected/retention-preview"]);
  expect(calls[0]?.init?.method).toBe("POST");
  expect(new Headers(calls[0]?.init?.headers).get("X-CSRF-Token")).toBe("manager-csrf-token");
});

it("does not load synthetic privacy data when a protected preview request fails", async () => {
  const paths: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    paths.push(String(input));
    return json({ code: "FORBIDDEN", message: "No access" }, 403);
  }));

  render(<PrivacyManagement session={manager} localDevelopment={false} />);

  expect((await screen.findByRole("alert")).textContent).toContain("ไม่มีการโหลดข้อมูลสังเคราะห์แทน");
  expect(paths).toEqual(["/api/v1/admin/privacy/protected/retention-preview"]);
  expect(screen.queryByRole("button", { name: /Dispose|Delete|Activate|Execute/i })).toBeNull();
});

it("keeps the local synthetic privacy workflow on its existing endpoint", async () => {
  const paths: string[] = [];
  const syntheticResponse = {
    policyActivationAllowed: false, policies: [], inventory: [], requests: [], holds: [], exceptions: [],
    retention: { configured: false, eligibleCounts: { reservation: 0, feedback: 0, staff: 0 }, employeePhotos: [], employeeMetadata: [] },
  };
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    paths.push(String(input));
    return json(syntheticResponse);
  }));

  render(<PrivacyManagement session={manager} localDevelopment />);

  expect(await screen.findByRole("heading", { name: "Data request queue" })).toBeTruthy();
  expect(paths).toEqual(["/api/v1/admin/privacy"]);
  expect(screen.getByRole("button", { name: "เพิ่มคำขอ" })).toBeTruthy();
});
