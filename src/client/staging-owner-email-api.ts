import { z } from "zod";
import { AdminSessionSchema } from "../../packages/contracts/src";
import { PublicApiError } from "./public-api";

const prefix = "/api/v1/auth/protected/owner/email-code/";
const enrollmentChallenge = z.object({ challengeId: z.string().uuid() });
const loginChallenge = enrollmentChallenge.extend({ requestId: z.string().uuid() });
export function stagingOwnerEmailRequest(body: object, csrf?: string) {
  // Override the Preview document's no-referrer policy only for these same-origin
  // POSTs. In particular, do not pass an explicitly empty referrer on WebKit.
  // At most the staging origin (never the page path) is sent as Referer.
  return {
    method: "POST", mode: "same-origin", credentials: "same-origin", cache: "no-store", redirect: "error",
    referrerPolicy: "origin",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...(csrf ? { "X-CSRF-Token": csrf } : {}) },
    body: JSON.stringify(body),
  } satisfies RequestInit;
}
async function post<T>(path: string, body: object, schema: z.ZodType<T>, csrf?: string): Promise<T> {
  if (window.location.origin !== "https://staging-nonna.admin-developer4562.workers.dev") throw new Error("Private staging owner verification only");
  const response = await fetch(prefix + path, stagingOwnerEmailRequest(body, csrf));
  if (!response.ok) throw new PublicApiError(response.status, "Owner verification is unavailable or could not be completed.");
  return schema.parse(await response.json());
}
export const requestStagingEmailEnrollment = () => post("enrollment/request", {}, enrollmentChallenge);
export const completeStagingEmailEnrollment = (challengeId: string, code: string, password: string, passwordConfirmation: string) =>
  post("enrollment/complete", { challengeId, code, password, passwordConfirmation }, z.object({ verified: z.literal(true), passwordCreated: z.literal(true) }));
export const requestStagingEmailLogin = (email: string, password: string) => post("login/request", { email, password }, loginChallenge);
export const completeStagingEmailLogin = (email: string, password: string, challengeId: string, requestId: string, code: string) =>
  post("login/complete", { email, password, challengeId, requestId, code }, AdminSessionSchema);
export const requestStagingEmailRevocation = (csrf: string) => post("revoke/request", {}, enrollmentChallenge, csrf);
export const completeStagingEmailRevocation = (csrf: string, challengeId: string, code: string) =>
  post("revoke/complete", { challengeId, code }, z.object({ revoked: z.literal(true) }), csrf);
