import {
  ApiErrorSchema,
  ServiceDayCurrentSchema,
  ServiceDayMutationSchema,
  ServiceDayRecoveryInputSchema,
  ServiceDayRecoveryResultSchema,
  ServiceDayReconciliationInputSchema,
  ServiceDayReconciliationResultSchema,
  ServiceDayPaperPaymentInputSchema,
  ServiceDayPaperPaymentResultSchema,
  RmsNotificationServiceDaySummaryResultSchema,
  type ServiceDayRecoveryInput,
  type ServiceDayReconciliationInput,
  type ServiceDayPaperPaymentInput,
} from "../../packages/contracts/src";

export function getCurrentServiceDay() {
  return request("/api/v1/staff/service-days/current", ServiceDayCurrentSchema);
}

export function queueServiceDayNotificationSummary(id: string, csrfToken: string) {
  return request(`/api/v1/staff/service-days/${encodeURIComponent(id)}/notification-summary`, RmsNotificationServiceDaySummaryResultSchema, {
    method: "POST", headers: { "X-CSRF-Token": csrfToken },
  });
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

export function reconcileServiceDay(id: string, input: ServiceDayReconciliationInput, csrfToken: string, idempotencyKey = crypto.randomUUID()) {
  return request(`/api/v1/staff/service-days/${encodeURIComponent(id)}/reconcile`, ServiceDayReconciliationResultSchema, {
    method: "POST", headers: {
      "Content-Type": "application/json", "X-CSRF-Token": csrfToken, "Idempotency-Key": idempotencyKey,
    }, body: JSON.stringify(ServiceDayReconciliationInputSchema.parse(input)),
  });
}

export function recordServiceDayRecovery(id: string, input: ServiceDayRecoveryInput, csrfToken: string, idempotencyKey = crypto.randomUUID()) {
  return request(`/api/v1/staff/service-days/${encodeURIComponent(id)}/recoveries`, ServiceDayRecoveryResultSchema, {
    method: "POST", headers: {
      "Content-Type": "application/json", "X-CSRF-Token": csrfToken, "Idempotency-Key": idempotencyKey,
    }, body: JSON.stringify(ServiceDayRecoveryInputSchema.parse(input)),
  });
}

export function recordServiceDayPaperPayment(id: string, input: ServiceDayPaperPaymentInput, csrfToken: string, idempotencyKey = crypto.randomUUID()) {
  return request(`/api/v1/staff/service-days/${encodeURIComponent(id)}/paper-payments`, ServiceDayPaperPaymentResultSchema, {
    method: "POST", headers: {
      "Content-Type": "application/json", "X-CSRF-Token": csrfToken, "Idempotency-Key": idempotencyKey,
    }, body: JSON.stringify(ServiceDayPaperPaymentInputSchema.parse(input)),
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
