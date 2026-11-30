import {
  ApiErrorSchema,
  GuestServiceRequestInputSchema,
  GuestServiceRequestReceiptSchema,
  GuestServiceRequestsSchema,
  ServiceRequestActionInputSchema,
  ServiceRequestActionResultSchema,
  StaffServiceRequestsSchema,
  type GuestServiceRequestInput,
  type StaffServiceRequest,
} from "../../packages/contracts/src";
import { z } from "zod";

export class ServiceRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); this.name = "ServiceRequestError"; }
}

export async function submitGuestServiceRequest(input: GuestServiceRequestInput, idempotencyKey: string) {
  const body = GuestServiceRequestInputSchema.parse(input);
  return apiRequest("/api/v1/public/service-requests", GuestServiceRequestReceiptSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey }, body: JSON.stringify(body),
  });
}

export async function getGuestServiceRequests() {
  return apiRequest("/api/v1/public/service-requests", GuestServiceRequestsSchema);
}

export async function getStaffServiceRequests() {
  return apiRequest("/api/v1/staff/service-requests", StaffServiceRequestsSchema);
}

export async function updateStaffServiceRequest(
  id: string,
  input: z.input<typeof ServiceRequestActionInputSchema>,
  csrfToken: string,
  idempotencyKey: string,
) {
  const body = ServiceRequestActionInputSchema.parse(input);
  return apiRequest(`/api/v1/staff/service-requests/${encodeURIComponent(id)}/action`, ServiceRequestActionResultSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
  });
}

async function apiRequest<S extends z.ZodTypeAny>(path: string, schema: S, init?: RequestInit): Promise<z.infer<S>> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer",
    headers: { Accept: "application/json", ...init?.headers },
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(payload);
    throw new ServiceRequestError(response.status, error.success ? error.data.message : "The table service request could not be completed.");
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw new ServiceRequestError(503, "The table service response could not be verified.");
  return parsed.data;
}

export type StaffServiceRequestRecord = StaffServiceRequest;
