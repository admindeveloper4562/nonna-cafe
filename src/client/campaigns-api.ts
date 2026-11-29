import {
  AdminCampaignMutationSchema,
  AdminCampaignRevisionsSchema,
  AdminCampaignsResponseSchema,
  ApiErrorSchema,
  MarketingOverviewSchema,
  type AdminCampaign,
  type AdminSession,
  type CampaignDraftInput,
} from "../../packages/contracts/src";
import type { z } from "zod";
import { PublicApiError } from "./public-api";

export async function getAdminCampaigns(): Promise<AdminCampaign[]> {
  const result = await request("/campaigns", undefined, AdminCampaignsResponseSchema);
  return result.campaigns;
}

export function getMarketingOverview(from?: string, to?: string) {
  const query = from && to ? `?${new URLSearchParams({ from, to })}` : "";
  return request(`/marketing/overview${query}`, undefined, MarketingOverviewSchema);
}

export function createCampaign(input: CampaignDraftInput, session: AdminSession) {
  return mutate("/campaigns", "POST", input, session, AdminCampaignMutationSchema);
}

export function editCampaign(id: string, input: CampaignDraftInput & { expectedRevision: number }, session: AdminSession) {
  return mutate(`/campaigns/${encodeURIComponent(id)}`, "PUT", input, session, AdminCampaignMutationSchema);
}

export function transitionCampaign(id: string, action: "approve" | "activate" | "end", expectedRevision: number, session: AdminSession) {
  return mutate(`/campaigns/${encodeURIComponent(id)}/${action}`, "POST", { expectedRevision }, session, AdminCampaignMutationSchema);
}

export function getCampaignRevisions(id: string) {
  return request(`/campaigns/${encodeURIComponent(id)}/revisions`, undefined, AdminCampaignRevisionsSchema);
}

async function mutate<T>(
  path: string,
  method: string,
  body: unknown,
  session: AdminSession,
  schema: z.ZodType<T>,
) {
  return request(path, { method, body: JSON.stringify(body), csrfToken: session.csrfToken }, schema);
}

async function request<T>(
  path: string,
  options: { method: string; body: string; csrfToken: string } | undefined,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(`/api/v1/admin${path}`, {
    credentials: "same-origin",
    headers: {
      ...(options ? { "Content-Type": "application/json", "X-CSRF-Token": options.csrfToken } : {}),
    },
    ...(options ? { method: options.method, body: options.body } : {}),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(payload);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Campaign data is unavailable.", error.success ? error.data.code : undefined);
  }
  return schema.parse(payload);
}
