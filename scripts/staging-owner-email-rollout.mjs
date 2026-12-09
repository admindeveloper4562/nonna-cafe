// Staging workflow only. Return bindings for the existing atomic secret-file deploy.
import { createHash } from "node:crypto";

export const ownerEmailRolloutKeys = [
  "STAGING_OWNER_EMAIL_ENABLED", "STAGING_OWNER_EMAIL_DELIVERY_APPROVED",
  "STAGING_OWNER_EMAIL_RESEND_API_KEY", "STAGING_OWNER_EMAIL_CODE_KEY",
  "STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL",
];
export const ownerEmailTables = [
  "staging_owner_email_challenges", "staging_owner_email_factors", "staging_owner_email_sessions",
];
const hash = (value) => createHash("sha256").update(value).digest("hex");
const hex64 = /^[a-f0-9]{64}$/;
function requireEmailConfig(valid) {
  if (!valid) throw new Error("Staging owner email preflight failed");
}
export function ownerEmailRolloutBindings(input, context) {
  const [enable, approvalFlag, resendKey, codeKey, rawApproval] = ownerEmailRolloutKeys.map((key) => input[key] || "");
  requireEmailConfig(["", "false", "true"].includes(enable) && ["", "false", "true"].includes(approvalFlag));
  if (enable !== "true") return {};
  requireEmailConfig(context.ownerMfaRollout === "true" && context.profile === "owner-workspace"
    && context.website === "true" && approvalFlag === "true" && !context.legacyApproval);
  requireEmailConfig(typeof context.wallKey === "string" && hex64.test(context.wallKey)
    && typeof context.ownerKey === "string" && hex64.test(context.ownerKey)
    && typeof codeKey === "string" && hex64.test(codeKey)
    && typeof resendKey === "string" && /^re_[A-Za-z0-9_-]{12,200}$/.test(resendKey));
  requireEmailConfig(new Set([hash(context.wallKey), hash(context.ownerKey), hash(codeKey), hash(resendKey)]).size === 4);
  const output = {
    STAGING_OWNER_EMAIL_ENABLED: "true",
    STAGING_OWNER_EMAIL_DELIVERY_APPROVED: "true",
    STAGING_OWNER_EMAIL_RESEND_API_KEY: resendKey,
    STAGING_OWNER_EMAIL_CODE_KEY: codeKey,
  };
  if (rawApproval) {
    requireEmailConfig(typeof rawApproval === "string" && rawApproval.length <= 2048);
    let proof;
    try { proof = JSON.parse(rawApproval); } catch { requireEmailConfig(false); }
    requireEmailConfig(proof && Object.keys(proof).sort().join(",") === "approvalId,approved,email,expiresAt,issuedAt,origin"
      && proof.approved === true && proof.email === context.ownerAddress && proof.origin === context.origin
      && typeof proof.approvalId === "string" && /^[a-f0-9]{32}$/.test(proof.approvalId)
      && typeof proof.issuedAt === "string" && typeof proof.expiresAt === "string");
    const issued = Date.parse(proof.issuedAt), expires = Date.parse(proof.expiresAt), now = context.now ?? Date.now();
    requireEmailConfig(Number.isFinite(issued) && Number.isFinite(expires)
      && new Date(issued).toISOString() === proof.issuedAt && new Date(expires).toISOString() === proof.expiresAt
      && issued <= now && issued < expires && expires - issued <= 900_000);
    // An expired invite is absent, not renewed: never forward it or block
    // redeployment of the protected website and already-enrolled sign-in.
    if (now < expires) output.STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL = rawApproval;
  }
  return output;
}
