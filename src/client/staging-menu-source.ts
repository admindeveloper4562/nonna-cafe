import { StagingMenuSourceSchema, type StagingMenuSource } from "../shared/staging-menu-source";
import { stagingWebsiteReadCredentials } from "./staging-website-credentials";
import { fetchPublicMenu } from "./public-api";

// Only a document marked by the guarded Preview wrapper requests this data.
// The marker is a presentation hint, never an authorization credential.
export async function fetchStagingMenuSourceIfEmpty(signal: AbortSignal): Promise<StagingMenuSource | null> {
  if (stagingWebsiteReadCredentials() !== "same-origin") return null;
  const published = await Promise.all([
    fetchPublicMenu("th-TH", { limit: 1, signal }),
    fetchPublicMenu("en", { limit: 1, signal }),
  ]);
  // No fallback on filtered results, failed requests, incomplete pagination,
  // or when either language already has published menu records.
  if (!published.every((menu) => menu.pagination.total === 0 && !menu.pagination.hasMore && menu.items.length === 0)) return null;
  if (signal.aborted || stagingWebsiteReadCredentials() !== "same-origin") return null;
  const response = await fetch("/api/v1/staging-preview/menu-source", {
    mode: "same-origin", credentials: stagingWebsiteReadCredentials(), cache: "no-store", redirect: "error",
    headers: { Accept: "application/json" }, signal,
  });
  if (!response.ok) throw new Error("Private PDF menu source unavailable");
  return StagingMenuSourceSchema.parse(await response.json());
}
