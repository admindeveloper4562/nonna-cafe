import { stagingWebsiteReadCredentials } from "./staging-website-credentials";
import {
  ApiErrorSchema,
  PublicExperiencesResponseSchema,
  PublicMenuResponseSchema,
  PublicPageSchema,
  type ApiLocale,
  type PublicMenuResponse,
  type PublicPage,
} from "../../packages/contracts/src";

export class PublicApiError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
    this.name = "PublicApiError";
  }
}

export async function fetchPublicMenu(
  locale: ApiLocale,
  options: { query?: string; category?: string; limit?: number; offset?: number; signal?: AbortSignal } = {},
): Promise<PublicMenuResponse> {
  const query = new URLSearchParams({ locale, limit: String(options.limit ?? 50), offset: String(options.offset ?? 0) });
  if (options.query) query.set("q", options.query);
  if (options.category) query.set("category", options.category);
  return request(`/api/v1/public/menu?${query}`, PublicMenuResponseSchema, options.signal);
}

export async function fetchAllPublicMenu(locale: ApiLocale, signal?: AbortSignal): Promise<PublicMenuResponse> {
  const first = await fetchPublicMenu(locale, { signal });
  const items = [...first.items];
  let offset = first.items.length;
  let hasMore = first.pagination.hasMore;
  while (hasMore && offset <= 1000) {
    const page = await fetchPublicMenu(locale, { limit: 50, offset, signal });
    items.push(...page.items);
    hasMore = page.pagination.hasMore;
    offset += page.items.length;
    if (page.items.length === 0) break;
  }
  return { ...first, items, pagination: { ...first.pagination, hasMore } };
}

export async function fetchPublicPage(slug: string, locale: ApiLocale, signal?: AbortSignal): Promise<PublicPage> {
  return request(`/api/v1/public/pages/${encodeURIComponent(slug)}?locale=${encodeURIComponent(locale)}`, PublicPageSchema, signal);
}

export async function fetchPublicExperiences(locale: ApiLocale, signal?: AbortSignal) {
  return request(`/api/v1/public/experiences?locale=${encodeURIComponent(locale)}`, PublicExperiencesResponseSchema, signal);
}

async function request<S extends { parse: (data: unknown) => unknown }>(path: string, schema: S, signal?: AbortSignal) {
  const response = await fetch(path, {
    mode: "same-origin", credentials: stagingWebsiteReadCredentials(),
    headers: { Accept: "application/json" },
    signal,
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = ApiErrorSchema.safeParse(body);
    throw new PublicApiError(response.status, error.success ? error.data.message : "Published content is unavailable.", error.success ? error.data.code : undefined);
  }
  return schema.parse(body) as ReturnType<S["parse"]>;
}
