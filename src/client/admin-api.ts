import { z } from "zod";
import {
  AdminMediaResponseSchema,
  AdminMediaMutationSchema,
  AdminMediaUploadInputSchema,
  AdminMediaUploadCreatedSchema,
  AdminMediaUploadFinalizeSchema,
  AdminMediaUploadCancelSchema,
  AdminMediaReviewInputSchema,
  AdminMediaReviewResultSchema,
  AdminMenuResponseSchema,
  ProtectedAdminMenuResponseSchema,
  AdminMenuCategoryRevisionsSchema,
  AdminMenuRevisionsSchema,
  AdminOverviewSchema,
  AdminPageRevisionsSchema,
  AdminPagesResponseSchema,
  AdminSessionSchema,
  DevelopmentAccountSchema,
  EmployeeIdReleaseMutationSchema,
  EmployeePinSetupMutationSchema,
  ProtectedEmployeePinSetupInputSchema,
  ProtectedEmployeePinSetupIssueSchema,
  ProtectedEmployeePinSetupResultSchema,
  type AdminMediaResponse,
  type AdminMenuResponse,
  type ProtectedAdminMenuResponse,
  type AdminMenuRevisions,
  type AdminOverview,
  type AdminPageRevisions,
  type AdminPagesResponse,
  type AdminSession,
  type DevelopmentAccount,
} from "../../packages/contracts/src";
import { PublicApiError } from "./public-api";

const accountListSchema = z.object({ accounts: z.array(DevelopmentAccountSchema) });
const authAcceptedSchema = z.object({ accepted: z.literal(true) });
const emailVerifiedSchema = z.object({ verified: z.literal(true) });
const protectedOwnerSetupSchema = z.object({ verified: z.literal(true), passwordCreated: z.literal(true),
  recoveryCodes: z.array(z.string().regex(/^[a-f0-9]{32}$/)).length(8).optional() });
const stagingOwnerFactorSchema = z.object({ secret: z.string().regex(/^[A-Z2-7]{32}$/),
  algorithm: z.literal("SHA1"), digits: z.literal(6), period: z.literal(30) });
const credentialRecoveredSchema = z.object({ recovered: z.literal(true) });
const developmentMailboxSchema = z.object({ messages: z.array(z.object({
  idempotencyKey: z.string(), to: z.array(z.string()), subject: z.string(), text: z.string(), createdAt: z.string(),
})) });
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

export function isLocalDevelopmentBrowser() {
  if (import.meta.env.VITE_NONNA_E2E_PROTECTED_AUTH_UI === "true") return false;
  const hostname = window.location.hostname.toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

export function createProtectedPasswordSession(email: string, password: string, mfaCode?: string): Promise<AdminSession> {
  return request("/api/v1/auth/protected/password/session", AdminSessionSchema, { method: "POST", body: { email, password, ...(mfaCode === undefined ? {} : { mfaCode }) } });
}

export function requestProtectedOwnerBootstrap() {
  return request("/api/v1/auth/protected/owner/bootstrap/request", authAcceptedSchema, { method: "POST", body: {} });
}

export function prepareStagingOwnerFactor(token: string) {
  return request("/api/v1/auth/protected/owner/bootstrap/prepare", stagingOwnerFactorSchema, { method: "POST", body: { token } });
}

export function completeProtectedOwnerBootstrap(token: string, password: string, passwordConfirmation: string, totp?: string) {
  return request("/api/v1/auth/protected/owner/bootstrap/complete", protectedOwnerSetupSchema,
    { method: "POST", body: { token, password, passwordConfirmation, ...(totp === undefined ? {} : { totp }) } });
}

export function requestProtectedPasswordRecovery(email: string) {
  return request("/api/v1/auth/protected/password/recovery/request", authAcceptedSchema, { method: "POST", body: { email } });
}

export function completeProtectedPasswordRecovery(token: string, password: string, passwordConfirmation: string) {
  return request("/api/v1/auth/protected/password/recovery/complete", credentialRecoveredSchema,
    { method: "POST", body: { token, password, passwordConfirmation } });
}

export function setupDevelopmentEmailPassword(password: string, passwordConfirmation: string, csrfToken: string) {
  return request("/api/v1/auth/dev/password/setup", authAcceptedSchema,
    { method: "POST", body: { password, passwordConfirmation }, csrfToken });
}

export function requestAccountEmailVerification(csrfToken: string) {
  return request("/api/v1/auth/dev/email/verification/request", authAcceptedSchema, { method: "POST", body: {}, csrfToken });
}

export function completeAccountEmailVerification(token: string) {
  return request("/api/v1/auth/dev/email/verification/complete", emailVerifiedSchema, { method: "POST", body: { token } });
}

export function requestAccountPasswordRecovery(email: string) {
  return request("/api/v1/auth/dev/password/recovery/request", authAcceptedSchema, { method: "POST", body: { email } });
}

export function completeAccountPasswordRecovery(token: string, password: string, passwordConfirmation: string) {
  return request("/api/v1/auth/dev/password/recovery/complete", credentialRecoveredSchema,
    { method: "POST", body: { token, password, passwordConfirmation } });
}

export function requestManagerEmailVerification(csrfToken: string) {
  return request("/api/v1/auth/dev/manager/email-verification/request", authAcceptedSchema, { method: "POST", body: {}, csrfToken });
}

export function requestManagerPinRecovery(email: string) {
  return request("/api/v1/auth/dev/manager/pin-recovery/request", authAcceptedSchema, { method: "POST", body: { email } });
}

export function completeManagerPinRecovery(token: string, pin: string, pinConfirmation: string) {
  return request("/api/v1/auth/dev/manager/pin-recovery/complete", credentialRecoveredSchema,
    { method: "POST", body: { token, pin, pinConfirmation } });
}

export function getDevelopmentMailbox(email: string) {
  return request(`/api/v1/auth/dev/mailbox?email=${encodeURIComponent(email)}`, developmentMailboxSchema);
}

export function createEmployeePinSession(employeeId: string, pin: string): Promise<AdminSession> {
  return request("/api/v1/auth/employee/session", AdminSessionSchema, { method: "POST", body: { employeeId, pin } });
}

export function createProtectedEmployeePinSession(employeeId: string, pin: string): Promise<AdminSession> {
  return request("/api/v1/auth/protected/employee/session", AdminSessionSchema, { method: "POST", body: { employeeId, pin } });
}

export function setupEmployeePin(body: { employeeId: string; initialPin: string; pin: string; pinConfirmation: string }): Promise<AdminSession> {
  return request("/api/v1/auth/employee/setup", AdminSessionSchema, { method: "POST", body });
}

export function startEmployeePinSetup(id: string, expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/employees/${encodeURIComponent(id)}/pin-reset`, EmployeePinSetupMutationSchema,
    { method: "POST", body: { expectedRevision }, csrfToken });
}

export function startProtectedEmployeePinSetup(id: string, expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/employees/${encodeURIComponent(id)}/protected-pin-setup`, ProtectedEmployeePinSetupIssueSchema,
    { method: "POST", body: { expectedRevision }, csrfToken });
}

export function setupProtectedEmployeePin(body: { employeeId: string; setupCode: string; pin: string; pinConfirmation: string }) {
  const input = ProtectedEmployeePinSetupInputSchema.parse(body);
  return request("/api/v1/auth/protected/employee/setup", ProtectedEmployeePinSetupResultSchema,
    { method: "POST", body: input });
}

export function requestProtectedManagerEmailVerification(employeeId: string) {
  return request("/api/v1/auth/protected/manager/email-verification/request", authAcceptedSchema,
    { method: "POST", body: { employeeId } });
}

export function requestProtectedManagerEmailChange(id: string, email: string, csrfToken: string) {
  return request(`/api/v1/auth/protected/employees/${encodeURIComponent(id)}/email-change/request`, authAcceptedSchema,
    { method: "POST", body: { email }, csrfToken });
}

export function requestProtectedManagerPinRecovery(employeeId: string) {
  return request("/api/v1/auth/protected/manager/pin-recovery/request", authAcceptedSchema,
    { method: "POST", body: { employeeId } });
}

export function completeProtectedEmailVerification(token: string) {
  return request("/api/v1/auth/protected/email/verification/complete", emailVerifiedSchema,
    { method: "POST", body: { token } });
}

export function completeProtectedManagerPinRecovery(input: { token: string; pin: string; pinConfirmation: string }) {
  return request("/api/v1/auth/protected/manager/pin-recovery/complete", credentialRecoveredSchema,
    { method: "POST", body: input });
}

export function releaseExpiredEmployeeId(id: string, expectedRevision: number, csrfToken: string) {
  return request(`/api/v1/admin/employees/${encodeURIComponent(id)}/release-expired-id`, EmployeeIdReleaseMutationSchema,
    { method: "POST", body: { expectedRevision }, csrfToken });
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

export function getProtectedAdminMenu(): Promise<ProtectedAdminMenuResponse> {
  return request("/api/v1/admin/protected/menu", ProtectedAdminMenuResponseSchema);
}

export type MenuEditorSource = "local_synthetic" | "protected_actual";
export type MenuEditorData = AdminMenuResponse & {
  source: MenuEditorSource;
  mediaAssets: Array<{ id: string; alt: string | null }>;
};

export async function getMenuEditorData(): Promise<MenuEditorData> {
  let actual: ReturnType<typeof ProtectedAdminMenuResponseSchema.parse>;
  try {
    actual = await getProtectedAdminMenu();
  } catch (error) {
    if (!(error instanceof PublicApiError) || error.status !== 404) throw error;
    return getLocalMenuEditorData();
  }
  return actual;
}

async function getLocalMenuEditorData(): Promise<MenuEditorData> {
  const [menu, media] = await Promise.all([getAdminMenu(), getAdminMedia()]);
  if (menu.items.some((item) => !item.synthetic)) throw new Error("The local menu response contains non-synthetic records.");
  return {
    ...menu,
    source: "local_synthetic",
    mediaAssets: media.assets.filter((asset) => !asset.archived && asset.rightsState === "approved"
      && (asset.localDevelopmentApproved || asset.publicationStatus === "approved"))
      .map(({ id, alt }) => ({ id, alt })),
  };
}

function menuPath(path: string, source: MenuEditorSource) {
  return source === "protected_actual" ? path.replace("/api/v1/admin/menu", "/api/v1/admin/protected/menu") : path;
}

export function createAdminMenuCategory(body: unknown, csrfToken: string, source: MenuEditorSource = "local_synthetic") {
  return request(menuPath("/api/v1/admin/menu/categories", source), mutationSchema, { method: "POST", body, csrfToken });
}

export function editAdminMenuCategory(id: string, body: unknown, csrfToken: string, source: MenuEditorSource = "local_synthetic") {
  return request(menuPath(`/api/v1/admin/menu/categories/${encodeURIComponent(id)}`, source), mutationSchema, { method: "PATCH", body, csrfToken });
}

export function transitionAdminMenuCategory(id: string, action: "review" | "approve" | "publish" | "archive", expectedRevision: number, csrfToken: string, source: MenuEditorSource = "local_synthetic") {
  return request(menuPath(`/api/v1/admin/menu/categories/${encodeURIComponent(id)}/${action}`, source), mutationSchema, { method: "POST", body: { expectedRevision }, csrfToken });
}

export function getAdminMenuCategoryRevisions(id: string, source: MenuEditorSource = "local_synthetic") {
  return request(menuPath(`/api/v1/admin/menu/categories/${encodeURIComponent(id)}/revisions`, source), AdminMenuCategoryRevisionsSchema);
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

export function createAdminMediaUpload(body: unknown, csrfToken: string) {
  return request("/api/v1/admin/media/uploads", AdminMediaUploadCreatedSchema, { method: "POST", body: AdminMediaUploadInputSchema.parse(body), csrfToken });
}

export function transferAdminMediaUpload(uploadId: string, part: "original" | "derivative", file: Blob, token: string, csrfToken: string, onProgress: (loaded: number, total: number) => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/v1/admin/media/uploads/${encodeURIComponent(uploadId)}/${part}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.setRequestHeader("X-CSRF-Token", csrfToken);
    xhr.setRequestHeader("X-Upload-Token", token);
    xhr.upload.onprogress = (event) => onProgress(event.loaded, event.total || file.size);
    xhr.onload = () => {
      if (xhr.status === 204) resolve();
      else {
        let body: unknown = null;
        try { body = JSON.parse(xhr.responseText || "null"); } catch { /* The server returned an empty or non-JSON error. */ }
        const parsed = z.object({ code: z.string(), message: z.string() }).safeParse(body);
        reject(new PublicApiError(xhr.status, parsed.success ? parsed.data.message : "The media transfer failed.", parsed.success ? parsed.data.code : undefined));
      }
    };
    xhr.onerror = () => reject(new PublicApiError(0, "The connection interrupted the media transfer."));
    xhr.onabort = () => reject(new DOMException("The media transfer was cancelled.", "AbortError"));
    if (signal.aborted) { xhr.abort(); return; }
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

export function finalizeAdminMediaUpload(uploadId: string, token: string, csrfToken: string) {
  return request(`/api/v1/admin/media/uploads/${encodeURIComponent(uploadId)}/finalize`, AdminMediaUploadFinalizeSchema, {
    method: "POST", csrfToken, body: {},
  }, token);
}

export function cancelAdminMediaUpload(uploadId: string, token: string, csrfToken: string) {
  return request(`/api/v1/admin/media/uploads/${encodeURIComponent(uploadId)}/cancel`, AdminMediaUploadCancelSchema, {
    method: "POST", csrfToken, body: {},
  }, token);
}

export function reviewAdminMedia(id: string, body: unknown, csrfToken: string) {
  return request(`/api/v1/admin/media/${encodeURIComponent(id)}/review`, AdminMediaReviewResultSchema, { method: "POST", body: AdminMediaReviewInputSchema.parse(body), csrfToken });
}

export function adminMediaPreviewUrl(id: string) {
  return `/api/v1/admin/media/${encodeURIComponent(id)}/preview`;
}

export function getAdminPages(): Promise<AdminPagesResponse> {
  return request(pageAdminRoute(), AdminPagesResponseSchema);
}

export function getAdminPageRevisions(slug: string, locale: "th-TH" | "en"): Promise<AdminPageRevisions> {
  return request(`${pageAdminRoute()}/${encodeURIComponent(slug)}/revisions?locale=${locale}`, AdminPageRevisionsSchema);
}

export function createAdminPage(body: unknown, csrfToken: string) {
  return request(pageAdminRoute(), pageMutationSchema, { method: "POST", body, csrfToken });
}

export function editAdminPage(slug: string, body: unknown, csrfToken: string) {
  return request(`${pageAdminRoute()}/${encodeURIComponent(slug)}`, pageMutationSchema, { method: "PATCH", body, csrfToken });
}

export function transitionAdminPage(slug: string, action: "review" | "approve" | "publish", locale: "th-TH" | "en", expectedRevision: number, csrfToken: string) {
  return request(`${pageAdminRoute()}/${encodeURIComponent(slug)}/${action}`, pageMutationSchema, { method: "POST", body: { locale, expectedRevision }, csrfToken });
}

export function rollbackAdminPage(slug: string, locale: "th-TH" | "en", expectedRevision: number, targetRevision: number, csrfToken: string) {
  return request(`${pageAdminRoute()}/${encodeURIComponent(slug)}/rollback`, pageRollbackSchema, { method: "POST", body: { locale, expectedRevision, targetRevision }, csrfToken });
}

function pageAdminRoute() {
  return isLocalDevelopmentBrowser() ? "/api/v1/admin/pages" : "/api/v1/admin/protected/pages";
}

export function getAdminMenuRevisions(id: string, source: MenuEditorSource = "local_synthetic"): Promise<AdminMenuRevisions> {
  return request(menuPath(`/api/v1/admin/menu/items/${encodeURIComponent(id)}/revisions`, source), AdminMenuRevisionsSchema);
}

export function createAdminMenuItem(body: unknown, csrfToken: string, source: MenuEditorSource = "local_synthetic") {
  return request(menuPath("/api/v1/admin/menu/items", source), mutationSchema, { method: "POST", body, csrfToken });
}

export function editAdminMenuItem(id: string, body: unknown, csrfToken: string, source: MenuEditorSource = "local_synthetic") {
  return request(menuPath(`/api/v1/admin/menu/items/${encodeURIComponent(id)}`, source), mutationSchema, { method: "PATCH", body, csrfToken });
}

export function transitionAdminMenuItem(id: string, action: "review" | "approve" | "publish" | "archive", expectedRevision: number, csrfToken: string, source: MenuEditorSource = "local_synthetic") {
  return request(menuPath(`/api/v1/admin/menu/items/${encodeURIComponent(id)}/${action}`, source), mutationSchema, { method: "POST", body: { expectedRevision }, csrfToken });
}

export function rollbackAdminMenuItem(id: string, expectedRevision: number, targetRevision: number, csrfToken: string, source: MenuEditorSource = "local_synthetic") {
  return request(menuPath(`/api/v1/admin/menu/items/${encodeURIComponent(id)}/rollback`, source), rollbackSchema, { method: "POST", body: { expectedRevision, targetRevision }, csrfToken });
}

async function request<T>(path: string, schema: z.ZodType<T>, options: { method?: string; body?: unknown; csrfToken?: string } = {}, uploadToken?: string): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.csrfToken) headers.set("X-CSRF-Token", options.csrfToken);
  if (uploadToken) headers.set("X-Upload-Token", uploadToken);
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
