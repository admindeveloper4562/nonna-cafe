import {
  AdminPrivateEventDepositPolicySchema,
  ApiErrorSchema,
  PrivateEventCreateInputSchema,
  PrivateEventCoordinatorAssignmentInputSchema,
  PrivateEventCoordinatorsSchema,
  PrivateEventDepositCreateInputSchema,
  PrivateEventDepositListSchema,
  PrivateEventDepositRejectInputSchema,
  PrivateEventDepositResultSchema,
  PrivateEventDepositVerifyInputSchema,
  PrivateEventDepositPolicyDraftInputSchema,
  PrivateEventDepositPolicyDraftResultSchema,
  PrivateEventListSchema,
  PrivateEventPreorderApprovalInputSchema,
  PrivateEventPreorderConversionInputSchema,
  PrivateEventPreordersDraftInputSchema,
  PrivateEventPreordersSchema,
  PrivateEventDepositPolicyTransitionResultSchema,
  PrivateEventDepositPolicyVerificationResultSchema,
  PrivateEventDepositPolicyWorkflowInputSchema,
  PrivateEventSchema,
  type AdminSession,
  type PrivateEvent,
} from "../../packages/contracts/src";
import type { z } from "zod";
import { PublicApiError } from "./public-api";

const basePath = "/api/v1/admin/private-events";
const policyPath = "/api/v1/admin/private-event-policy";

export function getPrivateEventDepositPolicy() {
  return request(policyPath, undefined, AdminPrivateEventDepositPolicySchema);
}

export function createPrivateEventDepositPolicyDraft(input: unknown, session: AdminSession) {
  const body = PrivateEventDepositPolicyDraftInputSchema.parse(input);
  return mutate(`${policyPath}/drafts`, "POST", body, session, PrivateEventDepositPolicyDraftResultSchema);
}

export function verifyPrivateEventDepositPolicy(revision: number, session: AdminSession) {
  const body = PrivateEventDepositPolicyWorkflowInputSchema.parse({ expectedRevision: revision });
  return mutate(`${policyPath}/${revision}/verify`, "POST", body, session, PrivateEventDepositPolicyVerificationResultSchema);
}

export function transitionPrivateEventDepositPolicy(revision: number, action: "approve" | "publish", session: AdminSession) {
  const body = PrivateEventDepositPolicyWorkflowInputSchema.parse({ expectedRevision: revision });
  return mutate(`${policyPath}/${revision}/${action}`, "POST", body, session, PrivateEventDepositPolicyTransitionResultSchema);
}

export function getPrivateEvents() {
  return request(basePath, undefined, PrivateEventListSchema);
}

export function getPrivateEventCoordinators() {
  return request("/api/v1/admin/private-event-coordinators", undefined, PrivateEventCoordinatorsSchema);
}

export function assignPrivateEventCoordinator(id: string, input: unknown, session: AdminSession) {
  const body = PrivateEventCoordinatorAssignmentInputSchema.parse(input);
  return mutate(`${basePath}/${encodeURIComponent(id)}/coordinator`, "PUT", body, session, PrivateEventSchema);
}

export function createPrivateEvent(input: unknown, session: AdminSession): Promise<PrivateEvent> {
  const body = PrivateEventCreateInputSchema.parse(input);
  return mutate(basePath, "POST", body, session, PrivateEventSchema);
}

export function getPrivateEventPreorders(id: string) {
  return request(`${basePath}/${encodeURIComponent(id)}/preorders`, undefined, PrivateEventPreordersSchema);
}

export function draftPrivateEventPreorders(id: string, input: unknown, session: AdminSession) {
  const body = PrivateEventPreordersDraftInputSchema.parse(input);
  return mutate(`${basePath}/${encodeURIComponent(id)}/preorders`, "PUT", body, session, PrivateEventPreordersSchema);
}

export function approvePrivateEventPreorders(id: string, expectedRevision: number, session: AdminSession) {
  const body = PrivateEventPreorderApprovalInputSchema.parse({ expectedRevision });
  return mutate(`${basePath}/${encodeURIComponent(id)}/preorders/approve`, "POST", body, session, PrivateEventPreordersSchema);
}

export function getPrivateEventDeposits(id: string) {
  return request(`${basePath}/${encodeURIComponent(id)}/deposits`, undefined, PrivateEventDepositListSchema);
}

export function createPrivateEventDeposit(id: string, input: unknown, session: AdminSession, key: string) {
  const body = PrivateEventDepositCreateInputSchema.parse(input);
  return request(`${basePath}/${encodeURIComponent(id)}/deposits`, {
    method: "POST", body: JSON.stringify(body), csrfToken: session.csrfToken, idempotencyKey: key,
  }, PrivateEventDepositResultSchema);
}

export function verifyPrivateEventDeposit(id: string, depositId: string, input: unknown, session: AdminSession) {
  const body = PrivateEventDepositVerifyInputSchema.parse(input);
  return mutate(`${basePath}/${encodeURIComponent(id)}/deposits/${encodeURIComponent(depositId)}/verify`, "POST", body, session, PrivateEventDepositResultSchema);
}

export function rejectPrivateEventDeposit(id: string, depositId: string, input: unknown, session: AdminSession) {
  const body = PrivateEventDepositRejectInputSchema.parse(input);
  return mutate(`${basePath}/${encodeURIComponent(id)}/deposits/${encodeURIComponent(depositId)}/reject`, "POST", body, session, PrivateEventDepositResultSchema);
}

export function convertPrivateEventPreorders(id: string, input: unknown, session: AdminSession) {
  const body = PrivateEventPreorderConversionInputSchema.parse(input);
  return mutate(`${basePath}/${encodeURIComponent(id)}/preorders/convert`, "POST", body, session, PrivateEventPreordersSchema);
}

function mutate<T>(path: string, method: string, body: unknown, session: AdminSession, schema: z.ZodType<T>) {
  return request(path, { method, body: JSON.stringify(body), csrfToken: session.csrfToken }, schema);
}

async function request<T>(
  path: string,
  options: { method: string; body: string; csrfToken: string; idempotencyKey?: string } | undefined,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(options ? { "Content-Type": "application/json", "X-CSRF-Token": options.csrfToken,
        ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}) } : {}),
    },
    ...(options ? { method: options.method, body: options.body } : {}),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(payload);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Private event management is unavailable.", error.success ? error.data.code : undefined);
  }
  return schema.parse(payload);
}
