import { z } from "zod";
import {
  ApiErrorSchema,
  ReservationMutationSchema,
  ReservationConfigurationSchema,
  ReservationZoneSchema,
  ReservationServiceWindowSchema,
  ReservationStaffListSchema,
  ReservationStaffRecordSchema,
  ReservationArrivalOptionsSchema,
  ReservationTransitionInputSchema,
  ProtectedReservationStaffListSchema,
  ProtectedReservationStaffRecordSchema,
  ProtectedReservationArrivalOptionsSchema,
  ProtectedReservationArrivalInputSchema,
  ProtectedReservationArrivalResultSchema,
  ReservationTableAssignmentInputSchema,
  ReservationTableAssignmentResultSchema,
  ReservationPolicyEditInputSchema,
  ReservationSettingsWorkflowInputSchema,
  type ReservationStaffRecord,
} from "../../packages/contracts/src";

export async function getStaffReservations(date: string, status?: string, zoneId?: string) {
  const query = new URLSearchParams({ date });
  if (status) query.set("status", status);
  if (zoneId) query.set("zoneId", zoneId);
  return request(`/api/v1/staff/reservations?${query}`, ReservationStaffListSchema);
}

export type ReservationScope = "synthetic" | "protected_actual";

export async function getStaffReservationsForCurrentSession(date: string, status?: string, zoneId?: string) {
  const query = new URLSearchParams({ date });
  if (status) query.set("status", status);
  if (zoneId) query.set("zoneId", zoneId);
  const actual = await protectedRead(`/api/v1/staff/protected/reservations?${query}`, ProtectedReservationStaffListSchema);
  return actual ? { scope: "protected_actual" as const, result: actual } : { scope: "synthetic" as const,
    result: await getStaffReservations(date, status, zoneId) };
}

export function getStaffReservationsInScope(scope: ReservationScope, date: string, status?: string, zoneId?: string) {
  if (scope === "protected_actual") {
    const query = new URLSearchParams({ date });
    if (status) query.set("status", status);
    if (zoneId) query.set("zoneId", zoneId);
    return request(`/api/v1/staff/protected/reservations?${query}`, ProtectedReservationStaffListSchema);
  }
  return getStaffReservations(date, status, zoneId);
}

export function getStaffReservationInScope(scope: ReservationScope, id: string): Promise<ReservationStaffRecord> {
  return scope === "protected_actual"
    ? request(`/api/v1/staff/protected/reservations/${encodeURIComponent(id)}`, ProtectedReservationStaffRecordSchema)
    : getStaffReservation(id);
}

export function getReservationArrivalOptionsInScope(scope: ReservationScope, id: string) {
  return scope === "protected_actual"
    ? request(`/api/v1/staff/protected/reservations/${encodeURIComponent(id)}/arrival-options`, ProtectedReservationArrivalOptionsSchema)
    : getReservationArrivalOptions(id);
}

export function arriveProtectedReservation(id: string, body: unknown, csrfToken: string) {
  const input = ProtectedReservationArrivalInputSchema.parse(body);
  return request(`/api/v1/staff/protected/reservations/${encodeURIComponent(id)}/arrive`, ProtectedReservationArrivalResultSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(input),
  });
}

export function updateProtectedStaffReservation(id: string, body: unknown, csrfToken: string) {
  const input = ReservationTransitionInputSchema.parse(body);
  return request(`/api/v1/staff/protected/reservations/${encodeURIComponent(id)}/status`, ReservationMutationSchema, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(input),
  });
}

export function getReservationConfiguration() {
  return request("/api/v1/staff/reservation-config", ReservationConfigurationSchema);
}

export function getStaffReservation(id: string): Promise<ReservationStaffRecord> {
  return request(`/api/v1/staff/reservations/${encodeURIComponent(id)}`, ReservationStaffRecordSchema);
}

export function getReservationArrivalOptions(id: string) {
  return request(`/api/v1/staff/reservations/${encodeURIComponent(id)}/arrival-options`, ReservationArrivalOptionsSchema);
}

export function updateStaffReservation(id: string, body: unknown, csrfToken: string) {
  const input = ReservationTransitionInputSchema.parse(body);
  return request(`/api/v1/staff/reservations/${encodeURIComponent(id)}/status`, ReservationMutationSchema, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify(input),
  });
}

export function assignStaffReservationTables(id: string, body: unknown, csrfToken: string) {
  const input = ReservationTableAssignmentInputSchema.parse(body);
  return request(`/api/v1/staff/reservations/${encodeURIComponent(id)}/tables`, ReservationTableAssignmentResultSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify(input),
  });
}

export function updateReservationZone(id: string, body: unknown, csrfToken: string) {
  return request(`/api/v1/admin/reservation-config/zones/${encodeURIComponent(id)}`, ReservationZoneSchema, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(body),
  });
}

export function createReservationWindow(body: unknown, csrfToken: string) {
  return request("/api/v1/admin/reservation-config/windows", ReservationServiceWindowSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(body),
  });
}

export function updateReservationWindow(id: string, body: unknown, csrfToken: string) {
  return request(`/api/v1/admin/reservation-config/windows/${encodeURIComponent(id)}`, z.object({ id: z.string(), revision: z.number().int().positive() }), {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(body),
  });
}

export function createReservationBlackout(body: unknown, csrfToken: string) {
  return request("/api/v1/admin/reservation-config/blackouts", z.object({ id: z.string().uuid(), revision: z.number().int().positive(), active: z.literal(true) }), {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(body),
  });
}

export function updateReservationBlackout(id: string, body: unknown, csrfToken: string) {
  return request(`/api/v1/admin/reservation-config/blackouts/${encodeURIComponent(id)}`, z.object({ id: z.string().uuid(), revision: z.number().int().positive(), active: z.boolean() }), {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(body),
  });
}

export function draftReservationPolicy(body: unknown, csrfToken: string) {
  const input = ReservationPolicyEditInputSchema.parse(body);
  return request("/api/v1/admin/reservation-policy", z.object({ id: z.string().uuid(), revision: z.number().int().positive(), state: z.literal("draft") }), {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(input),
  });
}

export function transitionReservationPolicy(revision: number, action: "approve" | "publish", expectedRevision: number, csrfToken: string) {
  const body = ReservationSettingsWorkflowInputSchema.parse({ expectedRevision });
  return request(`/api/v1/admin/reservation-policy/${revision}/${action}`, z.object({ revision: z.number().int(), state: z.enum(["approved", "published"]) }), {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(body),
  });
}

async function request<S extends { parse: (value: unknown) => unknown }>(path: string, schema: S, init: RequestInit = {}) {
  const response = await fetch(path, { ...init, credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json", ...init.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "Reservation operations are unavailable.");
  }
  return schema.parse(body) as ReturnType<S["parse"]>;
}

async function protectedRead<S extends { parse: (value: unknown) => unknown }>(path: string, schema: S): Promise<ReturnType<S["parse"]> | null> {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
  const body: unknown = await response.json().catch(() => null);
  if (response.status === 404) return null;
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new Error(error.success ? error.data.message : "Protected reservations are unavailable.");
  }
  return schema.parse(body) as ReturnType<S["parse"]>;
}
