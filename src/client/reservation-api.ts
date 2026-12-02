import {
  ApiErrorSchema,
  ReservationReceiptSchema,
  ReservationRequestInputSchema,
  ReservationStatusSchema,
  ReservationPublicConfigurationSchema,
  type ReservationReceipt,
  type ReservationRequestInput,
  type ReservationStatus,
  type ReservationPublicConfiguration,
} from "../../packages/contracts/src";

export class ReservationApiError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
    this.name = "ReservationApiError";
  }
}

export async function submitReservation(input: ReservationRequestInput, idempotencyKey: string): Promise<ReservationReceipt> {
  const payload = ReservationRequestInputSchema.parse(input);
  return request("/api/v1/reservations", ReservationReceiptSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export async function fetchReservationStatus(token: string): Promise<ReservationStatus> {
  return request(`/api/v1/reservations/${encodeURIComponent(token)}`, ReservationStatusSchema, { method: "GET" });
}

export async function fetchPublicReservationConfiguration(): Promise<ReservationPublicConfiguration> {
  return request("/api/v1/reservation-config/public", ReservationPublicConfigurationSchema, { method: "GET" });
}

export async function cancelReservation(token: string): Promise<ReservationStatus> {
  return request(`/api/v1/reservations/${encodeURIComponent(token)}/cancel`, ReservationStatusSchema, { method: "POST" });
}

async function request<S extends { parse: (data: unknown) => unknown }>(path: string, schema: S, init: RequestInit) {
  const response = await fetch(path, { ...init, credentials: "omit", referrerPolicy: "no-referrer", headers: { Accept: "application/json", ...init.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new ReservationApiError(response.status, error.success ? error.data.message : "Reservation service is unavailable.", error.success ? error.data.code : undefined);
  }
  return schema.parse(body) as ReturnType<S["parse"]>;
}
