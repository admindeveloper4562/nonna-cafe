import {
  AdminContactListSchema,
  ContactDispositionResultSchema,
  ContactMutationResultSchema,
  ContactReceiptSchema,
  type ContactSubmission,
  type ContactStatus,
} from "../../packages/contracts/src";
import { ApiErrorSchema } from "../../packages/contracts/src";

export async function submitContact(body: ContactSubmission, idempotencyKey: string) {
  return request("/api/v1/contact", ContactReceiptSchema, {
    method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": idempotencyKey }, credentials: "omit",
  });
}

export async function getAdminContacts(status: string, offset = 0) {
  return request(`/api/v1/admin/contacts?status=${encodeURIComponent(status)}&offset=${offset}`, AdminContactListSchema);
}

export function updateContactStatus(id: string, expectedRevision: number, status: Exclude<ContactStatus, "disposed">, csrfToken: string) {
  return request(`/api/v1/admin/contacts/${encodeURIComponent(id)}/status`, ContactMutationResultSchema, {
    method: "POST", body: JSON.stringify({ expectedRevision, status }), csrfToken,
  });
}

export function updateContactLegalHold(id: string, expectedRevision: number, enabled: boolean, csrfToken: string) {
  return request(`/api/v1/admin/contacts/${encodeURIComponent(id)}/legal-hold`, ContactMutationResultSchema, {
    method: "POST", body: JSON.stringify({ expectedRevision, enabled }), csrfToken,
  });
}

export function anonymizeSyntheticContact(id: string, expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/contacts/${encodeURIComponent(id)}/disposition`, ContactDispositionResultSchema, {
    method: "POST", body: JSON.stringify({ expectedRevision, action: "anonymize" }), csrfToken,
  });
}

async function request<S extends { parse: (value: unknown) => unknown }>(
  path: string,
  schema: S,
  options: { method?: string; body?: string; headers?: Record<string, string>; csrfToken?: string; credentials?: RequestCredentials } = {},
) {
  const headers: Record<string, string> = { Accept: "application/json", ...options.headers };
  if (options.body) headers["Content-Type"] = "application/json";
  if (options.csrfToken) headers["X-CSRF-Token"] = options.csrfToken;
  const response = await fetch(path, {
    method: options.method ?? "GET", credentials: options.credentials ?? "same-origin", headers,
    ...(options.body ? { body: options.body } : {}),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "The contact service is unavailable.");
  }
  return schema.parse(body) as ReturnType<S["parse"]>;
}
