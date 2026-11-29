import {
  AdminVouchersSchema, ApiErrorSchema, VoucherIssueResultSchema,
  VoucherRedemptionReceiptSchema, VoucherStateResultSchema, VoucherVerificationSchema,
} from "../../packages/contracts/src";
import type { AdminSession } from "../../packages/contracts/src";
import { PublicApiError } from "./public-api";

export function getAdminVouchers(campaignId: string) {
  return request(`/api/v1/admin/promotions/${encodeURIComponent(campaignId)}/vouchers`, undefined, AdminVouchersSchema);
}

export function issueAdminVoucher(campaignId: string, body: unknown, session: AdminSession) {
  return request(`/api/v1/admin/promotions/${encodeURIComponent(campaignId)}/vouchers`, { method: "POST", body, session }, VoucherIssueResultSchema);
}

export function updateAdminVoucher(id: string, action: "pause" | "resume" | "archive", expectedRevision: number, session: AdminSession) {
  return request(`/api/v1/admin/vouchers/${encodeURIComponent(id)}/${action}`, { method: "POST", body: { expectedRevision }, session }, VoucherStateResultSchema);
}

export function verifyStaffVoucher(code: string, session: AdminSession) {
  return request("/api/v1/staff/vouchers/verify", { method: "POST", body: { code }, session }, VoucherVerificationSchema);
}

export function redeemStaffVoucher(body: unknown, session: AdminSession) {
  return request("/api/v1/staff/vouchers/redeem", { method: "POST", body, session }, VoucherRedemptionReceiptSchema);
}

async function request<T>(path: string, mutation: { method: string; body: unknown; session: AdminSession } | undefined, schema: import("zod").z.ZodType<T>): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...(mutation ? { method: mutation.method, headers: { "Content-Type": "application/json", "X-CSRF-Token": mutation.session.csrfToken }, body: JSON.stringify(mutation.body) } : {}),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(payload);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Voucher data is unavailable.", error.success ? error.data.code : undefined);
  }
  return schema.parse(payload);
}
