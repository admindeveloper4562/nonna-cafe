import { AnalyticsFunnelReportSchema, ApiErrorSchema, type AnalyticsFunnelReport } from "../../packages/contracts/src";
import { PublicApiError } from "./public-api";

export async function getAnalyticsFunnel(from: string, to: string): Promise<AnalyticsFunnelReport> {
  const query = new URLSearchParams({ from, to });
  const response = await fetch(`/api/v1/admin/analytics/funnel?${query}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Analytics data is unavailable.", error.success ? error.data.code : undefined);
  }
  return AnalyticsFunnelReportSchema.parse(body);
}
