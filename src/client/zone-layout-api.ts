import {
  AdminZoneLayoutSchema, DiningTableSchema, DiningZoneSchema, TableCompatibilitySchema,
  ProtectedAdminZoneLayoutSchema,
  ProtectedActualStaffTableOperationsSchema, ProtectedStaffDiningSessionsSchema,
  StaffTableOperationsSchema, StaffDiningSessionsSchema,
  DiningSessionCreateResultSchema, DiningSessionMoveResultSchema, DiningSessionCloseResultSchema,
  WaitlistEntrySchema, WaitlistListSchema, WaitlistMutationResultSchema, WaitlistSeatResultSchema,
  GuestOrderInputSchema, GuestOrderReceiptSchema, ProtectedStaffOrderReceiptSchema,
  type GuestOrderInput, type GuestOrderReceipt, type AdminZoneLayout,
} from "../../packages/contracts/src";
import { ApiErrorSchema } from "../../packages/contracts/src";

export function getZoneLayout() { return request("/api/v1/admin/zones", AdminZoneLayoutSchema); }
export type ZoneLayoutScope = "synthetic" | "protected_actual";

export async function getZoneLayoutForCurrentSession(): Promise<{ scope: ZoneLayoutScope; layout: AdminZoneLayout }> {
  const actual = await protectedZoneLayout(true);
  return actual
    ? { scope: "protected_actual", layout: actual }
    : { scope: "synthetic", layout: await getZoneLayout() };
}

export function getZoneLayoutInScope(scope: ZoneLayoutScope) {
  return scope === "protected_actual" ? getProtectedZoneLayout() : getZoneLayout();
}

export function createZone(body: unknown, csrf: string, scope: ZoneLayoutScope = "synthetic") {
  return request(`${adminRoot(scope)}/zones`, DiningZoneSchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function editZone(id: string, body: unknown, csrf: string, scope: ZoneLayoutScope = "synthetic") {
  return request(`${adminRoot(scope)}/zones/${encodeURIComponent(id)}`, undefined, { method: "PATCH", headers: headers(csrf), body: JSON.stringify(body) });
}
export function createDiningTable(zoneId: string, body: unknown, csrf: string, scope: ZoneLayoutScope = "synthetic") {
  return request(`${adminRoot(scope)}/zones/${encodeURIComponent(zoneId)}/tables`, DiningTableSchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function editDiningTable(id: string, body: unknown, csrf: string, scope: ZoneLayoutScope = "synthetic") {
  return request(`${adminRoot(scope)}/tables/${encodeURIComponent(id)}`, undefined, { method: "PATCH", headers: headers(csrf), body: JSON.stringify(body) });
}
export function createTableCompatibility(body: unknown, csrf: string, scope: ZoneLayoutScope = "synthetic") {
  return request(`${adminRoot(scope)}/table-compatibility`, TableCompatibilitySchema, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function editTableCompatibility(id: string, body: unknown, csrf: string, scope: ZoneLayoutScope = "synthetic") {
  return request(`${adminRoot(scope)}/table-compatibility/${encodeURIComponent(id)}`, undefined, { method: "PATCH", headers: headers(csrf), body: JSON.stringify(body) });
}
export function getStaffTableOperations() { return request("/api/v1/staff/tables/cleaning", StaffTableOperationsSchema); }
export function updateStaffTableStatus(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/tables/${encodeURIComponent(id)}/status`, undefined, { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function getProtectedActualTableOperations() {
  return request("/api/v1/staff/protected/actual/tables/cleaning", ProtectedActualStaffTableOperationsSchema);
}
export function updateProtectedActualTableStatus(id: string, body: unknown, csrf: string) {
  return request(`/api/v1/staff/protected/actual/tables/${encodeURIComponent(id)}/status`, undefined,
    { method: "POST", headers: headers(csrf), body: JSON.stringify(body) });
}
export function getStaffDiningSessions() { return request("/api/v1/staff/dining-sessions", StaffDiningSessionsSchema); }
export async function getProtectedStaffDiningSessions() {
  const response = await fetch("/api/v1/protected/staff/dining-sessions", {
    credentials: "same-origin", headers: { Accept: "application/json" },
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "Actual dining sessions are unavailable.");
  }
  return ProtectedStaffDiningSessionsSchema.parse(body);
}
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

export async function submitProtectedStaffDiningOrder(sessionId: string, input: GuestOrderInput, csrf: string, idempotencyKey: string) {
  const body = GuestOrderInputSchema.parse(input);
  const response = await fetch(`/api/v1/protected/staff/dining-sessions/${encodeURIComponent(sessionId)}/orders`, {
    method: "POST", credentials: "same-origin", headers: { Accept: "application/json", ...headers(csrf), "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(result);
    throw Object.assign(new Error(error.success ? error.data.message : "The protected actual staff order could not be submitted."), {
      status: response.status,
    });
  }
  return ProtectedStaffOrderReceiptSchema.parse(result);
}

function headers(csrf: string) { return { "Content-Type": "application/json", "X-CSRF-Token": csrf }; }

function adminRoot(scope: ZoneLayoutScope) {
  return scope === "protected_actual" ? "/api/v1/admin/protected" : "/api/v1/admin";
}

async function getProtectedZoneLayout(): Promise<AdminZoneLayout> {
  const result = await protectedZoneLayout(false);
  if (!result) throw new Error("The protected actual floor plan is unavailable.");
  return result;
}

async function protectedZoneLayout(notFoundIsUnavailable: boolean): Promise<AdminZoneLayout | null> {
  const response = await fetch("/api/v1/admin/protected/zones", { credentials: "same-origin", headers: { Accept: "application/json" } });
  const body: unknown = await response.json().catch(() => null);
  if (response.status === 404 && notFoundIsUnavailable) return null;
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "The protected actual floor plan is unavailable.");
  }
  const protectedLayout = ProtectedAdminZoneLayoutSchema.safeParse(body);
  if (!protectedLayout.success) throw new Error("The protected actual floor plan could not be verified.");
  const rowsAreActual = protectedLayout.data.zones.every((zone) => !zone.synthetic && zone.tables.every((table) => !table.synthetic))
    && protectedLayout.data.compatibility.every((edge) => !edge.synthetic);
  if (!rowsAreActual) throw new Error("The protected actual floor plan included an unexpected synthetic record.");
  return protectedLayout.data;
}

async function request<S extends { parse: (value: unknown) => unknown } | undefined>(path: string, schema: S, init?: RequestInit) {
  const response = await fetch(path, { ...init, credentials: "same-origin", headers: { Accept: "application/json", ...init?.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "The floor plan request could not be completed.");
  }
  return (schema ? schema.parse(body) : body) as S extends { parse: (value: unknown) => infer R } ? R : AdminZoneLayout;
}
