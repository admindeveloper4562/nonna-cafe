import { z } from "zod";
import {
  AdminMediaResponseSchema,
  AdminMediaMutationSchema,
  AdminMenuResponseSchema,
  AdminMenuCategoryRevisionsSchema,
  AdminMenuRevisionsSchema,
  AdminOverviewSchema,
  AdminPageRevisionsSchema,
  AdminPagesResponseSchema,
  AdminSessionSchema,
  DevelopmentAccountSchema,
  type AdminMediaResponse,
  type AdminMenuResponse,
  type AdminMenuRevisions,
  type AdminOverview,
  type AdminPageRevisions,
  type AdminPagesResponse,
  type AdminSession,
  type DevelopmentAccount,
} from "../../packages/contracts/src";
import { PublicApiError } from "./public-api";

const accountListSchema = z.object({ accounts: z.array(DevelopmentAccountSchema) });
const mutationSchema = z.object({ id: z.string(), revision: z.number().int(), state: z.string() });
const rollbackSchema = mutationSchema.extend({ restoredRevision: z.number().int() });
const pageMutationSchema = z.object({ slug: z.string(), locale: z.enum(["th-TH", "en"]), revision: z.number().int(), state: z.string() });
const pageRollbackSchema = pageMutationSchema.extend({ restoredRevision: z.number().int() });

export async function getDevelopmentAccounts(): Promise<DevelopmentAccount[]> {
  const result = await request("/api/v1/auth/dev/accounts", accountListSchema);
  return result.accounts;
}

export function createDevelopmentSession(userId: string): Promise<AdminSession> {
  return request("/api/v1/auth/dev/session", AdminSessionSchema, { method: "POST", body: { userId } });
}

export function getAdminSession(): Promise<AdminSession> {
  return request("/api/v1/auth/session", AdminSessionSchema);
}

export async function endAdminSession(csrfToken: string) {
  const response = await fetch("/api/v1/auth/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: { "X-CSRF-Token": csrfToken },
  });
  if (!response.ok) await throwApiError(response);
}

export function getAdminOverview(): Promise<AdminOverview> {
  return request("/api/v1/admin/overview", AdminOverviewSchema);
}

export function getAdminMenu(): Promise<AdminMenuResponse> {
  return request("/api/v1/admin/menu", AdminMenuResponseSchema);
}

export function createAdminMenuCategory(body: unknown, csrfToken: string) {
  return request("/api/v1/admin/menu/categories", mutationSchema, { method: "POST", body, csrfToken });
}

export function editAdminMenuCategory(id: string, body: unknown, csrfToken: string) {
  return request(`/api/v1/admin/menu/categories/${encodeURIComponent(id)}`, mutationSchema, { method: "PATCH", body, csrfToken });
}

export function transitionAdminMenuCategory(id: string, action: "review" | "approve" | "publish" | "archive", expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/menu/categories/${encodeURIComponent(id)}/${action}`, mutationSchema, { method: "POST", body: { expectedRevision }, csrfToken });
}

export function getAdminMenuCategoryRevisions(id: string) {
  return request(`/api/v1/admin/menu/categories/${encodeURIComponent(id)}/revisions`, AdminMenuCategoryRevisionsSchema);
}

export function getAdminMedia(showArchived = false): Promise<AdminMediaResponse> {
  return request(`/api/v1/admin/media${showArchived ? "?archived=true" : ""}`, AdminMediaResponseSchema);
}

export function updateAdminMedia(id: string, body: unknown, csrfToken: string) {
  return request(`/api/v1/admin/media/${encodeURIComponent(id)}`, AdminMediaMutationSchema, { method: "PATCH", body, csrfToken });
}

export function setAdminMediaArchived(id: string, archived: boolean, expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/media/${encodeURIComponent(id)}/${archived ? "archive" : "restore"}`, AdminMediaMutationSchema, { method: "POST", body: { expectedRevision }, csrfToken });
}

export function getAdminPages(): Promise<AdminPagesResponse> {
  return request("/api/v1/admin/pages", AdminPagesResponseSchema);
}

export function getAdminPageRevisions(slug: string, locale: "th-TH" | "en"): Promise<AdminPageRevisions> {
  return request(`/api/v1/admin/pages/${encodeURIComponent(slug)}/revisions?locale=${locale}`, AdminPageRevisionsSchema);
}

export function createAdminPage(body: unknown, csrfToken: string) {
  return request("/api/v1/admin/pages", pageMutationSchema, { method: "POST", body, csrfToken });
}

export function editAdminPage(slug: string, body: unknown, csrfToken: string) {
  return request(`/api/v1/admin/pages/${encodeURIComponent(slug)}`, pageMutationSchema, { method: "PATCH", body, csrfToken });
}

export function transitionAdminPage(slug: string, action: "review" | "approve" | "publish", locale: "th-TH" | "en", expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/pages/${encodeURIComponent(slug)}/${action}`, pageMutationSchema, { method: "POST", body: { locale, expectedRevision }, csrfToken });
}

export function rollbackAdminPage(slug: string, locale: "th-TH" | "en", expectedRevision: number, targetRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/pages/${encodeURIComponent(slug)}/rollback`, pageRollbackSchema, { method: "POST", body: { locale, expectedRevision, targetRevision }, csrfToken });
}

export function getAdminMenuRevisions(id: string): Promise<AdminMenuRevisions> {
  return request(`/api/v1/admin/menu/items/${encodeURIComponent(id)}/revisions`, AdminMenuRevisionsSchema);
}

export function createAdminMenuItem(body: unknown, csrfToken: string) {
  return request("/api/v1/admin/menu/items", mutationSchema, { method: "POST", body, csrfToken });
}

export function editAdminMenuItem(id: string, body: unknown, csrfToken: string) {
  return request(`/api/v1/admin/menu/items/${encodeURIComponent(id)}`, mutationSchema, { method: "PATCH", body, csrfToken });
}

export function transitionAdminMenuItem(id: string, action: "review" | "approve" | "publish" | "archive", expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/menu/items/${encodeURIComponent(id)}/${action}`, mutationSchema, { method: "POST", body: { expectedRevision }, csrfToken });
}

export function rollbackAdminMenuItem(id: string, expectedRevision: number, targetRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/menu/items/${encodeURIComponent(id)}/rollback`, rollbackSchema, { method: "POST", body: { expectedRevision, targetRevision }, csrfToken });
}

async function request<T>(path: string, schema: z.ZodType<T>, options: { method?: string; body?: unknown; csrfToken?: string } = {}): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.csrfToken) headers.set("X-CSRF-Token", options.csrfToken);
  const response = await fetch(path, {
    method: options.method ?? "GET",
    credentials: "same-origin",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (!response.ok) return throwApiError(response);
  return schema.parse(await response.json());
}

async function throwApiError(response: Response): Promise<never> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = z.object({ code: z.string(), message: z.string() }).safeParse(body);
  throw new PublicApiError(response.status, parsed.success ? parsed.data.message : "The management request failed.", parsed.success ? parsed.data.code : undefined);
}
