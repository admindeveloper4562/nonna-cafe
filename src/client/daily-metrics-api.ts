import {
  ApiErrorSchema,
  DailyMetricImportResultSchema,
  DailyMetricListSchema,
  DailyMetricMutationSchema,
  DailyMetricPreviewSchema,
  DailyMetricRevisionListSchema,
  type DailyMetricRecord,
  type DailyMetricWrite,
} from "../../packages/contracts/src";
import { PublicApiError } from "./public-api";

export async function getDailyMetrics(from: string, to: string): Promise<DailyMetricRecord[]> {
  const query = new URLSearchParams({ from, to });
  const result = await request(`/api/v1/admin/metrics/daily?${query}`, DailyMetricListSchema);
  return result.records;
}

export function getDailyMetricRevisions(date: string) {
  return request(`/api/v1/admin/metrics/daily/${encodeURIComponent(date)}/revisions`, DailyMetricRevisionListSchema);
}

export function saveDailyMetric(date: string, input: DailyMetricWrite, csrfToken: string) {
  return request(`/api/v1/admin/metrics/daily/${encodeURIComponent(date)}`, DailyMetricMutationSchema, {
    method: "PUT", body: input, csrfToken,
  });
}

export function approveDailyMetric(date: string, expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/metrics/daily/${encodeURIComponent(date)}/approve`, DailyMetricMutationSchema, {
    method: "POST", body: { expectedRevision }, csrfToken,
  });
}

export function previewDailyMetricImport(csv: string, csrfToken: string) {
  return request("/api/v1/admin/metrics/import/preview", DailyMetricPreviewSchema, {
    method: "POST", body: { csv }, csrfToken,
  });
}

export function commitDailyMetricImport(csv: string, sha256: string, csrfToken: string) {
  return request("/api/v1/admin/metrics/import/commit", DailyMetricImportResultSchema, {
    method: "POST", body: { csv, sha256 }, csrfToken,
  });
}

async function request<T>(path: string, schema: { parse(value: unknown): T }, input?: { method: string; body: unknown; csrfToken: string }) {
  const response = await fetch(path, {
    method: input?.method ?? "GET",
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      ...(input ? { "Content-Type": "application/json", "X-CSRF-Token": input.csrfToken } : {}),
    },
    ...(input ? { body: JSON.stringify(input.body) } : {}),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Daily metrics are unavailable.", error.success ? error.data.code : undefined);
  }
  return schema.parse(body);
}
