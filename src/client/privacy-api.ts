import { z } from "zod";
import {
  PrivacyAdminResponseSchema,
  FeedbackRetentionDraftSchema, FeedbackRetentionActivateSchema, FeedbackRetentionRetireSchema,
  FeedbackRetentionManagementSchema, FeedbackRetentionResultSchema,
  ProtectedPrivacyRetentionPreviewSchema,
  PrivacyRequestDetailSchema,
  PrivacyRequestResultSchema,
  PrivacyResolveInputSchema,
  PrivacyVerifyInputSchema,
  EmployeeRetentionDispositionInputSchema,
  EmployeeRetentionDispositionResultSchema,
  type PrivacyAdminResponse,
  type ProtectedPrivacyRetentionPreview,
  type PrivacyRequestInput,
} from "../../packages/contracts/src";

const mutationResult = z.object({ id: z.string(), state: z.string().optional(), status: z.string().optional(), active: z.boolean().optional(), revision: z.number().int().optional() });

const feedbackRetentionPath = "/api/v1/admin/privacy/protected/feedback-policies";
export function getFeedbackRetentionPolicies() {
  return request(feedbackRetentionPath, FeedbackRetentionManagementSchema, { cache: "no-store" });
}
export function draftFeedbackRetentionPolicy(input: z.infer<typeof FeedbackRetentionDraftSchema>, csrf: string) {
  return mutate(feedbackRetentionPath, FeedbackRetentionDraftSchema.parse(input), csrf, FeedbackRetentionResultSchema);
}
export function activateFeedbackRetentionPolicy(id: string, input: z.infer<typeof FeedbackRetentionActivateSchema>, csrf: string) {
  return mutate(`${feedbackRetentionPath}/${encodeURIComponent(id)}/activate`, FeedbackRetentionActivateSchema.parse(input), csrf, FeedbackRetentionResultSchema);
}
export function retireFeedbackRetentionPolicy(id: string, input: z.infer<typeof FeedbackRetentionRetireSchema>, csrf: string) {
  return mutate(`${feedbackRetentionPath}/${encodeURIComponent(id)}/retire`, FeedbackRetentionRetireSchema.parse(input), csrf, FeedbackRetentionResultSchema);
}

export function getPrivacyManagement() { return request("/api/v1/admin/privacy", PrivacyAdminResponseSchema); }
export function getProtectedPrivacyRetentionPreview(csrf: string): Promise<ProtectedPrivacyRetentionPreview> {
  return request("/api/v1/admin/privacy/protected/retention-preview", ProtectedPrivacyRetentionPreviewSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: "{}",
  });
}
export function getPrivacyRequest(id: string) { return request(`/api/v1/admin/privacy/requests/${encodeURIComponent(id)}`, PrivacyRequestDetailSchema); }
export function createPrivacyRequest(input: PrivacyRequestInput, csrf: string) {
  return mutate("/api/v1/admin/privacy/requests", input, csrf, PrivacyRequestResultSchema);
}
export function verifyPrivacyRequest(id: string, input: z.infer<typeof PrivacyVerifyInputSchema>, csrf: string) {
  return mutate(`/api/v1/admin/privacy/requests/${encodeURIComponent(id)}/verify`, input, csrf, PrivacyRequestResultSchema);
}
export function resolvePrivacyRequest(id: string, input: z.infer<typeof PrivacyResolveInputSchema>, csrf: string) {
  return mutate(`/api/v1/admin/privacy/requests/${encodeURIComponent(id)}/resolve`, input, csrf, PrivacyRequestResultSchema);
}
export function executePrivacyRequest(id: string, expectedRevision: number, csrf: string) {
  return mutate(`/api/v1/admin/privacy/requests/${encodeURIComponent(id)}/execute`, { expectedRevision }, csrf, PrivacyRequestResultSchema);
}
export function draftRetentionPolicy(input: { recordType: string; purpose: string; retentionDays: number | null }, csrf: string) {
  return mutate("/api/v1/admin/privacy/policies", input, csrf, mutationResult);
}
export function activateRetentionPolicy(id: string, expectedRevision: number, csrf: string) {
  return mutate(`/api/v1/admin/privacy/policies/${encodeURIComponent(id)}/activate`, { expectedRevision }, csrf, mutationResult);
}
export function createPrivacyHold(input: { recordType: string; recordId: string; reasonCode: string }, csrf: string) {
  return mutate("/api/v1/admin/privacy/holds", input, csrf, mutationResult);
}
export function liftPrivacyHold(id: string, expectedRevision: number, csrf: string) {
  return mutate(`/api/v1/admin/privacy/holds/${encodeURIComponent(id)}/lift`, { expectedRevision }, csrf, mutationResult);
}
export function createRetentionException(input: { recordType: string; recordId: string; reasonCode: string; expiresAt: string | null }, csrf: string) {
  return mutate("/api/v1/admin/privacy/exceptions", input, csrf, mutationResult);
}
export function revokeRetentionException(id: string, expectedRevision: number, csrf: string) {
  return mutate(`/api/v1/admin/privacy/exceptions/${encodeURIComponent(id)}/revoke`, { expectedRevision }, csrf, mutationResult);
}
export function reconcileRestoredPrivacyData(csrf: string, paymentEvidenceCursor?: string | null) {
  return mutate("/api/v1/admin/privacy/reconcile-restored", { paymentEvidenceCursor: paymentEvidenceCursor ?? null }, csrf, z.object({
    applied: z.number().int(), remaining: z.number().int(), complete: z.boolean(), scannedRecords: z.number().int(),
    paymentEvidence: z.object({ applied: z.number().int(), remaining: z.number().int(), complete: z.boolean(), scannedRecords: z.number().int(), nextCursor: z.string().max(2048).nullable() }),
  }));
}
export function disposeEmployeePhoto(id: string, expectedEligibilityAt: string, csrf: string) {
  return mutate(`/api/v1/admin/privacy/employee-photos/${encodeURIComponent(id)}/dispose`,
    EmployeeRetentionDispositionInputSchema.parse({ expectedEligibilityAt }), csrf, EmployeeRetentionDispositionResultSchema);
}
export function minimizeFormerEmployeeMetadata(id: string, expectedEligibilityAt: string, csrf: string) {
  return mutate(`/api/v1/admin/privacy/employees/${encodeURIComponent(id)}/minimize`,
    EmployeeRetentionDispositionInputSchema.parse({ expectedEligibilityAt }), csrf, EmployeeRetentionDispositionResultSchema);
}

async function mutate<T>(path: string, body: unknown, csrf: string, schema: z.ZodType<T>): Promise<T> {
  return request(path, schema, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify(body),
  });
}

async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, credentials: "same-origin", headers: { Accept: "application/json", ...init?.headers } });
  if (!response.ok) throw new Error(`Privacy request failed (${response.status})`);
  return schema.parse(await response.json());
}

export type { PrivacyAdminResponse, PrivacyRequestInput, ProtectedPrivacyRetentionPreview };
