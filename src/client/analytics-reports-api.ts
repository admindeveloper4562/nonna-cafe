import { AnalyticsFunnelReportSchema, AnalyticsTrendReportSchema, ApiErrorSchema, CampaignAttributionReportSchema, type AnalyticsFunnelReport, type AnalyticsTrendReport, type CampaignAttributionReport } from "../../packages/contracts/src";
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

export async function getCampaignAttribution(from: string, to: string): Promise<CampaignAttributionReport> {
  const query = new URLSearchParams({ from, to });
  const response = await fetch(`/api/v1/admin/analytics/attribution?${query}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Campaign attribution is unavailable.", error.success ? error.data.code : undefined);
  }
  return CampaignAttributionReportSchema.parse(body);
}

export async function getAnalyticsTrends(from: string, to: string): Promise<AnalyticsTrendReport> {
  const query = new URLSearchParams({ from, to });
  const response = await fetch(`/api/v1/admin/analytics/trends?${query}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Analytics trends are unavailable.", error.success ? error.data.code : undefined);
  }
  return AnalyticsTrendReportSchema.parse(body);
}
