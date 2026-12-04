import { AdminEmployeeHistorySchema, AdminEmployeeMutationSchema, AdminEmployeesSchema, EmployeeProfilePhotoMutationSchema,
  EmployeeRetentionDispositionInputSchema, EmployeeRetentionDispositionResultSchema } from "../../packages/contracts/src";
import { ApiErrorSchema } from "../../packages/contracts/src";

export async function getAdminEmployees() { return request("/api/v1/admin/employees", AdminEmployeesSchema); }
export async function getAdminEmployeeHistory(id: string) { return request(`/api/v1/admin/employees/${encodeURIComponent(id)}/history`, AdminEmployeeHistorySchema); }

export async function createAdminEmployee(input: unknown, csrf: string) {
  return request("/api/v1/admin/employees", AdminEmployeeMutationSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(input),
  });
}

export async function updateAdminEmployee(id: string, input: unknown, csrf: string) {
  return request(`/api/v1/admin/employees/${encodeURIComponent(id)}`, AdminEmployeeMutationSchema, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(input),
  });
}

export async function uploadAdminEmployeePhoto(id: string, file: File, csrf: string) {
  return request(`/api/v1/admin/employees/${encodeURIComponent(id)}/photo`, EmployeeProfilePhotoMutationSchema, {
    method: "PUT", headers: { "Content-Type": file.type, "X-CSRF-Token": csrf, "X-Employee-Photo-Consent": "confirmed" }, body: file,
  });
}

export async function disposeAdminEmployeePhoto(id: string, expectedEligibilityAt: string, csrf: string) {
  const body = EmployeeRetentionDispositionInputSchema.parse({ expectedEligibilityAt });
  return request(`/api/v1/admin/privacy/employee-photos/${encodeURIComponent(id)}/dispose`, EmployeeRetentionDispositionResultSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(body),
  });
}

async function request<S extends { parse: (value: unknown) => unknown }>(path: string, schema: S, init: RequestInit = {}) {
  const response = await fetch(path, { ...init, credentials: "same-origin", referrerPolicy: "no-referrer", headers: { Accept: "application/json", ...init.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "The employee request could not be completed.");
  }
  return schema.parse(body) as ReturnType<S["parse"]>;
}
