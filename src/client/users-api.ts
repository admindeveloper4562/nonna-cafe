import { AdminUserMutationSchema, AdminUsersSchema } from "../../packages/contracts/src";
import { ApiErrorSchema } from "../../packages/contracts/src";

export async function getAdminUsers() { return request("/api/v1/admin/users", AdminUsersSchema); }

export async function updateDevelopmentUser(id: string, expectedRevision: number, role: string, status: string, csrf: string) {
  return request(`/api/v1/admin/users/${encodeURIComponent(id)}`, AdminUserMutationSchema, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ expectedRevision, role, status }),
  });
}

export async function revokeDevelopmentSessions(id: string, csrf: string) {
  return request(`/api/v1/admin/users/${encodeURIComponent(id)}/revoke-sessions`, undefined, {
    method: "POST", headers: { "X-CSRF-Token": csrf },
  });
}

async function request<S extends { parse: (value: unknown) => unknown } | undefined>(path: string, schema: S, init: RequestInit = {}) {
  const response = await fetch(path, { ...init, credentials: "same-origin", referrerPolicy: "no-referrer", headers: { Accept: "application/json", ...init.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "The account request could not be completed.");
  }
  return (schema ? schema.parse(body) : body) as S extends { parse: (value: unknown) => infer R } ? R : unknown;
}
