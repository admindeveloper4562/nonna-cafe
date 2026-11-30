import { ApiErrorSchema, ServiceDayCurrentSchema, ServiceDayMutationSchema } from "../../packages/contracts/src";

export function getCurrentServiceDay() {
  return request("/api/v1/staff/service-days/current", ServiceDayCurrentSchema);
}

export function openServiceDay(csrfToken: string) {
  return request("/api/v1/staff/service-days/open", ServiceDayMutationSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: "{}",
  });
}

export function closeServiceDay(id: string, expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/staff/service-days/${encodeURIComponent(id)}/close`, ServiceDayMutationSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify({ expectedRevision }),
  });
}

async function request<S extends { parse(value: unknown): unknown }>(path: string, schema: S, init?: RequestInit) {
  const response = await fetch(path, { ...init, credentials: "same-origin", headers: { Accept: "application/json", ...init?.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "The service-day request could not be completed.");
  }
  return schema.parse(body) as ReturnType<S["parse"]>;
}
