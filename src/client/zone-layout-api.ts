import {
  AdminZoneLayoutSchema, DiningTableSchema, DiningZoneSchema, TableCompatibilitySchema,
  StaffTableOperationsSchema, StaffDiningSessionsSchema, DiningSessionCreateResultSchema, DiningSessionMoveResultSchema, DiningSessionCloseResultSchema,
  WaitlistEntrySchema, WaitlistListSchema, WaitlistMutationResultSchema, WaitlistSeatResultSchema,
  GuestOrderInputSchema, GuestOrderReceiptSchema, type GuestOrderInput, type GuestOrderReceipt, type AdminZoneLayout,
} from "../../packages/contracts/src";
import { ApiErrorSchema } from "../../packages/contracts/src";

export function getZoneLayout() { return request("/api/v1/admin/zones", AdminZoneLayoutSchema); }
export function createZone(body: unknown, csrf: string) {
  return request("/api/v1/admin/zones", DiningZoneSchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function editZone(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/admin/zones/${encodeURIComponent(id)}`, undefined, { method: "PATCH", headers: headers(csrf), body: JSON.stringify(body) });
}
export function createDiningTable(zoneId: string, body: unknown, csrf: string) {
  return request(`/api/v1/admin/zones/${encodeURIComponent(zoneId)}/tables`, DiningTableSchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function editDiningTable(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/admin/tables/${encodeURIComponent(id)}`, undefined, { method: "PATCH", headers: headers(csrf), body: JSON.stringify(body) });
}
export function createTableCompatibility(body: unknown, csrf: string) {
  return request("/api/v1/admin/table-compatibility", TableCompatibilitySchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function editTableCompatibility(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/admin/table-compatibility/${encodeURIComponent(id)}`, undefined, { method: "PATCH", headers: headers(csrf), body: JSON.stringify(body) });
}
export function getStaffTableOperations() { return request("/api/v1/staff/tables/cleaning", StaffTableOperationsSchema); }
export function updateStaffTableStatus(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/tables/${encodeURIComponent(id)}/status`, undefined, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function getStaffDiningSessions() { return request("/api/v1/staff/dining-sessions", StaffDiningSessionsSchema); }
export function getStaffWaitlist() { return request("/api/v1/staff/waitlist", WaitlistListSchema); }
export function addStaffWaitlist(body: unknown, csrf: string) {
  return request("/api/v1/staff/waitlist", WaitlistEntrySchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function updateStaffWaitlist(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/waitlist/${encodeURIComponent(id)}/status`, WaitlistMutationResultSchema, { method: "PATCH", headers: headers(csrf), body: JSON.stringify(body) });
}
export function seatStaffWaitlistEntry(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/waitlist/${encodeURIComponent(id)}/seat`, WaitlistSeatResultSchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function createWalkInDiningSession(body: unknown, csrf: string) {
  return request("/api/v1/staff/dining-sessions", DiningSessionCreateResultSchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function moveStaffDiningSession(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/dining-sessions/${encodeURIComponent(id)}/move`, DiningSessionMoveResultSchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function closeStaffDiningSession(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/dining-sessions/${encodeURIComponent(id)}/close`, DiningSessionCloseResultSchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}

export async function submitStaffDiningOrder(sessionId: string, input: GuestOrderInput, csrf: string, idempotencyKey: string): Promise<GuestOrderReceipt> {
  const body = GuestOrderInputSchema.parse(input);
  const response = await fetch(`/api/v1/staff/dining-sessions/${encodeURIComponent(sessionId)}/orders`, {
    method: "POST", credentials: "same-origin", headers: { Accept: "application/json", ...headers(csrf), "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(result);
    throw new Error(error.success ? error.data.message : "The staff order could not be submitted.");
  }
  return GuestOrderReceiptSchema.parse(result);
}

function headers(csrf: string) { return { "Content-Type": "application/json", "X-CSRF-Token": csrf }; }

async function request<S extends { parse: (value: unknown) => unknown } | undefined>(path: string, schema: S, init?: RequestInit) {
  const response = await fetch(path, { ...init, credentials: "same-origin", headers: { Accept: "application/json", ...init?.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "The floor plan request could not be completed.");
  }
  return (schema ? schema.parse(body) : body) as S extends { parse: (value: unknown) => infer R } ? R : AdminZoneLayout;
}
