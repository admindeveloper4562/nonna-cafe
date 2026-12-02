import {
  ApiErrorSchema,
  BillDiscountResultSchema,
  BillDetailSchema,
  BillPaymentResultSchema,
  BillPaymentVerificationReversalResultSchema,
  BillRefundResultSchema,
  BillReopenResultSchema,
  BillReopenInputSchema,
  BillRequestResultSchema,
  BillSplitResultSchema,
  BillTipResultSchema,
  PaymentEvidenceDispositionResultSchema,
  PaymentEvidenceHoldInputSchema,
  PaymentEvidenceHoldReleaseInputSchema,
  PaymentEvidenceHoldResultSchema,
  PaymentEvidenceListSchema,
  PaymentEvidenceSchema,
  PaymentEvidenceUploadResultSchema,
  PaymentReceiptSchema,
  StaffBillingSessionsSchema,
  type BillDetail,
} from "../../packages/contracts/src";
import type { z } from "zod";

export function getBillingSessions() { return request("/api/v1/staff/billing/sessions", StaffBillingSessionsSchema); }
export function getBill(id: string) { return request(`/api/v1/staff/billing/${encodeURIComponent(id)}`, BillDetailSchema); }
export function requestBill(sessionId: string, csrf: string, key: string) {
  return request(`/api/v1/staff/billing/sessions/${encodeURIComponent(sessionId)}/request`, BillRequestResultSchema,
    { method: "POST", headers: { ...headers(csrf), "Idempotency-Key": key }, body: "{}" });
}
export function reopenBill(sessionId: string, body: unknown, csrf: string, key: string) {
  const payload = BillReopenInputSchema.parse(body);
  return request(`/api/v1/staff/billing/sessions/${encodeURIComponent(sessionId)}/reopen`, BillReopenResultSchema,
    { method: "POST", headers: { ...headers(csrf), "Idempotency-Key": key }, body: JSON.stringify(payload) });
}
export function splitBill(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/billing/${encodeURIComponent(id)}/split`, BillSplitResultSchema,
    { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function discountBill(id: string, body: unknown, csrf: string, key: string) {
  return request(`/api/v1/staff/billing/${encodeURIComponent(id)}/discount`, BillDiscountResultSchema,
    { method: "POST", headers: { ...headers(csrf), "Idempotency-Key": key }, body: JSON.stringify(body) });
}
export function refundBill(id: string, body: unknown, csrf: string, key: string) {
  return request(`/api/v1/staff/billing/${encodeURIComponent(id)}/refunds`, BillRefundResultSchema,
    { method: "POST", headers: { ...headers(csrf), "Idempotency-Key": key }, body: JSON.stringify(body) });
}
export function reverseBillPaymentVerification(id: string, body: unknown, csrf: string, key: string) {
  return request(`/api/v1/staff/billing/${encodeURIComponent(id)}/payment-verification-reversals`, BillPaymentVerificationReversalResultSchema,
    { method: "POST", headers: { ...headers(csrf), "Idempotency-Key": key }, body: JSON.stringify(body) });
}
export function setBillTip(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/billing/${encodeURIComponent(id)}/tip`, BillTipResultSchema,
    { method: "PUT", headers: headers(csrf), body: JSON.stringify(body) });
}
export function submitBillPayment(id: string, body: unknown, csrf: string, key: string) {
  return request(`/api/v1/staff/billing/${encodeURIComponent(id)}/payments`, BillPaymentResultSchema,
    { method: "POST", headers: { ...headers(csrf), "Idempotency-Key": key }, body: JSON.stringify(body) });
}
export function verifyBillPayment(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/payments/${encodeURIComponent(id)}/verify`, BillPaymentResultSchema,
    { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function applyPrivateEventDeposit(eventId: string, depositId: string, csrf: string) {
  return request(`/api/v1/staff/private-events/${encodeURIComponent(eventId)}/deposits/${encodeURIComponent(depositId)}/apply`,
    BillPaymentResultSchema, { method: "POST", headers: headers(csrf), body: "{}" });
}
export function getPaymentReceipt(id: string) {
  return request(`/api/v1/staff/payments/${encodeURIComponent(id)}/receipt`, PaymentReceiptSchema);
}
export function rejectBillPayment(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/payments/${encodeURIComponent(id)}/reject`, BillPaymentResultSchema,
    { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}

export function getPaymentEvidence(billId: string) {
  return request(`/api/v1/staff/billing/${encodeURIComponent(billId)}/evidence`, PaymentEvidenceListSchema);
}
export function paymentEvidenceFileUrl(id: string) {
  return `/api/v1/staff/payment-evidence/${encodeURIComponent(id)}/file`;
}
export function uploadPaymentEvidence(paymentId: string, file: File, csrf: string, key: string) {
  const form = new FormData();
  form.append("evidence", file);
  return request(`/api/v1/staff/payments/${encodeURIComponent(paymentId)}/evidence`, PaymentEvidenceUploadResultSchema,
    { method: "POST", headers: { "X-CSRF-Token": csrf, "Idempotency-Key": key }, body: form });
}
export function reviewPaymentEvidence(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/payment-evidence/${encodeURIComponent(id)}/review`, PaymentEvidenceSchema,
    { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function disposePaymentEvidence(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/payment-evidence/${encodeURIComponent(id)}/dispose`, PaymentEvidenceDispositionResultSchema,
    { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function createPaymentEvidenceHold(id: string, body: unknown, csrf: string, key: string) {
  const payload = PaymentEvidenceHoldInputSchema.parse(body);
  return request(`/api/v1/staff/payment-evidence/${encodeURIComponent(id)}/holds`, PaymentEvidenceHoldResultSchema,
    { method: "POST", headers: { ...headers(csrf), "Idempotency-Key": key }, body: JSON.stringify(payload) });
}
export function releasePaymentEvidenceHold(id: string, holdId: string, body: unknown, csrf: string) {
  const payload = PaymentEvidenceHoldReleaseInputSchema.parse(body);
  return request(`/api/v1/staff/payment-evidence/${encodeURIComponent(id)}/holds/${encodeURIComponent(holdId)}/release`, PaymentEvidenceHoldResultSchema,
    { method: "POST", headers: headers(csrf), body: JSON.stringify(payload) });
}

function headers(csrf: string) { return { "Content-Type": "application/json", "X-CSRF-Token": csrf }; }

async function request<S extends z.ZodType>(path: string, schema: S, init?: RequestInit): Promise<z.infer<S>> {
  const response = await fetch(path, { ...init, credentials: "same-origin", headers: { Accept: "application/json", ...init?.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "The billing request could not be completed.");
  }
  return schema.parse(body);
}

export type BillingSessions = z.infer<typeof StaffBillingSessionsSchema>;
export type BillingSession = BillingSessions["sessions"][number];
export type StaffBill = BillDetail["bill"];
