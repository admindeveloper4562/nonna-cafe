import { AdminReportQuerySchema, AdminReportSchema, ApiErrorSchema, PreparedWeeklySettlementReportSchema,
  type AdminReport, type AdminReportQuery, type PreparedWeeklySettlementReport } from "../../packages/contracts/src";
import { PublicApiError } from "./public-api";

export function adminReportUrl(query: AdminReportQuery) {
  const params = new URLSearchParams(AdminReportQuerySchema.parse(query));
  return `/api/v1/admin/reports?${params}`;
}

export async function getAdminReport(query: AdminReportQuery): Promise<AdminReport> {
  const response = await fetch(adminReportUrl({ ...query, format: "json" }), { credentials: "same-origin", headers: { Accept: "application/json" } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new PublicApiError(response.status, error.success ? error.data.message : "The requested report is unavailable.", error.success ? error.data.code : undefined);
  }
  return AdminReportSchema.parse(body);
}

export async function getPreparedWeeklySettlementReport(): Promise<PreparedWeeklySettlementReport> {
  const response = await fetch("/api/v1/admin/reports/prepared-weekly", {
    credentials: "same-origin", headers: { Accept: "application/json" },
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new PublicApiError(response.status, error.success ? error.data.message : "The prepared report is unavailable.", error.success ? error.data.code : undefined);
  }
  return PreparedWeeklySettlementReportSchema.parse(body);
}
