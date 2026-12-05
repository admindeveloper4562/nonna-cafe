import {
  AdminFeedbackListSchema,
  AdminFeedbackSummarySchema,
  AdminRuntimeReadinessSchema,
  AdminSystemHealthSchema,
  NotificationProcessResultSchema,
  NotificationQueueSchema,
  ReservationEmailSubmissionResultSchema,
  RmsNotificationQueueSchema,
  RmsNotificationProcessResultSchema,
  RmsNotificationDeliveryInputSchema,
  RmsNotificationDeliveryResultSchema,
  SystemNotificationQueueSchema,
  SystemNotificationDispatchResultSchema,
  SystemNotificationIncidentInputSchema,
  SystemNotificationIncidentResultSchema,
} from "../../packages/contracts/src";
import { ApiErrorSchema } from "../../packages/contracts/src";

type DateRange = { from?: string; to?: string };
export type AdminFeedbackList = ReturnType<typeof AdminFeedbackListSchema.parse>;
export type AdminFeedbackSummary = ReturnType<typeof AdminFeedbackSummarySchema.parse>;
export type NotificationQueue = ReturnType<typeof NotificationQueueSchema.parse>;
export type RmsNotificationQueue = ReturnType<typeof RmsNotificationQueueSchema.parse>;
export type AdminSystemHealth = ReturnType<typeof AdminSystemHealthSchema.parse>;
export type AdminRuntimeReadiness = ReturnType<typeof AdminRuntimeReadinessSchema.parse>;
export type SystemNotificationQueue = ReturnType<typeof SystemNotificationQueueSchema.parse>;

export async function getAdminSystemHealth() {
  return request("/api/v1/admin/system-health", AdminSystemHealthSchema);
}

export async function getAdminRuntimeReadiness() {
  return request("/api/v1/admin/runtime-readiness", AdminRuntimeReadinessSchema);
}

export async function getSystemNotificationQueue() {
  return request("/api/v1/admin/system-notifications", SystemNotificationQueueSchema);
}

export async function dispatchSystemNotification(id: string, expectedRevision: number, csrf: string) {
  return request(`/api/v1/admin/system-notifications/${encodeURIComponent(id)}/dispatch`, SystemNotificationDispatchResultSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ expectedRevision }),
  });
}

export async function recordVerifiedSystemIncident(input: {
  classification: "backup_failure" | "recovery_failure" | "critical_operational";
  evidenceReference: string;
}, csrf: string) {
  const body = SystemNotificationIncidentInputSchema.parse(input);
  return request("/api/v1/admin/system-health/incidents", SystemNotificationIncidentResultSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: JSON.stringify(body),
  });
}

export async function getFeedbackSummary(range: DateRange = {}) {
  return request(`/api/v1/admin/feedback/summary${query(range)}`, AdminFeedbackSummarySchema);
}

export async function getFeedback(range: DateRange & { state?: string } = {}) {
  return request(`/api/v1/admin/feedback${query(range)}`, AdminFeedbackListSchema);
}

export async function moderateFeedback(id: string, expectedRevision: number, state: "reviewed" | "spam" | "archived", csrf: string) {
  return request(`/api/v1/admin/feedback/${encodeURIComponent(id)}/moderation`, undefined, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ expectedRevision, state }),
  });
}

export async function exportFeedback(range: DateRange = {}) {
  const response = await fetch(`/api/v1/admin/feedback/export${query(range)}`, { credentials: "same-origin", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(await apiMessage(response));
  return response.blob();
}

export async function getNotificationQueue() {
  return request("/api/v1/admin/notifications", NotificationQueueSchema);
}

export async function processSyntheticNotifications(csrf: string, syntheticOutcome: "delivered" | "transient_failure" = "delivered") {
  return request("/api/v1/admin/notifications/process", NotificationProcessResultSchema, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ limit: 10, syntheticOutcome }),
  });
}

export async function retrySyntheticNotification(id: string, expectedAttempts: number, csrf: string) {
  return request(`/api/v1/admin/notifications/${encodeURIComponent(id)}/retry`, undefined, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify({ expectedAttempts }),
  });
}

export async function sendReservationEmail(id: string, csrf: string) {
  return request(`/api/v1/admin/notifications/${encodeURIComponent(id)}/send-email`, ReservationEmailSubmissionResultSchema, {
    method: "POST", headers: { "X-CSRF-Token": csrf },
  });
}

export async function getRmsNotificationQueue() {
  return request("/api/v1/admin/rms-notifications", RmsNotificationQueueSchema);
}

export async function processRmsNotification(
  id: string,
  expectedRevision: number,
  syntheticOutcome: "delivered" | "transient_failure",
  csrf: string,
  idempotencyKey: string,
) {
  return request(`/api/v1/admin/rms-notifications/${encodeURIComponent(id)}/process`, RmsNotificationProcessResultSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ expectedRevision, syntheticOutcome }),
  });
}

export async function deliverRmsNotification(id: string, expectedRevision: number, csrf: string, idempotencyKey: string) {
  return request(`/api/v1/admin/rms-notifications/${encodeURIComponent(id)}/deliver`, RmsNotificationDeliveryResultSchema, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(RmsNotificationDeliveryInputSchema.parse({ expectedRevision })),
  });
}

async function request<T extends { parse: (value: unknown) => unknown } | undefined>(path: string, schema: T, init: RequestInit = {}) {
  const response = await fetch(path, { ...init, credentials: "same-origin", referrerPolicy: "no-referrer", headers: { Accept: "application/json", ...init.headers } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(await apiMessage(response, body));
  return (schema ? schema.parse(body) : body) as T extends { parse: (value: unknown) => infer R } ? R : unknown;
}

async function apiMessage(response: Response, body?: unknown) {
  const value = body ?? await response.json().catch(() => null);
  const parsed = ApiErrorSchema.safeParse(value);
  return parsed.success ? parsed.data.message : "The operations request could not be completed.";
}

function query(values: { from?: string; to?: string; state?: string }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
  const encoded = params.toString();
  return encoded ? `?${encoded}` : "";
}
