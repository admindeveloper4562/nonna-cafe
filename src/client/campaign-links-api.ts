import {
  AdminCampaignLinksSchema, ApiErrorSchema, CampaignLinkMutationSchema, CampaignLinkStateResultSchema,
  type AdminCampaignLink, type AdminSession, type CampaignLinkCreateInput,
} from "../../packages/contracts/src";
import { PublicApiError } from "./public-api";

export async function getCampaignLinks(): Promise<AdminCampaignLink[]> {
  return (await request("/api/v1/admin/campaign-links", undefined, AdminCampaignLinksSchema)).links;
}

export function createCampaignLink(input: CampaignLinkCreateInput, session: AdminSession) {
  return request("/api/v1/admin/campaign-links", { method: "POST", body: input, session }, CampaignLinkMutationSchema);
}

export function transitionCampaignLink(id: string, action: "pause" | "resume" | "archive", expectedRevision: number, session: AdminSession) {
  return request(`/api/v1/admin/campaign-links/${encodeURIComponent(id)}/${action}`,
    { method: "POST", body: { expectedRevision }, session }, CampaignLinkStateResultSchema);
}

async function request<T>(path: string, mutation: { method: string; body: unknown; session: AdminSession } | undefined, schema: import("zod").z.ZodType<T>): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...(mutation ? { method: mutation.method, headers: { "Content-Type": "application/json", "X-CSRF-Token": mutation.session.csrfToken }, body: JSON.stringify(mutation.body) } : {}),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(payload);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Campaign link data is unavailable.", error.success ? error.data.code : undefined);
  }
  return schema.parse(payload);
}
