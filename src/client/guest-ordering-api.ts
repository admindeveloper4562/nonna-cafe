import {
  ApiErrorSchema,
  GuestCurrentOrdersSchema,
  GuestOrderInputSchema,
  GuestOrderEditInputSchema,
  GuestOrderCancelInputSchema,
  OrderChangeResultSchema,
  GuestOrderReceiptSchema,
  GuestTableResolutionSchema,
  type GuestCurrentOrders,
  type GuestOrderInput,
  type GuestOrderEditInput,
  type GuestOrderCancelInput,
  type OrderChangeResult,
  type GuestOrderReceipt,
  type GuestTableResolution,
} from "../../packages/contracts/src";
import { z } from "zod";

export class GuestTableError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "GuestTableError";
  }
}

export class GuestOrderError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "GuestOrderError";
  }
}

const inFlightResolutions = new Map<string, Promise<GuestTableResolution>>();

export function resolveGuestTableQr(locator: string): Promise<GuestTableResolution> {
  if (!/^[a-f0-9]{48}$/.test(locator)) throw new GuestTableError(404, "QR code is unavailable.");
  const existing = inFlightResolutions.get(locator);
  if (existing) return existing;
  const request = (async () => {
    const response = await fetch(`/api/v1/public/tables/${encodeURIComponent(locator)}/resolve`, {
      method: "POST", credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer",
      headers: { Accept: "application/json" },
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = ApiErrorSchema.safeParse(body);
      throw new GuestTableError(response.status, error.success ? error.data.message : "The table session is unavailable.");
    }
    return GuestTableResolutionSchema.parse(body);
  })();
  inFlightResolutions.set(locator, request);
  void request.finally(() => { if (inFlightResolutions.get(locator) === request) inFlightResolutions.delete(locator); }).catch(() => {});
  return request;
}

export async function submitGuestOrder(input: GuestOrderInput, idempotencyKey: string): Promise<GuestOrderReceipt> {
  const body = GuestOrderInputSchema.parse(input);
  const response = await fetch("/api/v1/public/orders", {
    method: "POST", credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer",
    headers: { Accept: "application/json", "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
  });
  return parseOrderResponse(response, GuestOrderReceiptSchema);
}

export async function getGuestCurrentOrders(): Promise<GuestCurrentOrders> {
  const response = await fetch("/api/v1/public/dining/current", {
    credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer",
    headers: { Accept: "application/json", "X-Nonna-Guest-Request": "same-origin" },
  });
  return parseOrderResponse(response, GuestCurrentOrdersSchema);
}

export async function editGuestOrder(orderId: string, input: GuestOrderEditInput, idempotencyKey: string): Promise<OrderChangeResult> {
  const body = GuestOrderEditInputSchema.parse(input);
  const response = await fetch(`/api/v1/public/orders/${encodeURIComponent(orderId)}/edit`, {
    method: "POST", credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer",
    headers: { Accept: "application/json", "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
  });
  return parseOrderResponse(response, OrderChangeResultSchema);
}

export async function cancelGuestOrder(orderId: string, input: GuestOrderCancelInput, idempotencyKey: string): Promise<OrderChangeResult> {
  const body = GuestOrderCancelInputSchema.parse(input);
  const response = await fetch(`/api/v1/public/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: "POST", credentials: "same-origin", cache: "no-store", referrerPolicy: "no-referrer",
    headers: { Accept: "application/json", "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
  });
  return parseOrderResponse(response, OrderChangeResultSchema);
}

async function parseOrderResponse<S extends z.ZodTypeAny>(response: Response, schema: S): Promise<z.infer<S>> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new GuestOrderError(response.status, error.success ? error.data.message : "Table ordering is unavailable.");
  }
  try { return schema.parse(body); }
  catch { throw new GuestOrderError(503, "The table order response could not be verified."); }
}
