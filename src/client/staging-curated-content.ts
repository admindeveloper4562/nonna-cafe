import { ApiErrorSchema, PublicRestaurantSettingsSchema, type PublicRestaurantSettings } from "../../packages/contracts/src";
import { CuratedDetailsSchema, CuratedPageSchema, type CuratedDetails, type CuratedLocale, type CuratedPage, type CuratedPageSlug } from "../shared/staging-curated-content";
import { stagingWebsiteReadCredentials } from "./staging-website-credentials";

export function curatedWebsiteDocument(): boolean {
  return stagingWebsiteReadCredentials() === "same-origin";
}

function previewRead(path: string, signal?: AbortSignal) {
  return fetch(path, { method: "GET", mode: "same-origin", credentials: "same-origin", cache: "no-store", redirect: "error",
    referrerPolicy: "no-referrer", headers: { Accept: "application/json" }, signal });
}

export async function fetchCuratedPage(slug: CuratedPageSlug, locale: CuratedLocale, signal?: AbortSignal): Promise<CuratedPage | null> {
  if (!curatedWebsiteDocument()) return null;
  const response = await previewRead(`/api/v1/staging-preview/curated/page/${slug}/${locale}`, signal);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Private review content unavailable");
  const result = CuratedPageSchema.parse(await response.json());
  if (result.slug !== slug || result.locale !== locale || result.photos.some((photo) => !photo.src.startsWith(`/api/v1/staging-preview/curated/photo/${slug}/${locale}/${photo.id}/`))) {
    throw new Error("Invalid private review projection");
  }
  return result;
}

export type PreviewRestaurantDetails = { kind: "published"; value: PublicRestaurantSettings }
  | { kind: "curated"; value: CuratedDetails };

/** Do not replace a failed, unverified, or partially populated publication. */
export async function loadPreviewRestaurantDetails(locale: CuratedLocale, signal?: AbortSignal): Promise<PreviewRestaurantDetails | null> {
  if (!curatedWebsiteDocument()) return null;
  const response = await previewRead(`/api/v1/public/restaurant-settings?locale=${locale}`, signal);
  if (response.ok) {
    const value = PublicRestaurantSettingsSchema.parse(await response.json());
    if (value.locale !== locale || value.synthetic) throw new Error("Invalid published restaurant projection");
    return { kind: "published", value };
  }
  if (response.status !== 404) throw new Error("Published restaurant details unavailable");
  const error = ApiErrorSchema.safeParse(await response.json());
  if (!error.success || error.data.code !== "NOT_FOUND" || error.data.message !== "Restaurant details have not been published.") {
    throw new Error("Published restaurant details unavailable");
  }
  // The wrapper independently verifies absence of a published actual profile.
  const fallback = await previewRead(`/api/v1/staging-preview/curated/details/${locale}`, signal);
  if (fallback.status === 404) return null;
  if (!fallback.ok) throw new Error("Private review details unavailable");
  const value = CuratedDetailsSchema.parse(await fallback.json());
  if (value.locale !== locale) throw new Error("Invalid private review details");
  return { kind: "curated", value };
}
