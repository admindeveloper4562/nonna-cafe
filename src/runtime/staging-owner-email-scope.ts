import type { RuntimeEnvironment } from "./environment-policy";
import { stagingOwnerOrigin } from "./staging-owner-enrollment";
import { sha256, stagingMfaScope } from "./staging-owner-mfa";
import { createResendAdapter } from "../providers/notification-adapters";
import type { EmailCodeDelivery } from "./staging-owner-email-code";

export type StagingOwnerEmailBindings = {
  STAGING_OWNER_EMAIL_ENABLED?: string;
  STAGING_OWNER_EMAIL_DELIVERY_APPROVED?: string;
  STAGING_OWNER_EMAIL_RESEND_API_KEY?: string;
  STAGING_OWNER_EMAIL_CODE_KEY?: string;
  STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL?: string;
};
export const stagingEmailBindingNames = ["STAGING_OWNER_EMAIL_ENABLED", "STAGING_OWNER_EMAIL_DELIVERY_APPROVED",
  "STAGING_OWNER_EMAIL_RESEND_API_KEY", "STAGING_OWNER_EMAIL_CODE_KEY", "STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL"] as const;
const hashPattern = /^[a-f0-9]{64}$/;
const approvalPattern = /^[a-f0-9]{32}$/;
type Approval = { id: string; expiresAt: string };
type Scope = { email: string; key: CryptoKey; keyId: string; wallHash: string; deliver: EmailCodeDelivery; approval?: Approval };
const scopes = new WeakMap<object, Scope>();

function enrollmentApproval(raw: string | undefined, email: string): Approval | undefined {
  if (!raw || raw.length > 2048) return;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (!value || Object.keys(value).sort().join(",") !== "approvalId,approved,email,expiresAt,issuedAt,origin"
      || value.approved !== true || value.email !== email || value.origin !== stagingOwnerOrigin
      || typeof value.approvalId !== "string" || !approvalPattern.test(value.approvalId)
      || typeof value.issuedAt !== "string" || typeof value.expiresAt !== "string") return;
    const issued = Date.parse(value.issuedAt), expires = Date.parse(value.expiresAt);
    if (!Number.isFinite(issued) || !Number.isFinite(expires) || new Date(issued).toISOString() !== value.issuedAt
      || new Date(expires).toISOString() !== value.expiresAt || issued > Date.now() || expires <= Date.now()
      || expires <= issued || expires - issued > 15 * 60_000) return;
    return { id: value.approvalId, expiresAt: value.expiresAt };
  } catch { return; }
}

// Called by the authenticated wrapper, after its existing staging MFA capability
// was granted. Never accept a request header or an ordinary environment flag alone.
export async function grantStagingOwnerEmail(env: RuntimeEnvironment, request: Request,
  bindings: StagingOwnerEmailBindings, fetcher: typeof fetch = fetch): Promise<boolean> {
  const mfa = stagingMfaScope(env);
  const rawKey = bindings.STAGING_OWNER_EMAIL_CODE_KEY;
  const apiKey = bindings.STAGING_OWNER_EMAIL_RESEND_API_KEY;
  if (!mfa || new URL(request.url).origin !== stagingOwnerOrigin || bindings.STAGING_OWNER_EMAIL_ENABLED !== "true"
    || bindings.STAGING_OWNER_EMAIL_DELIVERY_APPROVED !== "true" || !apiKey?.trim()
    || !rawKey || !hashPattern.test(rawKey)) return false;
  const keyId = await sha256(rawKey);
  if (keyId === mfa.keyId || keyId === mfa.wallHash || await sha256(apiKey) === keyId
    || await sha256(apiKey) === mfa.wallHash || await sha256(apiKey) === mfa.keyId) return false;
  const key = await crypto.subtle.importKey("raw", Uint8Array.from(rawKey.match(/../g) ?? [], b => Number.parseInt(b, 16)),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const deliver: EmailCodeDelivery = async message => {
    if (message.to !== mfa.email) throw new Error("Owner email scope mismatch");
    // Provider acceptance is not identity verification. Possession of the code is required.
    // No response artifacts are persisted or returned to the browser.
    const controller = new AbortController();
    const adapter = createResendAdapter({ deliveryEnabled: "true", apiKey, replyTo: mfa.email,
      fetcher: (resource, init) => fetcher(resource, { ...init, signal: controller.signal }) });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error("Staging owner email delivery timeout"));
        controller.abort();
      }, 8_000);
    });
    try {
      await Promise.race([deadline, adapter.sendEmail({ idempotencyKey: `staging-owner-email:${message.challengeId}`, to: [mfa.email],
        subject: "NONNA private staging verification", text: `Your ${message.purpose} code is ${message.code}. It expires in five minutes. Do not share this code.` })]);
    } finally {
      clearTimeout(timer);
    }
  };
  scopes.set(env, { email: mfa.email, key, keyId, wallHash: mfa.wallHash, deliver,
    approval: enrollmentApproval(bindings.STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL, mfa.email) });
  return true;
}
export function stagingEmailScope(env: RuntimeEnvironment): Scope | undefined {
  return env.APP_ENV === "staging" && stagingMfaScope(env) ? scopes.get(env) : undefined;
}
export async function stagingOwnerEmailSessionValid(env: RuntimeEnvironment & { DB?: D1Database },
  userId: string, email: string, sessionId: string): Promise<boolean> {
  const scope = stagingEmailScope(env);
  if (!scope || !env.DB || email !== scope.email) return false;
  try {
    return Boolean(await env.DB.prepare(`SELECT 1 AS valid FROM staging_owner_email_sessions proof
      JOIN staging_owner_email_factors factor ON factor.user_id=proof.user_id AND factor.factor_id=proof.factor_id
      JOIN users owner ON owner.id=proof.user_id JOIN account_auth_credentials credential ON credential.user_id=owner.id
      JOIN protected_owner_bootstrap bootstrap ON bootstrap.user_id=owner.id AND bootstrap.completed_at IS NOT NULL
      JOIN protected_auth_identities identity ON identity.user_id=owner.id AND identity.auth_method='email_password' AND identity.is_synthetic=0
      JOIN sessions session ON session.id=proof.session_id AND session.user_id=owner.id AND session.auth_method='email_password'
      JOIN staging_owner_email_challenges challenge ON challenge.id=proof.challenge_id AND challenge.owner_id=owner.id
      WHERE proof.session_id=? AND owner.id=? AND owner.email=? AND owner.role='owner' AND owner.status='active'
        AND owner.is_synthetic=0 AND owner.auth_provider='development' AND factor.key_id=? AND factor.revoked_at IS NULL
        AND proof.wall_hash=? AND proof.credential_revision=credential.revision AND proof.user_revision=owner.revision
        AND challenge.delivered=1 AND challenge.consumed=1 AND challenge.operation_id=proof.session_id
        AND session.revoked_at IS NULL AND session.expires_at>? AND identity.activated_at IS NOT NULL
        AND credential.email_verified_at IS NOT NULL AND credential.password_hash IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role='owner' AND other.id<>owner.id)
        AND NOT EXISTS (SELECT 1 FROM staging_owner_mfa totp WHERE totp.user_id=owner.id AND (totp.verified_at IS NOT NULL OR totp.revoked_at IS NOT NULL))`)
      .bind(sessionId, userId, email, scope.keyId, scope.wallHash, new Date().toISOString()).first());
  } catch { return false; }
}
