import { Hono } from "hono";
import { z } from "zod";
import { EmployeeIdSchema, EmployeePinSchema } from "../../packages/contracts/src";
import {
  apiFailure, digest, getActor, getProtectedActor, isLocalDevelopment, protectedExecutionEnabled, randomToken,
  sameOrigin, sessionCookie, sessionProfile, validCsrf, type Actor, type RequestContext, type RequestEnvironment,
} from "./auth";
import {
  authEmailLiveDeliveryAuthorized,
  isolatedOwnerBootstrapEmailSinkAuthorized,
  productionOwnerAccessAuthorized,
  productionOwnerBootstrapAuthorized,
  productionOwnerBootstrapEmailAuthorized,
} from "../runtime/environment-policy";
import { constantTimeEqual, deriveSecretHash, fromHex, toHex } from "./employee-auth";
import { stagingOwnerProof, type StagingOwnerProof } from "../runtime/staging-owner-enrollment";
import { base32, decryptFactor, encryptFactor, generateRecoveryCodes, matchingStep, readFactor, recoveryDigest,
  reserveFactorAttempt, stagingMfaScope, type Factor } from "../runtime/staging-owner-mfa";
import { completeEmailEnrollment, emailEnrollmentSchema, emailLoginCompletionFields, emailOwnerLogin, emailOwnerRevocation, emailRevocationSchema, requestEmailEnrollment } from "./staging-owner-email-auth";
import { stagingEmailScope } from "../runtime/staging-owner-email-scope";
import { readBoundedJsonBody } from "./request-body";
import { createResendAdapter, ProviderAdapterError } from "../providers/notification-adapters";

const passwordIterations = 200_000;
const sessionSeconds = 12 * 60 * 60;
const tokenLifetimeMs = 15 * 60 * 1000;
const resendCooldownMs = 60 * 1000;
const issuanceWindowMs = 60 * 60 * 1000;
const issuanceLimit = 5;
const loginCooldownMs = 5 * 60 * 1000;
const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
const passwordSchema = z.string().min(12).max(128);
const passwordSetupSchema = z.object({ password: passwordSchema, passwordConfirmation: passwordSchema }).strict();
const emailRequestSchema = z.object({ email: emailSchema }).strict();
const managerEmailVerificationRequestSchema = z.object({ employeeId: EmployeeIdSchema }).strict();
const managerEmailChangeRequestSchema = z.object({ email: emailSchema }).strict();
const ownerBootstrapRequestSchema = z.object({}).strict();
const ownerBootstrapCompletionSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/), password: passwordSchema, passwordConfirmation: passwordSchema,
}).strict();
const stagingOwnerCompletionSchema = ownerBootstrapCompletionSchema.extend({ totp: z.string().regex(/^\d{6}$/).optional() });
const passwordLoginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) }).strict();
const stagingPasswordLoginSchema = passwordLoginSchema.extend({ mfaCode: z.string().regex(/^(?:[0-9]{6}|[a-f0-9]{32})$/).optional() });
const passwordRecoverySchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password: passwordSchema, passwordConfirmation: passwordSchema }).strict();
const tokenSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const managerPinRecoverySchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), pin: EmployeePinSchema, pinConfirmation: EmployeePinSchema }).strict();

type AuthEmailMessage = { idempotencyKey: string; to: string[]; subject: string; text: string };
type AuthEmailSink = { sendEmail(message: AuthEmailMessage): Promise<{ accepted: true }> };
type AuthEmailBindings = Env & {
  AUTH_EMAIL_SINK?: AuthEmailSink;
  AUTH_EMAIL_FETCHER?: typeof fetch;
  AUTH_EMAIL_LIVE_ENABLED?: string;
  TEST_AUTH_EMAIL_SINK_ENABLED?: string;
  PROTECTED_OWNER_EMAIL?: string;
  RESEND_DELIVERY_ENABLED?: string;
  RESEND_API_KEY?: string;
  RESEND_REPLY_TO?: string;
};
type AuthEmailDelivery = { deliveryStatus: "delivered" | "provider_accepted"; providerRequestId: string | null };
type AuthPurpose = "account_email_verification" | "account_password_recovery" | "manager_email_verification" | "manager_pin_recovery";
type AuthUser = {
  id: string; email: string; role: "owner" | "marketing" | "manager"; revision: number; isSynthetic?: number;
  verifiedEmailHash?: string | null; emailVerifiedAt?: string | null;
};
type AuthEmployee = { id: string; revision: number };
type AuthTokenRow = {
  id: string; userId: string; employeeRecordId: string | null; purpose: AuthPurpose;
  emailHash: string; userRevision: number; employeeRevision: number | null; expiresAt: string;
  consumedAt: string | null; revokedAt: string | null; deliveryStatus: "pending" | "provider_accepted" | "delivered" | "failed";
  email: string; userStatus: string; authProvider: string; role: string; currentUserRevision: number;
  isSynthetic: number; userIsSynthetic: number;
  verifiedEmailHash: string | null; verifiedAt: string | null; credentialRevision: number | null; employeeStatus: string | null;
  employeeClassification: string | null; currentEmployeeRevision: number | null;
  emailChangeRequestId: string | null; pendingEmailHash: string | null; emailChangeExpiresAt: string | null;
};

const localMailbox: Array<AuthEmailMessage & { createdAt: number }> = [];
export const credentialAuthApi = new Hono<RequestEnvironment>();

credentialAuthApi.get("/dev/mailbox", async (context) => {
  if (!isLocalDevelopment(context)) return notFound(context);
  const email = emailSchema.safeParse(context.req.query("email"));
  if (!email.success) return apiFailure(context, "INVALID_REQUEST", "Enter a development mailbox address.", 422);
  const actor = await getActor(context);
  if (!actor || actor.user.email.trim().toLowerCase() !== email.data) return notFound(context);
  pruneMailbox();
  const messages = localMailbox.filter((message) => message.to.includes(email.data));
  for (let index = localMailbox.length - 1; index >= 0; index -= 1) {
    if (localMailbox[index]?.to.includes(email.data)) localMailbox.splice(index, 1);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ messages: messages.map(({ createdAt, ...message }) => ({ ...message, createdAt: new Date(createdAt).toISOString() })) });
});

credentialAuthApi.post("/dev/password/setup", async (context) => {
  const actor = await localActor(context, true);
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner" && actor.user.role !== "marketing") return forbidden(context);
  const input = await readInput(context, passwordSetupSchema);
  if (input instanceof Response) return input;
  if (input.password !== input.passwordConfirmation) return apiFailure(context, "INVALID_REQUEST", "Password confirmation must match.", 422);
  const db = context.env.DB!;
  const current = await db.prepare(`SELECT id, email, role, revision, is_synthetic AS isSynthetic FROM users
    WHERE id = ? AND status = 'active' AND auth_provider = 'development' AND is_synthetic = 1
      AND role IN ('owner', 'marketing')`)
    .bind(actor.user.id).first<AuthUser>();
  if (!current) return apiFailure(context, "FORBIDDEN", "This local account cannot use email and password sign-in.", 403);
  const existing = await db.prepare("SELECT password_hash AS passwordHash FROM account_auth_credentials WHERE user_id = ?")
    .bind(current.id).first<{ passwordHash: string | null }>();
  if (existing?.passwordHash) return apiFailure(context, "CONFLICT", "Use password recovery to replace the existing local password.", 409);
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = toHex(saltBytes);
  const hash = await deriveSecretHash(input.password, saltBytes, passwordIterations);
  const now = new Date().toISOString();
  const result = await db.prepare(`INSERT INTO account_auth_credentials
      (user_id, password_salt, password_hash, password_iterations, updated_at)
    SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND role = ? AND revision = ?
      AND status = 'active' AND auth_provider = 'development')`)
    .bind(current.id, salt, hash, passwordIterations, now, current.id, actor.user.role, current.revision).run();
  if (result.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The local account changed. Reload and try again.", 409);
  await audit(context, current.id, "auth.password.created", current.id, { role: current.role }, now);
  await issueToken(context, current, "account_email_verification");
  return accepted(context);
});

credentialAuthApi.post("/dev/email/verification/request", async (context) => {
  const actor = await localActor(context, true);
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner" && actor.user.role !== "marketing") return forbidden(context);
  const user = await loadUser(context, actor.user.id, ["owner", "marketing"]);
  if (user) await issueToken(context, user, "account_email_verification");
  return accepted(context);
});

credentialAuthApi.post("/protected/email/verification/request", async (context) => {
  if (!await protectedPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Email verification is temporarily unavailable.", 503);
  const input = await readInput(context, emailRequestSchema);
  if (input instanceof Response) return input;
  const user = await context.env.DB.prepare(`SELECT user.id, user.email, user.role, user.revision,
      user.is_synthetic AS isSynthetic,
      credential.verified_email_hash AS verifiedEmailHash, credential.email_verified_at AS emailVerifiedAt
    FROM users user JOIN account_auth_credentials credential ON credential.user_id = user.id
    WHERE lower(user.email) = ? AND user.status = 'active' AND user.auth_provider = 'development'
      AND user.is_synthetic = 0 AND user.role IN ('owner', 'marketing')
      AND credential.password_hash IS NOT NULL LIMIT 1`)
    .bind(input.email).first<AuthUser>();
  if (user && !await emailMatches(context, user.id, user.email)) await issueToken(context, user, "account_email_verification");
  return accepted(context);
});

credentialAuthApi.post("/protected/owner/bootstrap/request", async (context) => {
  if (!await ownerBootstrapRequestPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Owner setup is temporarily unavailable.", 503);
  const input = await readInput(context, ownerBootstrapRequestSchema);
  if (input instanceof Response) return input;
  const previewProof = stagingOwnerProof(context.env);
  if (previewProof && (!stagingMfaScope(context.env) || stagingMfaScope(context.env)?.keyId === previewProof.tokenHash
    || previewProof.expiresAt <= new Date().toISOString())) return notFound(context);
  const configured = emailSchema.safeParse(previewProof?.email ?? (context.env as AuthEmailBindings).PROTECTED_OWNER_EMAIL);
  if (!configured.success) return accepted(context);

  const db = context.env.DB;
  if (previewProof) {
    // An incomplete schema must not leave even a pending owner claim behind.
    try {
      await db.prepare(`SELECT 1 FROM staging_owner_mfa factor LEFT JOIN staging_owner_mfa_recovery recovery
        ON recovery.user_id = factor.user_id LEFT JOIN staging_owner_mfa_sessions session ON session.user_id = factor.user_id LIMIT 1`).first();
    } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Owner enrollment is unavailable.", 503); }
  }
  const email = configured.data;
  const emailHash = await digest(email);
  const singleOwner = previewProof ? "AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role = 'owner' AND other.id <> user.id)" : "";
  let user = await db.prepare(`SELECT user.id, user.email, user.role, user.revision,
      user.is_synthetic AS isSynthetic, credential.verified_email_hash AS verifiedEmailHash,
      credential.email_verified_at AS emailVerifiedAt
    FROM protected_owner_bootstrap bootstrap JOIN users user ON user.id = bootstrap.user_id
    JOIN account_auth_credentials credential ON credential.user_id = user.id
    WHERE bootstrap.singleton_id = 1 AND bootstrap.email_hash = ? AND bootstrap.completed_at IS NULL
      AND lower(user.email) = ? AND user.role = 'owner' AND user.status = 'active' AND user.is_synthetic = 0
      AND credential.password_hash IS NULL ${singleOwner} LIMIT 1`)
    .bind(emailHash, email).first<AuthUser>();

  if (!user) {
    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
      const result = await db.batch([
        db.prepare(`INSERT INTO users (id, email, display_name, role, status, auth_provider, provider_subject,
            created_at, updated_at, is_synthetic)
          SELECT ?, ?, 'Owner', 'owner', 'active', 'development', NULL, ?, ?, 0
          WHERE NOT EXISTS (SELECT 1 FROM protected_owner_bootstrap WHERE singleton_id = 1)
            AND NOT EXISTS (SELECT 1 FROM protected_auth_identities identity JOIN users existing ON existing.id = identity.user_id
              WHERE existing.role = 'owner' AND identity.auth_method = 'email_password'
                AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL)
            AND NOT EXISTS (SELECT 1 FROM users existing WHERE lower(existing.email) = ?)
            ${previewProof ? "AND NOT EXISTS (SELECT 1 FROM users existing WHERE existing.role = 'owner')" : ""}`)
          .bind(userId, email, now, now, email),
        db.prepare(`INSERT INTO account_auth_credentials (user_id, updated_at)
          SELECT ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ? AND role = 'owner' AND is_synthetic = 0
            AND status = 'active' AND auth_provider = 'development')`)
          .bind(userId, now, userId),
        db.prepare(`INSERT INTO protected_owner_bootstrap (singleton_id, user_id, email_hash, requested_at)
          SELECT 1, ?, ?, ? WHERE EXISTS (SELECT 1 FROM account_auth_credentials WHERE user_id = ?
            AND password_hash IS NULL AND email_verified_at IS NULL)`)
          .bind(userId, emailHash, now, userId),
        auditStatement(context, null, "auth.owner.bootstrap.requested", userId,
          { emailHash }, now, "SELECT 1 FROM protected_owner_bootstrap WHERE singleton_id = 1 AND user_id = ?", [userId]),
      ]);
      if (result[0]?.meta.changes === 1 && result[1]?.meta.changes === 1 && result[2]?.meta.changes === 1) {
        user = { id: userId, email, role: "owner", revision: 1, isSynthetic: 0 };
      }
    } catch {
      // Keep the first-owner endpoint generic when another request wins the singleton claim.
    }
    if (!user) {
      user = await db.prepare(`SELECT user.id, user.email, user.role, user.revision,
          user.is_synthetic AS isSynthetic, credential.verified_email_hash AS verifiedEmailHash,
          credential.email_verified_at AS emailVerifiedAt
        FROM protected_owner_bootstrap bootstrap JOIN users user ON user.id = bootstrap.user_id
        JOIN account_auth_credentials credential ON credential.user_id = user.id
        WHERE bootstrap.singleton_id = 1 AND bootstrap.email_hash = ? AND bootstrap.completed_at IS NULL
          AND lower(user.email) = ? AND user.role = 'owner' AND user.status = 'active' AND user.is_synthetic = 0
          AND credential.password_hash IS NULL ${singleOwner} LIMIT 1`)
        .bind(emailHash, email).first<AuthUser>();
    }
  }

  if (user) {
    if (previewProof) await registerStagingOwnerProof(context, user, previewProof);
    else await issueToken(context, user, "account_email_verification", undefined, "owner_bootstrap");
  }
  return accepted(context);
});

credentialAuthApi.post("/dev/email/verification/complete", (context) => completeEmailVerification(context, true));
credentialAuthApi.post("/protected/email/verification/complete", (context) => completeEmailVerification(context, false));
credentialAuthApi.post("/protected/owner/bootstrap/complete", completeOwnerBootstrap);
credentialAuthApi.post("/protected/owner/bootstrap/prepare", prepareStagingOwnerFactor);

async function prepareStagingOwnerFactor(context: RequestContext) {
  const proof = stagingOwnerProof(context.env);
  const scope = stagingMfaScope(context.env);
  const db = context.env.DB;
  if (!proof || !scope || !db || scope.keyId === proof.tokenHash || !await protectedPost(context)) return notFound(context);
  const input = await readInput(context, tokenSchema);
  if (input instanceof Response) return input;
  if (!await reserveStagingOwnerAttempt(context, proof)) return apiFailure(context, "RATE_LIMITED", "Owner enrollment is unavailable or temporarily limited.", 429);
  if (!constantTimeEqual(await digest(input.token), proof.tokenHash)) return expired(context);
  const token = await loadToken(context, input.token, "account_email_verification", 0);
  if (!token || token.role !== "owner" || token.email !== proof.email || token.expiresAt !== proof.expiresAt
    || !await tokenIsCurrent(token)) return expired(context);
  const delivered = await db.prepare(`SELECT 1 AS delivered FROM audit_events WHERE action = 'auth.owner.bootstrap.operator_delivery_recorded'
    AND entity_type = 'auth_email_token' AND entity_id = ?`).bind(token.id).first<{ delivered: number }>();
  if (!delivered) return expired(context);
  const secret = crypto.getRandomValues(new Uint8Array(20));
  const factorId = crypto.randomUUID();
  const encrypted = await encryptFactor(scope, token.userId, factorId, secret);
  const now = new Date().toISOString();
  try {
    await db.prepare(`INSERT INTO staging_owner_mfa (user_id, factor_id, proof_token_id, key_id, nonce_hex, ciphertext_hex, expires_at)
      SELECT owner.id, ?, ?, ?, ?, ?, ? FROM users owner
      JOIN protected_owner_bootstrap bootstrap ON bootstrap.user_id = owner.id AND bootstrap.completed_at IS NULL
      JOIN account_auth_credentials credential ON credential.user_id = owner.id AND credential.password_hash IS NULL
      JOIN auth_email_tokens token ON token.user_id = owner.id AND token.id = ? AND token.user_revision = owner.revision
      WHERE owner.id = ? AND owner.email = ? AND owner.role = 'owner' AND owner.status = 'active' AND owner.is_synthetic = 0
        AND token.token_hash = ? AND token.purpose = 'account_email_verification' AND token.is_synthetic = 0
        AND token.delivery_status = 'delivered' AND token.consumed_at IS NULL AND token.revoked_at IS NULL AND token.expires_at > ?
        AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role = 'owner' AND other.id <> owner.id)
      ON CONFLICT(user_id) DO UPDATE SET factor_id = excluded.factor_id, proof_token_id = excluded.proof_token_id,
        key_id = excluded.key_id, nonce_hex = excluded.nonce_hex, ciphertext_hex = excluded.ciphertext_hex, expires_at = excluded.expires_at
      WHERE staging_owner_mfa.verified_at IS NULL AND staging_owner_mfa.revoked_at IS NULL
        AND staging_owner_mfa.proof_token_id <> excluded.proof_token_id
        AND EXISTS (SELECT 1 FROM auth_email_tokens previous WHERE previous.id = staging_owner_mfa.proof_token_id
          AND (previous.revoked_at IS NOT NULL OR previous.expires_at <= ?))`)
      .bind(factorId, token.id, scope.keyId, encrypted.nonce, encrypted.ciphertext, proof.expiresAt, token.id, token.userId,
        proof.email, proof.tokenHash, now, now).run();
    const factor = await readFactor(db, token.userId);
    if (!factor || factor.verifiedAt || factor.revokedAt || factor.proofTokenId !== token.id || factor.expiresAt <= new Date().toISOString()) return expired(context);
    const current = await decryptFactor(scope, factor);
    if (!current) return expired(context);
    context.header("Cache-Control", "no-store");
    // Only the owner who proved possession of the independent challenge sees the seed.
    // Never put it in a URL, an audit record, storage, or a third-party QR service.
    return context.json({ secret: base32(current), algorithm: "SHA1", digits: 6, period: 30 });
  } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Owner enrollment is unavailable.", 503); }
}


credentialAuthApi.post("/protected/manager/email-verification/request", async (context) => {
  if (!await protectedPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Email verification is temporarily unavailable.", 503);
  const input = await readInput(context, managerEmailVerificationRequestSchema);
  if (input instanceof Response) return input;
  const subject = await context.env.DB.prepare(`SELECT user.id, user.email, user.role, user.revision,
      user.is_synthetic AS isSynthetic, employee.id AS employeeId, employee.revision AS employeeRevision
    FROM employee_records employee JOIN users user ON user.id = employee.user_id
    JOIN employee_auth_credentials pin ON pin.employee_record_id = employee.id
    JOIN account_auth_credentials credential ON credential.user_id = user.id
    WHERE employee.employee_id = ? AND employee.classification = 'M' AND employee.is_synthetic = 0
      AND employee.employment_status NOT IN ('resigned', 'suspended')
      AND user.role = 'manager' AND user.status = 'active' AND user.auth_provider = 'development'
      AND user.is_synthetic = 0 AND user.email = employee.email
      AND pin.activated_at IS NOT NULL AND pin.pin_hash IS NOT NULL
      AND credential.password_hash IS NULL LIMIT 1`)
    .bind(input.employeeId).first<AuthUser & { employeeId: string; employeeRevision: number }>();
  if (subject && !await emailMatches(context, subject.id, subject.email)) {
    await issueToken(context, subject, "manager_email_verification", {
      id: subject.employeeId, revision: subject.employeeRevision,
    });
  }
  return accepted(context);
});

credentialAuthApi.post("/protected/employees/:id/email-change/request", async (context) => {
  const actor = await getProtectedActor(context, String(context.env.PROTECTED_EMPLOYEE_ROSTER_ENABLED) === "true",
    "employees:write", true, "configuration");
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can request a manager email change.", 403);
  const input = await readInput(context, managerEmailChangeRequestSchema);
  if (input instanceof Response) return input;
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Email verification is temporarily unavailable.", 503);

  const current = await context.env.DB.prepare(`SELECT user.id, user.email, user.role, user.revision,
      user.is_synthetic AS isSynthetic, employee.id AS employeeId, employee.employee_id AS employeeCode,
      employee.revision AS employeeRevision, credential.verified_email_hash AS verifiedEmailHash,
      credential.email_verified_at AS emailVerifiedAt
    FROM employee_records employee JOIN users user ON user.id = employee.user_id
    JOIN account_auth_credentials credential ON credential.user_id = user.id
    JOIN protected_auth_identities identity ON identity.user_id = user.id
      AND identity.auth_method = 'employee_pin' AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL
    WHERE employee.id = ? AND employee.classification = 'M' AND employee.is_synthetic = 0
      AND employee.employment_status NOT IN ('resigned', 'suspended')
      AND user.role = 'manager' AND user.status = 'active' AND user.auth_provider = 'development' AND user.is_synthetic = 0
      AND employee.email = user.email AND credential.email_verified_at IS NOT NULL LIMIT 1`)
    .bind(context.req.param("id")).first<AuthUser & { employeeId: string; employeeCode: string; employeeRevision: number }>();
  if (!current || !current.emailVerifiedAt || !current.verifiedEmailHash
    || !constantTimeEqual(current.verifiedEmailHash, await digest(current.email.trim().toLowerCase()))) {
    return apiFailure(context, "NOT_FOUND", "The verified manager account was not found.", 404);
  }
  if (input.email === current.email.trim().toLowerCase()) {
    return apiFailure(context, "INVALID_REQUEST", "Choose a different manager email address.", 422);
  }
  const collision = await context.env.DB.prepare(`SELECT 1 AS present FROM users WHERE lower(email) = ? AND id <> ?
      UNION ALL SELECT 1 FROM employee_records WHERE lower(email) = ? AND id <> ?
      UNION ALL SELECT 1 FROM employee_email_change_requests WHERE lower(pending_email) = ?
        AND completed_at IS NULL AND revoked_at IS NULL AND employee_record_id <> ? LIMIT 1`)
    .bind(input.email, current.id, input.email, current.employeeId, input.email, current.employeeId)
    .first<{ present: number }>();
  if (collision) return apiFailure(context, "CONFLICT", "That email address is already assigned to another account.", 409);

  const now = new Date();
  const requestedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + tokenLifetimeMs).toISOString();
  const pendingEmailHash = await digest(input.email);
  const changeId = crypto.randomUUID();
  try {
    const writes = await context.env.DB.batch([
      context.env.DB.prepare(`UPDATE employee_email_change_requests SET pending_email = NULL, revoked_at = ?
        WHERE employee_record_id = ? AND completed_at IS NULL AND revoked_at IS NULL`)
        .bind(requestedAt, current.employeeId),
      context.env.DB.prepare(`INSERT INTO employee_email_change_requests
        (id, employee_record_id, user_id, pending_email, pending_email_hash, employee_revision, user_revision,
         requested_by, requested_at, expires_at, is_synthetic)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0 WHERE EXISTS (
          SELECT 1 FROM employee_records employee JOIN users user ON user.id = employee.user_id
          WHERE employee.id = ? AND employee.revision = ? AND employee.user_id = ? AND employee.email = ?
            AND employee.classification = 'M' AND employee.is_synthetic = 0
            AND user.revision = ? AND user.email = ? AND user.is_synthetic = 0 AND user.role = 'manager'
            AND user.status = 'active' AND user.auth_provider = 'development')
          AND NOT EXISTS (SELECT 1 FROM users WHERE lower(email) = ? AND id <> ?)
          AND NOT EXISTS (SELECT 1 FROM employee_records WHERE lower(email) = ? AND id <> ?)`)
        .bind(changeId, current.employeeId, current.id, input.email, pendingEmailHash, current.employeeRevision,
          current.revision, actor.user.id, requestedAt, expiresAt, current.employeeId, current.employeeRevision,
          current.id, current.email, current.revision, current.email, input.email, current.id, input.email, current.employeeId),
      auditStatement(context, actor.user.id, "employee.email.change.requested", current.employeeId,
        { employeeId: current.employeeCode, pendingEmailHash }, requestedAt,
        "SELECT 1 FROM employee_email_change_requests WHERE id = ? AND user_id = ? AND pending_email_hash = ?",
        [changeId, current.id, pendingEmailHash], "employee_record"),
    ]);
    if (writes[1]?.meta.changes !== 1 || writes[2]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The manager account changed. Reload the employee record and try again.", 409);
    }
  } catch {
    return apiFailure(context, "CONFLICT", "The manager email change could not be reserved safely.", 409);
  }

  const delivered = await issueToken(context, current, "manager_email_verification",
    { id: current.employeeId, revision: current.employeeRevision }, "authenticated", input.email);
  if (!delivered) {
    const failedAt = new Date().toISOString();
    await context.env.DB.prepare(`UPDATE employee_email_change_requests SET pending_email = NULL, revoked_at = ?
      WHERE id = ? AND completed_at IS NULL AND revoked_at IS NULL`).bind(failedAt, changeId).run().catch(() => undefined);
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The approved email delivery path is unavailable. No account email was changed.", 503);
  }
  context.header("Cache-Control", "no-store");
  return accepted(context);
});

async function completeEmailVerification(context: RequestContext, syntheticOnly: boolean) {
  if (syntheticOnly ? !await localPost(context) : !await protectedPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Email verification is temporarily unavailable.", 503);
  const input = await readInput(context, tokenSchema);
  if (input instanceof Response) return input;
  const isSynthetic = syntheticOnly ? 1 : 0;
  const token = await loadToken(context, input.token, "account_email_verification", isSynthetic)
    ?? await loadToken(context, input.token, "manager_email_verification", isSynthetic);
  if (!token || !await tokenIsCurrent(token, false)) return expired(context);
  let managerEmployee: AuthEmployee | null = null;
  if (token.purpose === "manager_email_verification") {
    const { employeeRecordId, employeeRevision } = token;
    if (token.role !== "manager" || !employeeRecordId?.trim() || employeeRevision === null
      || !Number.isSafeInteger(employeeRevision) || employeeRevision <= 0 || token.employeeClassification !== "M") return expired(context);
    managerEmployee = { id: employeeRecordId, revision: employeeRevision };
  }
  if (!syntheticOnly && await context.env.DB.prepare(`SELECT 1 AS pending FROM protected_owner_bootstrap
      WHERE user_id = ? AND email_hash = ? AND completed_at IS NULL`)
    .bind(token.userId, token.emailHash).first<{ pending: number }>()) return expired(context);
  const now = new Date().toISOString();
  const statements = [
    context.env.DB!.prepare(`UPDATE account_auth_credentials SET verified_email_hash = ?, email_verified_at = ?,
      revision = revision + 1, updated_at = ? WHERE user_id = ? AND revision = ? AND EXISTS (
        SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at IS NULL AND revoked_at IS NULL
          AND delivery_status IN ('delivered', 'provider_accepted') AND expires_at > ? AND user_revision = ?)`)
      .bind(token.emailHash, now, now, token.userId, token.credentialRevision, token.id, now, token.userRevision),
    context.env.DB!.prepare(`UPDATE auth_email_tokens SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL
      AND revoked_at IS NULL AND delivery_status IN ('delivered', 'provider_accepted') AND expires_at > ?
      AND EXISTS (SELECT 1 FROM account_auth_credentials WHERE user_id = ? AND verified_email_hash = ? AND email_verified_at = ?)`)
      .bind(now, token.id, now, token.userId, token.emailHash, now),
  ];
  let emailChangeIndexes: { user: number; employee: number; request: number } | null = null;
  if (managerEmployee && token.emailChangeRequestId && token.pendingEmailHash) {
    const start = statements.length;
    statements.push(context.env.DB.prepare(`UPDATE users SET email = (
        SELECT pending_email FROM employee_email_change_requests WHERE id = ? AND pending_email_hash = ?
          AND expires_at > ? AND completed_at IS NULL AND revoked_at IS NULL), revision = revision + 1, updated_at = ?
      WHERE id = ? AND revision = ? AND email = ? AND EXISTS (
        SELECT 1 FROM employee_email_change_requests change WHERE change.id = ? AND change.user_id = users.id
          AND change.pending_email_hash = ? AND change.user_revision = ? AND change.expires_at > ?
          AND change.completed_at IS NULL AND change.revoked_at IS NULL
          AND EXISTS (SELECT 1 FROM auth_email_tokens emailToken WHERE emailToken.id = ?
            AND emailToken.consumed_at = ? AND emailToken.email_hash = change.pending_email_hash))`)
      .bind(token.emailChangeRequestId, token.pendingEmailHash, now, now, token.userId, token.userRevision,
        token.email, token.emailChangeRequestId, token.pendingEmailHash, token.userRevision, now, token.id, now));
    statements.push(context.env.DB.prepare(`UPDATE employee_records SET email = (
        SELECT pending_email FROM employee_email_change_requests WHERE id = ? AND pending_email_hash = ?
          AND expires_at > ? AND completed_at IS NULL AND revoked_at IS NULL), revision = revision + 1, updated_at = ?
      WHERE id = ? AND user_id = ? AND revision = ? AND email = ? AND EXISTS (
        SELECT 1 FROM employee_email_change_requests change WHERE change.id = ? AND change.employee_record_id = employee_records.id
          AND change.pending_email_hash = ? AND change.employee_revision = ? AND change.expires_at > ?
          AND change.completed_at IS NULL AND change.revoked_at IS NULL
          AND EXISTS (SELECT 1 FROM auth_email_tokens emailToken WHERE emailToken.id = ?
            AND emailToken.consumed_at = ? AND emailToken.email_hash = change.pending_email_hash))`)
      .bind(token.emailChangeRequestId, token.pendingEmailHash, now, now, managerEmployee.id, token.userId,
        managerEmployee.revision, token.email, token.emailChangeRequestId, token.pendingEmailHash, managerEmployee.revision,
        now, token.id, now));
    statements.push(context.env.DB.prepare(`UPDATE employee_email_change_requests SET pending_email = NULL, completed_at = ?
      WHERE id = ? AND user_id = ? AND employee_record_id = ? AND pending_email_hash = ?
        AND user_revision = ? AND employee_revision = ? AND expires_at > ? AND completed_at IS NULL AND revoked_at IS NULL
        AND EXISTS (SELECT 1 FROM users WHERE id = ? AND lower(email) = (
          SELECT lower(email) FROM employee_records WHERE id = employee_email_change_requests.employee_record_id))
        AND EXISTS (SELECT 1 FROM employee_records WHERE id = employee_email_change_requests.employee_record_id
          AND lower(email) = (SELECT lower(email) FROM users WHERE id = employee_email_change_requests.user_id))`)
      .bind(now, token.emailChangeRequestId, token.userId, managerEmployee.id, token.pendingEmailHash,
        token.userRevision, managerEmployee.revision, now, token.userId));
    statements.push(context.env.DB.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
      .bind(now, token.userId));
    statements.push(auditStatement(context, token.userId, "employee.email.changed", managerEmployee.id,
      { emailHash: token.pendingEmailHash }, now,
      "SELECT 1 FROM employee_email_change_requests WHERE id = ? AND completed_at = ?",
      [token.emailChangeRequestId, now], "employee_record"));
    emailChangeIndexes = { user: start, employee: start + 1, request: start + 2 };
  }
  if (!syntheticOnly && token.purpose === "account_email_verification") statements.push(context.env.DB.prepare(`INSERT OR IGNORE INTO protected_auth_identities
      (user_id, auth_method, is_synthetic, created_at, activated_at)
    SELECT ?, 'email_password', 0, ?, ? WHERE EXISTS (
      SELECT 1 FROM users user JOIN account_auth_credentials credential ON credential.user_id = user.id
      WHERE user.id = ? AND user.status = 'active' AND user.is_synthetic = 0
        AND user.role IN ('owner', 'marketing') AND credential.password_hash IS NOT NULL
        AND credential.email_verified_at = ? AND credential.verified_email_hash = ?)`)
    .bind(token.userId, now, now, token.userId, now, token.emailHash));
  else if (!syntheticOnly && managerEmployee) statements.push(context.env.DB.prepare(`INSERT OR IGNORE INTO protected_auth_identities
      (user_id, auth_method, is_synthetic, created_at, activated_at)
    SELECT ?, 'employee_pin', 0, ?, ? WHERE EXISTS (
      SELECT 1 FROM users user JOIN account_auth_credentials recovery ON recovery.user_id = user.id
      JOIN employee_records employee ON employee.user_id = user.id
      JOIN employee_auth_credentials pin ON pin.employee_record_id = employee.id
      WHERE user.id = ? AND user.role = 'manager' AND user.status = 'active' AND user.is_synthetic = 0
        AND user.auth_provider = 'development' AND user.email = employee.email
        AND recovery.email_verified_at = ? AND recovery.verified_email_hash = ?
        AND employee.id = ? AND employee.revision = ? AND employee.classification = 'M'
        AND employee.is_synthetic = 0 AND employee.employment_status NOT IN ('resigned', 'suspended')
        AND pin.activated_at IS NOT NULL AND pin.pin_hash IS NOT NULL)`)
    .bind(token.userId, now, now, token.userId, now, token.emailHash, managerEmployee.id,
      managerEmployee.revision + (emailChangeIndexes ? 1 : 0)));
  statements.push(auditStatement(context, token.userId, "auth.email.verified", token.userId, { role: token.role }, now,
    "SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at = ?", [token.id, now]));
  const result = await context.env.DB.batch(statements).catch(() => null);
  if (!result) return apiFailure(context, "SERVICE_UNAVAILABLE", "Email verification is temporarily unavailable.", 503);
  if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) return expired(context);
  if (emailChangeIndexes && (result[emailChangeIndexes.user]?.meta.changes !== 1
    || result[emailChangeIndexes.employee]?.meta.changes !== 1 || result[emailChangeIndexes.request]?.meta.changes !== 1)) {
    return expired(context);
  }
  if (!syntheticOnly) {
    const authMethod = token.purpose === "manager_email_verification" ? "employee_pin" : "email_password";
    const identity = await context.env.DB.prepare(`SELECT 1 AS present FROM protected_auth_identities
      WHERE user_id = ? AND auth_method = ? AND is_synthetic = 0 AND activated_at IS NOT NULL`)
      .bind(token.userId, authMethod).first<{ present: number }>();
    if (!identity) return expired(context);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ verified: true });
}

async function completeOwnerBootstrap(context: RequestContext) {
  if (!await ownerBootstrapPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Owner setup is temporarily unavailable.", 503);
  const input = await readInput<{ token: string; password: string; passwordConfirmation: string; totp?: string }>(context,
    String(context.env.APP_ENV) === "staging" ? stagingOwnerCompletionSchema : ownerBootstrapCompletionSchema);
  if (input instanceof Response) return input;
  if (input.password !== input.passwordConfirmation) {
    return apiFailure(context, "INVALID_REQUEST", "Password confirmation must match.", 422);
  }
  const previewProof = stagingOwnerProof(context.env);
  const mfaScope = stagingMfaScope(context.env);
  if (String(context.env.APP_ENV) === "staging" && (!previewProof || !mfaScope || !input.totp || mfaScope.keyId === previewProof.tokenHash)) return expired(context);
  if (!previewProof && input.totp !== undefined) return apiFailure(context, "INVALID_REQUEST", "Check the sign-in fields and try again.", 422);
  if (previewProof) {
    if (previewProof.expiresAt <= new Date().toISOString()) return expired(context);
    const pending = await context.env.DB.prepare(`SELECT 1 AS pending FROM protected_owner_bootstrap bootstrap
      JOIN users user ON user.id = bootstrap.user_id JOIN account_auth_credentials credential ON credential.user_id = user.id
      WHERE bootstrap.singleton_id = 1 AND bootstrap.completed_at IS NULL AND user.email = ?
        AND user.role = 'owner' AND user.is_synthetic = 0 AND credential.password_hash IS NULL`)
      .bind(previewProof.email).first<{ pending: number }>();
    if (!pending) return expired(context);
    // Reserve a persistent attempt before comparing proof or deriving a password.
    // Failed attempts are limited even if the submitted digest is unknown.
    if (!await reserveStagingOwnerAttempt(context, previewProof)) {
      return apiFailure(context, "RATE_LIMITED", "Owner enrollment is unavailable or temporarily limited.", 429);
    }
    const submittedHash = await digest(input.token);
    const passwordDigest = await digest(input.password);
    if (!constantTimeEqual(submittedHash, previewProof.tokenHash)
      || constantTimeEqual(passwordDigest, previewProof.wallSecretHash)
      || constantTimeEqual(passwordDigest, previewProof.tokenHash)
      || (mfaScope && constantTimeEqual(passwordDigest, mfaScope.keyId))) return expired(context);
  }
  const token = await loadToken(context, input.token, "account_email_verification", 0);
  if (!token || token.role !== "owner" || !await tokenIsCurrent(token)) return expired(context);
  // An externally delivered staging token is not redeemable through the
  // ordinary bootstrap endpoint without the wrapper-only authorization.
  const operatorDelivery = await context.env.DB.prepare(`SELECT 1 AS recorded FROM audit_events
    WHERE action = 'auth.owner.bootstrap.operator_delivery_recorded' AND entity_type = 'auth_email_token'
      AND entity_id = ? LIMIT 1`).bind(token.id).first<{ recorded: number }>();
  if (Boolean(operatorDelivery) !== Boolean(previewProof)) return expired(context);
  if (previewProof && (token.email !== previewProof.email || token.expiresAt !== previewProof.expiresAt)) return expired(context);
  const claim = await context.env.DB.prepare(`SELECT email_hash AS emailHash FROM protected_owner_bootstrap
    WHERE singleton_id = 1 AND user_id = ? AND email_hash = ? AND completed_at IS NULL`)
    .bind(token.userId, token.emailHash).first<{ emailHash: string }>();
  if (!claim) return expired(context);
  let factor: Factor | null = null;
  let step: number | null = null;
  let recoveryCodes: string[] = [];
  let recoveryHashes: string[] = [];
  if (previewProof) {
    if (!mfaScope || !input.totp) return expired(context);
    factor = await readFactor(context.env.DB, token.userId).catch(() => null);
    if (!factor || factor.verifiedAt || factor.revokedAt || factor.proofTokenId !== token.id || factor.expiresAt <= new Date().toISOString()) return expired(context);
    const secret = await decryptFactor(mfaScope, factor);
    if (!secret) return expired(context);
    step = await matchingStep(secret, input.totp);
    if (step === null || step <= factor.lastUsedStep) return expired(context);
    recoveryCodes = generateRecoveryCodes();
    const factorId = factor.factorId;
    recoveryHashes = await Promise.all(recoveryCodes.map((code) => recoveryDigest(token.userId, factorId, code)));
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = toHex(salt);
  const passwordHash = await deriveSecretHash(input.password, salt, passwordIterations);
  const now = new Date().toISOString();
  const db = context.env.DB;
  if (previewProof && previewProof.expiresAt <= now) return expired(context);
  const singletonGuard = previewProof ? `AND EXISTS (SELECT 1 FROM users owner
            WHERE owner.id = account_auth_credentials.user_id AND owner.role = 'owner' AND owner.status = 'active'
              AND owner.is_synthetic = 0 AND owner.auth_provider = 'development' AND owner.email = ? AND owner.revision = ?)
          AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role = 'owner'
            AND other.id <> account_auth_credentials.user_id)` : "";
  const factorGuard = factor ? `AND EXISTS (SELECT 1 FROM staging_owner_mfa factor WHERE factor.user_id = account_auth_credentials.user_id
          AND factor.factor_id = ? AND factor.proof_token_id = ? AND factor.key_id = ? AND factor.verified_at IS NULL
          AND factor.revoked_at IS NULL AND factor.expires_at > ? AND factor.last_used_step < ?)` : "";
  let result;
  try {
    result = await db.batch([
      db.prepare(`UPDATE account_auth_credentials SET password_salt = ?, password_hash = ?, password_iterations = ?,
          verified_email_hash = ?, email_verified_at = ?, failed_attempts = 0, locked_until = NULL,
          revision = revision + 1, updated_at = ?
        WHERE user_id = ? AND password_hash IS NULL AND password_salt IS NULL AND email_verified_at IS NULL
          AND verified_email_hash IS NULL ${singletonGuard} ${factorGuard} AND EXISTS (
            SELECT 1 FROM auth_email_tokens token JOIN protected_owner_bootstrap bootstrap
              ON bootstrap.user_id = token.user_id AND bootstrap.email_hash = token.email_hash
            WHERE token.id = ? AND token.user_id = ? AND token.is_synthetic = 0
              AND token.purpose = 'account_email_verification' AND token.consumed_at IS NULL
              AND token.revoked_at IS NULL AND token.delivery_status IN ('delivered', 'provider_accepted')
              AND token.expires_at > ? AND bootstrap.completed_at IS NULL)`)
        .bind(saltHex, passwordHash, passwordIterations, token.emailHash, now, now, token.userId,
          ...(previewProof ? [previewProof.email, token.userRevision] : []),
          ...(factor && step !== null ? [factor.factorId, token.id, factor.keyId, now, step] : []), token.id, token.userId, now),
      db.prepare(`UPDATE auth_email_tokens SET consumed_at = ? WHERE id = ? AND user_id = ?
          AND purpose = 'account_email_verification' AND is_synthetic = 0 AND consumed_at IS NULL
          AND revoked_at IS NULL AND delivery_status IN ('delivered', 'provider_accepted') AND expires_at > ?
          AND EXISTS (SELECT 1 FROM account_auth_credentials credential WHERE credential.user_id = ?
            AND credential.password_hash = ? AND credential.email_verified_at = ? AND credential.verified_email_hash = ?)`)
        .bind(now, token.id, token.userId, now, token.userId, passwordHash, now, token.emailHash),
      db.prepare(`INSERT INTO protected_auth_identities (user_id, auth_method, created_at, activated_at)
        SELECT ?, 'email_password', ?, ? WHERE EXISTS (
          SELECT 1 FROM protected_owner_bootstrap bootstrap JOIN auth_email_tokens token ON token.user_id = bootstrap.user_id
          JOIN account_auth_credentials credential ON credential.user_id = bootstrap.user_id
          WHERE bootstrap.singleton_id = 1 AND bootstrap.user_id = ? AND bootstrap.email_hash = ?
            AND bootstrap.completed_at IS NULL AND token.id = ? AND token.consumed_at = ?
            AND credential.password_hash = ? AND credential.email_verified_at = ?
            AND credential.verified_email_hash = ?
            AND NOT EXISTS (SELECT 1 FROM protected_auth_identities existing
              JOIN users owner ON owner.id = existing.user_id
              WHERE owner.role = 'owner' AND existing.auth_method = 'email_password'
                AND existing.is_synthetic = 0 AND existing.activated_at IS NOT NULL
                AND existing.user_id <> bootstrap.user_id))`)
        .bind(token.userId, now, now, token.userId, token.emailHash, token.id, now, passwordHash, now, token.emailHash),
      db.prepare(`UPDATE protected_owner_bootstrap SET completed_at = ? WHERE singleton_id = 1
          AND user_id = ? AND email_hash = ? AND completed_at IS NULL
          AND EXISTS (SELECT 1 FROM protected_auth_identities identity WHERE identity.user_id = ?
            AND identity.auth_method = 'email_password' AND identity.is_synthetic = 0 AND identity.activated_at = ?)
          AND EXISTS (SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at = ?)`)
        .bind(now, token.userId, token.emailHash, token.userId, now, token.id, now),
      db.prepare(`UPDATE auth_email_tokens SET revoked_at = ? WHERE user_id = ? AND id <> ?
          AND consumed_at IS NULL AND revoked_at IS NULL
          AND EXISTS (SELECT 1 FROM protected_owner_bootstrap WHERE user_id = ? AND completed_at = ?)`)
        .bind(now, token.userId, token.id, token.userId, now),
      auditStatement(context, token.userId, "auth.owner.bootstrap.completed", token.userId,
        { authMethod: "email_password", ...(previewProof ? { verificationTransport: "approved_operator_mailbox" } : {}) }, now,
        "SELECT 1 FROM protected_owner_bootstrap WHERE user_id = ? AND completed_at = ?", [token.userId, now]),
      ...(factor && step !== null ? [
        db.prepare(`UPDATE staging_owner_mfa SET verified_at = ?, last_used_step = ?, failed_attempts = 0, locked_until = NULL
          WHERE user_id = ? AND factor_id = ? AND proof_token_id = ? AND key_id = ? AND verified_at IS NULL
            AND revoked_at IS NULL AND last_used_step < ? AND expires_at > ?
            AND EXISTS (SELECT 1 FROM protected_owner_bootstrap bootstrap JOIN account_auth_credentials credential ON credential.user_id = bootstrap.user_id
              JOIN auth_email_tokens token ON token.user_id = bootstrap.user_id
              WHERE bootstrap.user_id = staging_owner_mfa.user_id AND bootstrap.completed_at = ? AND credential.password_hash = ?
                AND token.id = staging_owner_mfa.proof_token_id AND token.consumed_at = ?)`)
          .bind(now, step, token.userId, factor.factorId, token.id, factor.keyId, step, now, now, passwordHash, now),
        ...recoveryHashes.map((codeHash) => db.prepare(`INSERT INTO staging_owner_mfa_recovery (user_id, factor_id, code_hash)
          VALUES (?, (SELECT factor_id FROM staging_owner_mfa WHERE user_id = ? AND factor_id = ? AND verified_at = ?), ?)`)
          .bind(token.userId, token.userId, factor?.factorId ?? "", now, codeHash)),
        db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL
          AND EXISTS (SELECT 1 FROM staging_owner_mfa WHERE user_id = ? AND factor_id = ? AND verified_at = ?)`)
          .bind(now, token.userId, token.userId, factor.factorId, now),
        auditStatement(context, token.userId, "auth.owner.mfa.enrolled", token.userId, { method: "totp" }, now,
          "SELECT 1 FROM staging_owner_mfa WHERE user_id = ? AND factor_id = ? AND verified_at = ?", [token.userId, factor.factorId, now]),
      ] : []),
    ]);
  } catch {
    return expired(context);
  }
  if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1
    || result[2]?.meta.changes !== 1 || result[3]?.meta.changes !== 1) return expired(context);
  if (factor && (result[6]?.meta.changes !== 1 || recoveryHashes.some((_, index) => result[7 + index]?.meta.changes !== 1))) return expired(context);
  context.header("Cache-Control", "no-store");
  return context.json({ verified: true, passwordCreated: true, ...(factor ? { recoveryCodes } : {}) });
}

credentialAuthApi.post("/dev/password/session", (context) => passwordSession(context, false));
credentialAuthApi.post("/protected/password/session", (context) => passwordSession(context, true));
credentialAuthApi.post("/protected/owner/email-code/enrollment/request", async context => {
  if (!stagingEmailScope(context.env) || !await protectedPost(context)) return notFound(context);
  const input = await readInput(context, ownerBootstrapRequestSchema);
  if (input instanceof Response) return input;
  return requestEmailEnrollment(context);
});
credentialAuthApi.post("/protected/owner/email-code/enrollment/complete", async context => {
  if (!stagingEmailScope(context.env) || !await protectedPost(context)) return notFound(context);
  const input = await readInput(context, emailEnrollmentSchema);
  if (input instanceof Response) return input;
  return completeEmailEnrollment(context, input);
});
credentialAuthApi.post("/protected/owner/email-code/login/request", context => passwordSession(context, true, "request"));
credentialAuthApi.post("/protected/owner/email-code/login/complete", context => passwordSession(context, true, "complete"));
credentialAuthApi.post("/protected/owner/email-code/revoke/request", async context => {
  if (!stagingEmailScope(context.env) || !await protectedPost(context)) return notFound(context);
  const actor = await getActor(context, { allowProtected: true });
  if (!actor || actor.user.role !== "owner" || !validCsrf(context, actor)) return forbidden(context);
  const input = await readInput(context, ownerBootstrapRequestSchema);
  if (input instanceof Response) return input;
  return emailOwnerRevocation(context, actor);
});
credentialAuthApi.post("/protected/owner/email-code/revoke/complete", async context => {
  if (!stagingEmailScope(context.env) || !await protectedPost(context)) return notFound(context);
  const actor = await getActor(context, { allowProtected: true });
  if (!actor || actor.user.role !== "owner" || !validCsrf(context, actor)) return forbidden(context);
  const input = await readInput(context, emailRevocationSchema);
  if (input instanceof Response) return input;
  return emailOwnerRevocation(context, actor, input);
});

async function passwordSession(context: RequestContext, protectedIdentity: boolean, emailMode?: "request" | "complete") {
  const emailOwnerScope = emailMode ? stagingEmailScope(context.env) : undefined;
  if (emailMode && !emailOwnerScope) return notFound(context);
  if (protectedIdentity ? !await protectedPost(context) : !await localPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Sign-in is temporarily unavailable.", 503);
  const input = await readInput<{ email: string; password: string; mfaCode?: string; challengeId?: string; requestId?: string; code?: string }>(context,
    emailMode === "complete" ? passwordLoginSchema.extend(emailLoginCompletionFields) : emailMode === "request" ? passwordLoginSchema
      : protectedIdentity && String(context.env.APP_ENV) === "staging" ? stagingPasswordLoginSchema : passwordLoginSchema);
  if (input instanceof Response) return input;
  const db = context.env.DB!;
  const identityScope = protectedIdentity
    ? `user.is_synthetic = 0 AND EXISTS (SELECT 1 FROM protected_auth_identities identity
        WHERE identity.user_id = user.id AND identity.auth_method = 'email_password'
          AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL)`
    : "user.is_synthetic = 1";
  const row = await db.prepare(`SELECT user.id, user.email, user.display_name AS displayName, user.role, user.revision,
      credential.password_salt AS passwordSalt, credential.password_hash AS passwordHash,
      credential.password_iterations AS passwordIterations, credential.verified_email_hash AS verifiedEmailHash,
      credential.email_verified_at AS emailVerifiedAt, credential.failed_attempts AS failedAttempts,
      credential.locked_until AS lockedUntil
    FROM users user JOIN account_auth_credentials credential ON credential.user_id = user.id
    WHERE lower(user.email) = ? AND user.status = 'active' AND user.auth_provider = 'development'
      AND user.role IN ('owner', 'marketing') AND ${identityScope}
      ${emailOwnerScope ? "AND user.role = 'owner' AND lower(user.email) = ?" : ""} LIMIT 1`)
    .bind(input.email, ...(emailOwnerScope ? [emailOwnerScope.email] : [])).first<{
      id: string; email: string; displayName: string; role: "owner" | "marketing"; revision: number;
      passwordSalt: string | null; passwordHash: string | null; passwordIterations: number | null;
      verifiedEmailHash: string | null; emailVerifiedAt: string | null; failedAttempts: number; lockedUntil: string | null;
    }>();
  const salt = row?.passwordSalt ? fromHex(row.passwordSalt) : new Uint8Array(16);
  const hash = await deriveSecretHash(input.password, salt, row?.passwordIterations ?? passwordIterations);
  const emailHash = row ? await digest(row.email.trim().toLowerCase()) : null;
  const verified = Boolean(row && row.passwordHash && row.emailVerifiedAt && row.verifiedEmailHash
    && constantTimeEqual(hash, row.passwordHash) && constantTimeEqual(emailHash!, row.verifiedEmailHash));
  const now = new Date();
  if (!row || !verified || (row.lockedUntil && row.lockedUntil > now.toISOString())) {
    if (row && row.passwordHash && !verified && (!row.lockedUntil || row.lockedUntil <= now.toISOString())) {
      await recordPasswordFailure(context, row.id, row.passwordHash, now);
    }
    return apiFailure(context, "UNAUTHORIZED", "Email or password could not be verified.", 401);
  }
  if (emailMode) {
    if (row.role !== "owner" || !row.passwordHash || !emailHash
      || (emailMode === "complete" && (!input.challengeId || !input.requestId || !input.code))) {
      return apiFailure(context, "UNAUTHORIZED", "Owner authentication could not be verified.", 401);
    }
    const completion = emailMode === "complete" && input.challengeId && input.requestId && input.code
      ? { challengeId: input.challengeId, requestId: input.requestId, code: input.code } : undefined;
    return emailOwnerLogin(context, { id: row.id, email: row.email, displayName: row.displayName,
      revision: row.revision, passwordHash: row.passwordHash, emailHash }, input.password, completion);
  }
  if (protectedIdentity && String(context.env.APP_ENV) === "staging" && row.role === "owner") {
    const scope = stagingMfaScope(context.env);
    if (!scope || row.email !== scope.email || !input.mfaCode || !row.passwordHash || !emailHash
      || constantTimeEqual(await digest(input.password), scope.wallHash)
      || constantTimeEqual(await digest(input.password), scope.keyId)) {
      return apiFailure(context, "UNAUTHORIZED", "Owner authentication could not be verified.", 401);
    }
    return createStagingMfaSession(context, { id: row.id, email: row.email, displayName: row.displayName,
      revision: row.revision, passwordHash: row.passwordHash, emailHash }, input.mfaCode);
  }
  if (input.mfaCode !== undefined) return apiFailure(context, "INVALID_REQUEST", "Check the sign-in fields and try again.", 422);
  const issuedAt = now.toISOString();
  const sessionId = crypto.randomUUID();
  const token = randomToken();
  const csrfToken = randomToken();
  const tokenHash = await digest(token);
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
        SELECT ?, user.id, ?, ?, ?, ?, 'email_password' FROM users user
        JOIN account_auth_credentials credential ON credential.user_id = user.id
        WHERE user.id = ? AND user.status = 'active' AND user.auth_provider = 'development'
          AND user.role IN ('owner', 'marketing') AND ${identityScope} AND user.revision = ?
          AND credential.password_hash = ? AND credential.email_verified_at IS NOT NULL
          AND credential.verified_email_hash = ?`)
        .bind(sessionId, tokenHash, csrfToken, issuedAt, new Date(now.getTime() + sessionSeconds * 1000).toISOString(), row.id, row.revision,
          row.passwordHash, emailHash),
      db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id <> ? AND revoked_at IS NULL
        AND EXISTS (SELECT 1 FROM sessions WHERE id = ? AND auth_method = 'email_password')`).bind(issuedAt, row.id, sessionId, sessionId),
      db.prepare(`UPDATE account_auth_credentials SET failed_attempts = 0, locked_until = NULL, updated_at = ?
        WHERE user_id = ? AND password_hash = ? AND verified_email_hash = ?
          AND EXISTS (SELECT 1 FROM sessions WHERE id = ? AND auth_method = 'email_password')`)
        .bind(issuedAt, row.id, row.passwordHash, emailHash, sessionId),
      auditStatement(context, row.id, "auth.email-password.session.created", row.id, { role: row.role }, issuedAt,
        "SELECT 1 FROM sessions WHERE id = ? AND auth_method = 'email_password'", [sessionId]),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "UNAUTHORIZED", "Email or password could not be verified.", 401);
  } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Sign-in is temporarily unavailable.", 503); }
  const profile = await sessionProfile(db, { id: row.id, email: row.email, displayName: row.displayName, role: row.role }, csrfToken);
  context.header("Set-Cookie", sessionCookie(token, context.req.url, sessionSeconds));
  context.header("Cache-Control", "no-store");
  return context.json(profile, 201);
}

async function createStagingMfaSession(context: RequestContext,
  owner: { id: string; email: string; displayName: string; revision: number; passwordHash: string; emailHash: string }, code: string) {
  const db = context.env.DB;
  const scope = stagingMfaScope(context.env);
  const denied = () => apiFailure(context, "UNAUTHORIZED", "Owner authentication could not be verified.", 401);
  if (!db || !scope || owner.email !== scope.email) return denied();
  try {
    const factor = await readFactor(db, owner.id);
    if (!factor || !factor.verifiedAt || factor.revokedAt || factor.keyId !== scope.keyId) return denied();
    const now = new Date();
    if (!await reserveFactorAttempt(db, factor, now)) return apiFailure(context, "RATE_LIMITED", "Owner authentication is temporarily limited.", 429);
    const secret = await decryptFactor(scope, factor);
    if (!secret) return denied();
    const recovery = /^[a-f0-9]{32}$/.test(code);
    const step = recovery ? null : await matchingStep(secret, code, now.getTime());
    if (!recovery && (step === null || step <= factor.lastUsedStep)) return denied();
    const codeHash = recovery ? await recoveryDigest(owner.id, factor.factorId, code) : null;
    const issuedAt = now.toISOString();
    const sessionId = crypto.randomUUID();
    const token = randomToken();
    const csrfToken = randomToken();
    const tokenHash = await digest(token);
    const ownerGuard = `EXISTS (SELECT 1 FROM users owner JOIN account_auth_credentials credential ON credential.user_id = owner.id
      JOIN protected_owner_bootstrap bootstrap ON bootstrap.user_id = owner.id AND bootstrap.completed_at IS NOT NULL
      JOIN protected_auth_identities identity ON identity.user_id = owner.id AND identity.auth_method = 'email_password'
        AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL
      WHERE owner.id = ? AND owner.email = ? AND owner.role = 'owner' AND owner.status = 'active' AND owner.is_synthetic = 0
        AND owner.auth_provider = 'development' AND owner.revision = ? AND credential.password_hash = ?
        AND credential.verified_email_hash = ? AND credential.email_verified_at IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role = 'owner' AND other.id <> owner.id))`;
    const ownerValues = [owner.id, owner.email, owner.revision, owner.passwordHash, owner.emailHash] as const;
    const factorGuard = `user_id = ? AND factor_id = ? AND key_id = ? AND verified_at IS NOT NULL AND revoked_at IS NULL`;
    const factorValues = [owner.id, factor.factorId, scope.keyId] as const;
    const consume = recovery ? [db.prepare(`UPDATE staging_owner_mfa_recovery SET used_at = ?, operation_id = ?
      WHERE user_id = ? AND factor_id = ? AND code_hash = ? AND used_at IS NULL
        AND EXISTS (SELECT 1 FROM staging_owner_mfa WHERE ${factorGuard}) AND ${ownerGuard}`)
      .bind(issuedAt, sessionId, owner.id, factor.factorId, codeHash, ...factorValues, ...ownerValues)] : [];
    const accept = db.prepare(`UPDATE staging_owner_mfa SET last_operation_id = ?, failed_attempts = 0, locked_until = NULL
      ${recovery ? "" : ", last_used_step = ?"}
      WHERE ${factorGuard} AND ${ownerGuard} AND ${recovery
        ? "EXISTS (SELECT 1 FROM staging_owner_mfa_recovery WHERE user_id = ? AND factor_id = ? AND code_hash = ? AND operation_id = ?)"
        : "last_used_step < ?"}`)
      .bind(sessionId, ...(recovery ? [] : [step]), ...factorValues, ...ownerValues,
        ...(recovery ? [owner.id, factor.factorId, codeHash, sessionId] : [step]));
    const result = await db.batch([
      ...consume, accept,
      db.prepare(`INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at, auth_method)
        SELECT ?, ?, ?, ?, ?, ?, 'email_password' WHERE ${ownerGuard}
          AND EXISTS (SELECT 1 FROM staging_owner_mfa WHERE ${factorGuard} AND last_operation_id = ?)`)
        .bind(sessionId, owner.id, tokenHash, csrfToken, issuedAt, new Date(now.getTime() + sessionSeconds * 1000).toISOString(),
          ...ownerValues, ...factorValues, sessionId),
      db.prepare(`INSERT INTO staging_owner_mfa_sessions (session_id, user_id, factor_id, verified_at, method)
        SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM sessions WHERE id = ? AND user_id = ?)
          AND EXISTS (SELECT 1 FROM staging_owner_mfa WHERE ${factorGuard} AND last_operation_id = ?)`)
        .bind(sessionId, owner.id, factor.factorId, issuedAt, recovery ? "recovery" : "totp", sessionId, owner.id, ...factorValues, sessionId),
      db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id <> ? AND revoked_at IS NULL
        AND EXISTS (SELECT 1 FROM staging_owner_mfa_sessions WHERE session_id = ? AND user_id = ?)`)
        .bind(issuedAt, owner.id, sessionId, sessionId, owner.id),
      db.prepare(`UPDATE account_auth_credentials SET failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE user_id = ?
        AND EXISTS (SELECT 1 FROM staging_owner_mfa_sessions WHERE session_id = ? AND user_id = ?)`)
        .bind(issuedAt, owner.id, sessionId, owner.id),
      auditStatement(context, owner.id, "auth.owner.mfa.session.created", owner.id, { method: recovery ? "recovery" : "totp" }, issuedAt,
        "SELECT 1 FROM staging_owner_mfa_sessions WHERE session_id = ? AND user_id = ?", [sessionId, owner.id]),
    ]);
    const offset = consume.length;
    if (result.slice(0, offset + 3).some((entry) => entry?.meta.changes !== 1) || result.length < offset + 3) return denied();
    const profile = await sessionProfile(db, { id: owner.id, email: owner.email, displayName: owner.displayName, role: "owner" }, csrfToken);
    context.header("Set-Cookie", sessionCookie(token, context.req.url, sessionSeconds));
    context.header("Cache-Control", "no-store");
    return context.json(profile, 201);
  } catch { return denied(); }
}

credentialAuthApi.post("/protected/owner/mfa/revoke", async (context) => {
  const db = context.env.DB;
  const scope = stagingMfaScope(context.env);
  if (!db || !scope || !await protectedPost(context)) return notFound(context);
  const actor = await getActor(context, { allowProtected: true });
  if (!actor || actor.user.role !== "owner" || actor.user.email !== scope.email || !validCsrf(context, actor)) return forbidden(context);
  const input = await readInput(context, z.object({ totp: z.string().regex(/^\d{6}$/) }).strict());
  if (input instanceof Response) return input;
  const factor = await readFactor(db, actor.user.id).catch(() => null);
  if (!factor || !factor.verifiedAt || factor.revokedAt) return expired(context);
  const now = new Date();
  if (!await reserveFactorAttempt(db, factor, now)) return apiFailure(context, "RATE_LIMITED", "Owner authentication is temporarily limited.", 429);
  const secret = await decryptFactor(scope, factor);
  const step = secret ? await matchingStep(secret, input.totp, now.getTime()) : null;
  if (step === null || step <= factor.lastUsedStep) return expired(context);
  const at = now.toISOString();
  const operation = crypto.randomUUID();
  try {
    const result = await db.batch([
      db.prepare(`UPDATE staging_owner_mfa SET revoked_at = ?, last_used_step = ?, last_operation_id = ?
        WHERE user_id = ? AND factor_id = ? AND key_id = ? AND verified_at IS NOT NULL AND revoked_at IS NULL AND last_used_step < ?
          AND EXISTS (SELECT 1 FROM sessions session JOIN staging_owner_mfa_sessions proof ON proof.session_id = session.id
            WHERE session.id = ? AND session.user_id = staging_owner_mfa.user_id AND session.revoked_at IS NULL AND session.expires_at > ?
              AND proof.factor_id = staging_owner_mfa.factor_id)`)
        .bind(at, step, operation, actor.user.id, factor.factorId, scope.keyId, step, actor.sessionId, at),
      db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL
        AND EXISTS (SELECT 1 FROM staging_owner_mfa WHERE user_id = ? AND last_operation_id = ? AND revoked_at = ?)`)
        .bind(at, actor.user.id, actor.user.id, operation, at),
      auditStatement(context, actor.user.id, "auth.owner.mfa.revoked", actor.user.id, {}, at,
        "SELECT 1 FROM staging_owner_mfa WHERE user_id = ? AND last_operation_id = ? AND revoked_at = ?", [actor.user.id, operation, at]),
    ]);
    if (result[0]?.meta.changes !== 1) return expired(context);
    context.header("Set-Cookie", sessionCookie("", context.req.url, 0));
    context.header("Cache-Control", "no-store");
    return context.json({ revoked: true });
  } catch { return expired(context); }
});

credentialAuthApi.post("/dev/password/recovery/request", async (context) => {
  return requestPasswordRecovery(context, false);
});
credentialAuthApi.post("/protected/password/recovery/request", (context) => requestPasswordRecovery(context, true));

async function requestPasswordRecovery(context: RequestContext, protectedIdentity: boolean) {
  if (protectedIdentity ? !await protectedPost(context) : !await localPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Password recovery is temporarily unavailable.", 503);
  const input = await readInput(context, emailRequestSchema);
  if (input instanceof Response) return input;
  const user = await context.env.DB.prepare(`SELECT user.id, user.email, user.role, user.revision,
      user.is_synthetic AS isSynthetic
    FROM users user JOIN account_auth_credentials credential ON credential.user_id = user.id
    WHERE lower(user.email) = ? AND user.status = 'active' AND user.auth_provider = 'development'
      AND user.role IN ('owner', 'marketing') AND user.is_synthetic = ? AND credential.password_hash IS NOT NULL
      AND credential.email_verified_at IS NOT NULL`)
    .bind(input.email, protectedIdentity ? 0 : 1).first<AuthUser>();
  if (protectedIdentity && user) {
    const identity = await context.env.DB!.prepare(`SELECT 1 AS active FROM protected_auth_identities
      WHERE user_id = ? AND auth_method = 'email_password' AND is_synthetic = 0 AND activated_at IS NOT NULL`)
      .bind(user.id).first<{ active: number }>();
    if (!identity) return accepted(context);
  }
  if (protectedIdentity && String(context.env.APP_ENV) === "staging" && user?.role === "owner") return accepted(context);
  if (user && await emailMatches(context, user.id, user.email)) await issueToken(context, user, "account_password_recovery");
  return accepted(context);
}

credentialAuthApi.post("/dev/password/recovery/complete", async (context) => {
  return completePasswordRecovery(context, false);
});
credentialAuthApi.post("/protected/password/recovery/complete", (context) => completePasswordRecovery(context, true));

async function completePasswordRecovery(context: RequestContext, protectedIdentity: boolean) {
  if (protectedIdentity ? !await protectedPost(context) : !await localPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Password recovery is temporarily unavailable.", 503);
  const input = await readInput(context, passwordRecoverySchema);
  if (input instanceof Response) return input;
  if (input.password !== input.passwordConfirmation) return apiFailure(context, "INVALID_REQUEST", "Password confirmation must match.", 422);
  const isSynthetic = protectedIdentity ? 0 : 1;
  const token = await loadToken(context, input.token, "account_password_recovery", isSynthetic);
  if (!token || !await tokenIsCurrent(token, true)) return expired(context);
  if (protectedIdentity && String(context.env.APP_ENV) === "staging" && token.role === "owner") return expired(context);
  if (protectedIdentity) {
    const identity = await context.env.DB.prepare(`SELECT 1 AS active FROM protected_auth_identities
      WHERE user_id = ? AND auth_method = 'email_password' AND is_synthetic = 0 AND activated_at IS NOT NULL`)
      .bind(token.userId).first<{ active: number }>();
    if ((token.role !== "owner" && token.role !== "marketing") || !identity) return expired(context);
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = toHex(salt);
  const hash = await deriveSecretHash(input.password, salt, passwordIterations);
  const now = new Date().toISOString();
  const result = await context.env.DB!.batch([
    context.env.DB!.prepare(`UPDATE account_auth_credentials SET password_salt = ?, password_hash = ?,
      password_iterations = ?, failed_attempts = 0, locked_until = NULL, revision = revision + 1, updated_at = ?
      WHERE user_id = ? AND EXISTS (SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at IS NULL
        AND is_synthetic = ? AND revoked_at IS NULL AND delivery_status IN ('delivered', 'provider_accepted')
        AND expires_at > ? AND user_revision = ? AND EXISTS (SELECT 1 FROM users user
          WHERE user.id = auth_email_tokens.user_id AND user.status = 'active' AND user.revision = ?
            AND user.is_synthetic = ?
            AND (? = 0 OR EXISTS (SELECT 1 FROM protected_auth_identities identity
              WHERE identity.user_id = user.id AND identity.auth_method = 'email_password'
                AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL))))`)
      .bind(saltHex, hash, passwordIterations, now, token.userId, token.id, isSynthetic, now, token.userRevision,
        token.userRevision, isSynthetic, Number(protectedIdentity)),
    context.env.DB.prepare(`UPDATE auth_email_tokens SET consumed_at = ? WHERE id = ? AND is_synthetic = ? AND consumed_at IS NULL
      AND revoked_at IS NULL AND delivery_status IN ('delivered', 'provider_accepted') AND expires_at > ?
      AND EXISTS (SELECT 1 FROM account_auth_credentials WHERE user_id = ? AND password_hash = ?)
      AND EXISTS (SELECT 1 FROM users user WHERE user.id = auth_email_tokens.user_id AND user.revision = ?
        AND user.is_synthetic = ?)`)
      .bind(now, token.id, isSynthetic, now, token.userId, hash, token.userRevision, isSynthetic),
    context.env.DB.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL
      AND EXISTS (SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at = ?)`)
      .bind(now, token.userId, token.id, now),
    context.env.DB.prepare(`UPDATE auth_email_tokens SET revoked_at = ? WHERE user_id = ? AND id <> ?
      AND consumed_at IS NULL AND revoked_at IS NULL
      AND EXISTS (SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at = ?)`)
      .bind(now, token.userId, token.id, token.id, now),
    auditStatement(context, token.userId, "auth.password.recovered", token.userId, { role: token.role }, now,
      "SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at = ?", [token.id, now]),
  ]);
  if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) return expired(context);
  context.header("Cache-Control", "no-store");
  return context.json({ recovered: true });
}

credentialAuthApi.post("/dev/manager/email-verification/request", async (context) => {
  const actor = await localActor(context, true);
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "manager") return forbidden(context);
  const subject = await managerSubject(context, actor.user.id);
  if (subject) await issueToken(context, subject.user, "manager_email_verification", subject.employee);
  return accepted(context);
});

credentialAuthApi.post("/dev/manager/pin-recovery/request", async (context) => {
  if (!await localPost(context)) return notFound(context);
  const input = await readInput(context, emailRequestSchema);
  if (input instanceof Response) return input;
  const subject = await context.env.DB!.prepare(`SELECT user.id, user.email, user.role, user.revision,
      employee.id AS employeeId, employee.revision AS employeeRevision
    FROM users user JOIN employee_records employee ON employee.user_id = user.id
    JOIN account_auth_credentials credential ON credential.user_id = user.id
    JOIN employee_auth_credentials pin ON pin.employee_record_id = employee.id
    WHERE lower(user.email) = ? AND user.role = 'manager' AND user.status = 'active'
      AND user.auth_provider = 'development' AND employee.classification = 'M' AND employee.email = user.email
      AND employee.employment_status NOT IN ('resigned', 'suspended') AND pin.activated_at IS NOT NULL
      AND pin.pin_hash IS NOT NULL AND credential.email_verified_at IS NOT NULL`)
    .bind(input.email).first<AuthUser & { employeeId: string; employeeRevision: number }>();
  if (subject && await emailMatches(context, subject.id, subject.email)) {
    await issueToken(context, { id: subject.id, email: subject.email, role: "manager", revision: subject.revision },
      "manager_pin_recovery", { id: subject.employeeId, revision: subject.employeeRevision });
  }
  return accepted(context);
});

credentialAuthApi.post("/protected/manager/pin-recovery/request", async (context) => {
  if (!await protectedPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "PIN recovery is temporarily unavailable.", 503);
  const input = await readInput(context, managerEmailVerificationRequestSchema);
  if (input instanceof Response) return input;
  const subject = await context.env.DB.prepare(`SELECT user.id, user.email, user.role, user.revision,
      user.is_synthetic AS isSynthetic, employee.id AS employeeId, employee.revision AS employeeRevision
    FROM employee_records employee JOIN users user ON user.id = employee.user_id
    JOIN account_auth_credentials credential ON credential.user_id = user.id
    JOIN employee_auth_credentials pin ON pin.employee_record_id = employee.id
    JOIN protected_auth_identities identity ON identity.user_id = user.id
      AND identity.auth_method = 'employee_pin' AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL
    WHERE employee.employee_id = ? AND employee.classification = 'M' AND employee.is_synthetic = 0
      AND employee.employment_status NOT IN ('resigned', 'suspended')
      AND user.role = 'manager' AND user.status = 'active' AND user.auth_provider = 'development'
      AND user.is_synthetic = 0 AND user.email = employee.email
      AND pin.activated_at IS NOT NULL AND pin.pin_hash IS NOT NULL
      AND credential.email_verified_at IS NOT NULL AND credential.verified_email_hash IS NOT NULL
      AND credential.password_hash IS NULL LIMIT 1`)
    .bind(input.employeeId).first<AuthUser & { employeeId: string; employeeRevision: number }>();
  if (subject && await emailMatches(context, subject.id, subject.email)) {
    await issueToken(context, subject, "manager_pin_recovery", {
      id: subject.employeeId, revision: subject.employeeRevision,
    });
  }
  return accepted(context);
});

credentialAuthApi.post("/dev/manager/pin-recovery/complete", (context) => completeManagerPinRecovery(context, true));
credentialAuthApi.post("/protected/manager/pin-recovery/complete", (context) => completeManagerPinRecovery(context, false));

async function completeManagerPinRecovery(context: RequestContext, syntheticOnly: boolean) {
  if (syntheticOnly ? !await localPost(context) : !await protectedPost(context)) return notFound(context);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "PIN recovery is temporarily unavailable.", 503);
  const input = await readInput(context, managerPinRecoverySchema);
  if (input instanceof Response) return input;
  if (input.pin !== input.pinConfirmation || input.pin === "000000") {
    return apiFailure(context, "INVALID_REQUEST", "Choose a new six-digit PIN and confirm it.", 422);
  }
  const isSynthetic = syntheticOnly ? 1 : 0;
  const token = await loadToken(context, input.token, "manager_pin_recovery", isSynthetic);
  if (!token || token.role !== "manager" || !token.employeeRecordId || token.employeeRevision === null
    || !await tokenIsCurrent(token, true)) return expired(context);
  const employee = await context.env.DB!.prepare(`SELECT employee_id AS employeeId, revision FROM employee_records
    WHERE id = ? AND user_id = ? AND classification = 'M' AND revision = ? AND is_synthetic = ?
      AND employment_status NOT IN ('resigned', 'suspended')`)
    .bind(token.employeeRecordId, token.userId, token.employeeRevision, isSynthetic).first<{ employeeId: string; revision: number }>();
  const currentPin = await context.env.DB!.prepare(`SELECT credential_revision AS credentialRevision
    FROM employee_auth_credentials WHERE employee_record_id = ? AND activated_at IS NOT NULL AND pin_hash IS NOT NULL`)
    .bind(token.employeeRecordId).first<{ credentialRevision: number }>();
  if (!employee || !currentPin) return expired(context);
  if (!syntheticOnly) {
    const identity = await context.env.DB!.prepare(`SELECT 1 AS present FROM protected_auth_identities
      WHERE user_id = ? AND auth_method = 'employee_pin' AND is_synthetic = 0 AND activated_at IS NOT NULL`)
      .bind(token.userId).first<{ present: number }>();
    if (!identity) return expired(context);
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = toHex(salt);
  const hash = await deriveSecretHash(input.pin, salt, passwordIterations);
  const now = new Date().toISOString();
  const operationId = crypto.randomUUID();
  const db = context.env.DB!;
  const result = await db.batch([
    db.prepare(`UPDATE employee_auth_credentials SET pin_salt = ?, pin_hash = ?, pin_iterations = ?,
      failed_attempts = 0, locked_until = NULL, credential_revision = credential_revision + 1,
      last_operation_id = ?, reset_by = ?, updated_at = ? WHERE employee_record_id = ?
      AND credential_revision = ? AND activated_at IS NOT NULL AND EXISTS (
        SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at IS NULL AND revoked_at IS NULL
          AND purpose = 'manager_pin_recovery' AND is_synthetic = ?
          AND delivery_status IN ('delivered', 'provider_accepted') AND expires_at > ? AND user_revision = ? AND employee_revision = ?)
      AND EXISTS (SELECT 1 FROM employee_records employee WHERE employee.id = employee_auth_credentials.employee_record_id
        AND employee.user_id = ? AND employee.classification = 'M' AND employee.revision = ?
        AND employee.is_synthetic = ? AND employee.employment_status NOT IN ('resigned', 'suspended'))
      AND (? = 1 OR EXISTS (SELECT 1 FROM protected_auth_identities identity WHERE identity.user_id = ?
        AND identity.auth_method = 'employee_pin' AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL))`)
      .bind(saltHex, hash, passwordIterations, operationId, token.userId, now, token.employeeRecordId,
        currentPin.credentialRevision, token.id, isSynthetic, now, token.userRevision, token.employeeRevision,
        token.userId, token.employeeRevision, isSynthetic, isSynthetic, token.userId),
    db.prepare(`UPDATE employee_records SET revision = revision + 1, updated_at = ? WHERE id = ?
      AND user_id = ? AND classification = 'M' AND revision = ? AND is_synthetic = ?
      AND employment_status NOT IN ('resigned', 'suspended')
      AND EXISTS (SELECT 1 FROM employee_auth_credentials WHERE employee_record_id = ? AND last_operation_id = ?)`)
      .bind(now, token.employeeRecordId, token.userId, token.employeeRevision, isSynthetic, token.employeeRecordId, operationId),
    db.prepare(`UPDATE auth_email_tokens SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL
      AND revoked_at IS NULL AND is_synthetic = ? AND purpose = 'manager_pin_recovery'
      AND delivery_status IN ('delivered', 'provider_accepted') AND expires_at > ?
      AND EXISTS (SELECT 1 FROM employee_auth_credentials WHERE employee_record_id = ? AND last_operation_id = ?)
      AND EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND revision = ?)`)
      .bind(now, token.id, isSynthetic, now, token.employeeRecordId, operationId, token.employeeRecordId, token.employeeRevision + 1),
    db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL
      AND EXISTS (SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at = ?)`)
      .bind(now, token.userId, token.id, now),
    db.prepare(`UPDATE auth_email_tokens SET revoked_at = ? WHERE user_id = ? AND id <> ?
      AND consumed_at IS NULL AND revoked_at IS NULL
      AND EXISTS (SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at = ?)`)
      .bind(now, token.userId, token.id, token.id, now),
    auditStatement(context, token.userId, "employee.auth.pin.recovered", token.employeeRecordId,
      { employeeId: employee.employeeId, recoveryMethod: "verified_email" }, now,
      "SELECT 1 FROM employee_auth_credentials WHERE employee_record_id = ? AND last_operation_id = ? " +
      "AND EXISTS (SELECT 1 FROM auth_email_tokens WHERE id = ? AND consumed_at = ?)",
      [token.employeeRecordId, operationId, token.id, now], "employee_record"),
  ]);
  if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1 || result[2]?.meta.changes !== 1) return expired(context);
  context.header("Cache-Control", "no-store");
  return context.json({ recovered: true, employeeId: employee.employeeId });
}

async function reserveEmailIssuance(db: D1Database, userId: string, tokenId: string, now: Date): Promise<boolean> {
  const createdAt = now.toISOString();
  return (await db.prepare(`INSERT INTO auth_email_rate_limits
      (user_id, window_started_at, request_count, last_requested_at, last_request_id)
    VALUES (?, ?, 1, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      window_started_at = CASE WHEN auth_email_rate_limits.window_started_at <= ? THEN excluded.window_started_at
        ELSE auth_email_rate_limits.window_started_at END,
      request_count = CASE WHEN auth_email_rate_limits.window_started_at <= ? THEN 1
        ELSE auth_email_rate_limits.request_count + 1 END,
      last_requested_at = excluded.last_requested_at, last_request_id = excluded.last_request_id
    WHERE auth_email_rate_limits.window_started_at <= ?
      OR (auth_email_rate_limits.request_count < ? AND auth_email_rate_limits.last_requested_at <= ?)`)
    .bind(userId, createdAt, createdAt, tokenId,
      new Date(now.getTime() - issuanceWindowMs).toISOString(), new Date(now.getTime() - issuanceWindowMs).toISOString(),
      new Date(now.getTime() - issuanceWindowMs).toISOString(), issuanceLimit,
      new Date(now.getTime() - resendCooldownMs).toISOString()).run()).meta.changes === 1;
}

// Import a digest only after the wrapper has authenticated the named staging
// request and validated the operator's independent delivery attestation. No
// email provider, test sink, raw code, or automatic identity verification.
async function registerStagingOwnerProof(context: RequestContext, user: AuthUser, proof: StagingOwnerProof) {
  if (user.email !== proof.email || user.isSynthetic !== 0 || user.role !== "owner") return false;
  const db = context.env.DB!;
  const emailHash = await digest(proof.email);
  const now = new Date();
  const createdAt = now.toISOString();
  if (proof.expiresAt <= createdAt) return false;
  // Same approval cannot be issued twice or resurrect a consumed/revoked token.
  const previous = await db.prepare(`SELECT user_id AS userId, expires_at AS expiresAt,
      consumed_at AS consumedAt, revoked_at AS revokedAt, delivery_status AS deliveryStatus
    FROM auth_email_tokens WHERE token_hash = ?`).bind(proof.tokenHash)
    .first<{ userId: string; expiresAt: string; consumedAt: string | null; revokedAt: string | null; deliveryStatus: string }>();
  if (previous) return previous.userId === user.id && previous.expiresAt === proof.expiresAt
    && !previous.consumedAt && !previous.revokedAt && previous.deliveryStatus === "delivered";
  const tokenId = crypto.randomUUID();
  if (!await reserveEmailIssuance(db, user.id, tokenId, now)) return false;
  try {
    const writes = await db.batch([
      // Insert first, so a uniqueness collision rolls back rather than revoking
      // the winning concurrent issuance. Delivery is an operator attestation,
      // not a successful provider attempt; provider metadata remains null.
      db.prepare(`INSERT INTO auth_email_tokens
        (id, user_id, purpose, token_hash, email_hash, user_revision, request_id, created_at,
          expires_at, delivery_status, is_synthetic)
        SELECT ?, user.id, 'account_email_verification', ?, ?, user.revision, ?, ?, ?, 'delivered', 0
        FROM users user JOIN protected_owner_bootstrap bootstrap ON bootstrap.user_id = user.id
        JOIN account_auth_credentials credential ON credential.user_id = user.id
        WHERE user.id = ? AND user.email = ? AND user.role = 'owner' AND user.status = 'active'
          AND user.is_synthetic = 0 AND user.revision = ? AND bootstrap.email_hash = ?
          AND bootstrap.completed_at IS NULL AND credential.password_hash IS NULL
          AND credential.email_verified_at IS NULL AND ? > ?
          AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role = 'owner' AND other.id <> user.id)`)
        .bind(tokenId, proof.tokenHash, emailHash, context.get("requestId"), createdAt, proof.expiresAt,
          user.id, proof.email, user.revision, emailHash, proof.expiresAt, createdAt),
      db.prepare(`UPDATE auth_email_tokens SET revoked_at = ? WHERE user_id = ? AND id <> ?
          AND purpose = 'account_email_verification' AND is_synthetic = 0 AND consumed_at IS NULL AND revoked_at IS NULL
          AND EXISTS (SELECT 1 FROM auth_email_tokens WHERE id = ? AND user_id = ?)`)
        .bind(createdAt, user.id, tokenId, tokenId, user.id),
      auditStatement(context, null, "auth.owner.bootstrap.operator_delivery_recorded", tokenId,
        { transport: "approved_operator_mailbox" }, createdAt,
        "SELECT 1 FROM auth_email_tokens WHERE id = ? AND user_id = ? AND delivery_status = 'delivered'", [tokenId, user.id], "auth_email_token"),
    ]);
    return writes[0]?.meta.changes === 1 && writes[2]?.meta.changes === 1;
  } catch { return false; }
}

async function reserveStagingOwnerAttempt(context: RequestContext, proof: StagingOwnerProof): Promise<boolean> {
  const now = new Date();
  const timestamp = now.toISOString();
  if (proof.expiresAt <= timestamp) return false;
  const result = await context.env.DB!.prepare(`UPDATE account_auth_credentials SET
      failed_attempts = CASE WHEN locked_until IS NOT NULL AND locked_until <= ? THEN 1 ELSE failed_attempts + 1 END,
      locked_until = CASE WHEN failed_attempts >= 4 AND locked_until IS NULL THEN ? ELSE NULL END,
      updated_at = ?
    WHERE password_hash IS NULL AND email_verified_at IS NULL
      AND (locked_until IS NULL OR locked_until <= ?)
      AND (failed_attempts < 5 OR (locked_until IS NOT NULL AND locked_until <= ?))
      AND EXISTS (SELECT 1 FROM protected_owner_bootstrap bootstrap JOIN users user ON user.id = bootstrap.user_id
        JOIN auth_email_tokens token ON token.user_id = user.id AND token.token_hash = ?
        WHERE user.id = account_auth_credentials.user_id AND user.email = ? AND user.role = 'owner'
          AND user.status = 'active' AND user.is_synthetic = 0 AND bootstrap.completed_at IS NULL
          AND bootstrap.email_hash = token.email_hash AND token.purpose = 'account_email_verification'
          AND token.is_synthetic = 0 AND token.user_revision = user.revision
          AND token.delivery_status = 'delivered' AND token.consumed_at IS NULL AND token.revoked_at IS NULL
          AND token.expires_at = ? AND token.expires_at > ?
          AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role = 'owner' AND other.id <> user.id))`)
    .bind(timestamp, new Date(now.getTime() + tokenLifetimeMs).toISOString(), timestamp, timestamp, timestamp,
      proof.tokenHash, proof.email, proof.expiresAt, timestamp).run();
  return result.meta.changes === 1;
}

async function issueToken(context: RequestContext, user: AuthUser, purpose: AuthPurpose, employee?: AuthEmployee,
  emailScope: "authenticated" | "owner_bootstrap" = "authenticated", targetEmail?: string) {
  const db = context.env.DB!;
  const now = new Date();
  const createdAt = now.toISOString();
  const tokenId = crypto.randomUUID();
  const rawToken = randomToken();
  const tokenHash = await digest(rawToken);
  const deliveryEmail = targetEmail?.trim().toLowerCase() ?? user.email.trim().toLowerCase();
  const emailHash = await digest(deliveryEmail);
  const isSynthetic = user.isSynthetic ?? 1;
  const expiresAt = new Date(now.getTime() + tokenLifetimeMs).toISOString();
  if (!await reserveEmailIssuance(db, user.id, tokenId, now)) return false;
  try {
    const inserted = await db.batch([
      db.prepare(`UPDATE auth_email_tokens SET revoked_at = ? WHERE user_id = ? AND purpose = ?
        AND consumed_at IS NULL AND revoked_at IS NULL`).bind(createdAt, user.id, purpose),
      db.prepare(`INSERT INTO auth_email_tokens
        (id, user_id, employee_record_id, purpose, token_hash, email_hash, user_revision, employee_revision,
         request_id, created_at, expires_at, delivery_status, is_synthetic)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ? WHERE EXISTS (
          SELECT 1 FROM users user WHERE user.id = ? AND user.revision = ? AND user.email = ?
            AND user.status = 'active' AND user.auth_provider = 'development' AND user.is_synthetic = ?)`)
        .bind(tokenId, user.id, employee?.id ?? null, purpose, tokenHash, emailHash, user.revision, employee?.revision ?? null,
          context.get("requestId"), createdAt, expiresAt, isSynthetic, user.id, user.revision, user.email, isSynthetic),
      auditStatement(context, null, "auth.email.delivery.queued", user.id, { purpose }, createdAt,
        "SELECT 1 FROM auth_email_tokens WHERE id = ? AND delivery_status = 'pending'", [tokenId]),
    ]);
    if (inserted[1]?.meta.changes !== 1) return false;
  } catch { return false; }
  const subject = purpose === "manager_pin_recovery" ? "Reset your NONNA staff PIN"
    : purpose === "account_password_recovery" ? "Recover your NONNA account"
      : targetEmail ? "Verify your replacement NONNA manager email" : "Verify your NONNA email";
  const message: AuthEmailMessage = {
    idempotencyKey: `auth-${purpose}:${tokenId}`,
    to: [deliveryEmail],
    subject,
    text: `Use this one-time code before ${expiresAt}: ${rawToken}`,
  };
  try {
    const delivery = await sendAuthEmail(context, message, tokenId, emailScope);
    const acceptedAt = new Date().toISOString();
    await db.batch([
      db.prepare(`UPDATE auth_email_tokens SET delivery_status = ?, provider_accepted_at = ?, provider_request_id = ?
        WHERE id = ? AND delivery_status = 'pending' AND revoked_at IS NULL`)
        .bind(delivery.deliveryStatus, delivery.deliveryStatus === "provider_accepted" ? acceptedAt : null,
          delivery.providerRequestId, tokenId),
      auditStatement(context, null, "auth.email.delivery.accepted", user.id,
        { purpose, deliveryStatus: delivery.deliveryStatus, ...(delivery.providerRequestId ? { providerRequestId: delivery.providerRequestId } : {}) }, acceptedAt,
        "SELECT 1 FROM auth_email_tokens WHERE id = ? AND delivery_status IN ('delivered', 'provider_accepted')", [tokenId]),
    ]);
    return true;
  } catch {
    const failedAt = new Date().toISOString();
    await db.batch([
      db.prepare(`UPDATE auth_email_tokens SET delivery_status = 'failed', revoked_at = ?
        WHERE id = ? AND delivery_status = 'pending' AND revoked_at IS NULL`).bind(failedAt, tokenId),
      auditStatement(context, null, "auth.email.delivery.failed", user.id, { purpose }, failedAt,
        "SELECT 1 FROM auth_email_tokens WHERE id = ? AND delivery_status = 'failed'", [tokenId]),
    ]).catch(() => undefined);
    return false;
  }
}

async function sendAuthEmail(context: RequestContext, message: AuthEmailMessage, tokenId: string,
  emailScope: "authenticated" | "owner_bootstrap" = "authenticated"): Promise<AuthEmailDelivery> {
  const bindings = context.env as AuthEmailBindings;
  const sink = bindings.AUTH_EMAIL_SINK;
  if (sink && context.env.APP_ENV !== "production") {
    await recordDeliveryAttempt(context, tokenId);
    const result = await sink.sendEmail(message);
    if (result.accepted !== true) throw new Error("mock email was not accepted");
    return { deliveryStatus: "delivered", providerRequestId: null };
  }
  if (emailScope === "owner_bootstrap" && isolatedOwnerBootstrapEmailSinkAuthorized(bindings)) {
    const ownerEmail = bindings.PROTECTED_OWNER_EMAIL?.trim().toLowerCase();
    if (!ownerEmail || message.to.length !== 1 || message.to[0]?.trim().toLowerCase() !== ownerEmail) {
      throw new Error("isolated owner verification must target the configured owner");
    }
    const messageJson = JSON.stringify(message);
    if (messageJson.length > 4096) throw new Error("isolated owner verification message exceeds its size limit");
    await recordDeliveryAttempt(context, tokenId);
    const stored = await context.env.DB!.prepare(`INSERT INTO e2e_auth_email_sink (token_id, message_json, created_at)
      VALUES (?, ?, ?) RETURNING token_id`)
      .bind(tokenId, messageJson, new Date().toISOString()).first<{ token_id: string }>();
    if (stored?.token_id !== tokenId) throw new Error("isolated owner verification message was not stored");
    return { deliveryStatus: "delivered", providerRequestId: null };
  }
  const isolatedAdapterAuthorized = context.env.APP_ENV === "development" && isLocalDevelopment(context)
    && typeof bindings.AUTH_EMAIL_FETCHER === "function"
    && String(bindings.AUTH_EMAIL_LIVE_ENABLED) === "true" && String(bindings.RESEND_DELIVERY_ENABLED) === "true"
    && Boolean(bindings.RESEND_API_KEY?.trim()) && Boolean(bindings.RESEND_REPLY_TO?.trim());
  const productionAuthorized = context.env.APP_ENV !== "production"
    ? authEmailLiveDeliveryAuthorized(bindings)
    : emailScope === "owner_bootstrap"
      ? productionOwnerBootstrapEmailAuthorized(bindings) && await pendingOwnerBootstrapDelivery(context, tokenId)
      : productionOwnerAccessAuthorized(bindings) && authEmailLiveDeliveryAuthorized(bindings);
  if (productionAuthorized || isolatedAdapterAuthorized) {
    const adapter = createResendAdapter({
      deliveryEnabled: bindings.RESEND_DELIVERY_ENABLED,
      apiKey: bindings.RESEND_API_KEY,
      replyTo: bindings.RESEND_REPLY_TO,
      fetcher: context.env.APP_ENV === "production" ? undefined : bindings.AUTH_EMAIL_FETCHER,
    });
    // Retry once in this request with the same idempotency key; an exhausted token is revoked.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await recordDeliveryAttempt(context, tokenId);
      try {
        const result = await adapter.sendEmail(message);
        if (result.accepted !== true) throw new Error("provider email was not accepted");
        return { deliveryStatus: "provider_accepted", providerRequestId: result.providerRequestId ?? null };
      } catch (error) {
        if (attempt === 0 && error instanceof ProviderAdapterError && error.retryable) continue;
        throw error;
      }
    }
    throw new Error("provider email attempt limit reached");
  }
  if (!isLocalDevelopment(context)) throw new Error("auth email delivery is disabled");
  await recordDeliveryAttempt(context, tokenId);
  pruneMailbox();
  localMailbox.push({ ...message, createdAt: Date.now() });
  if (localMailbox.length > 100) localMailbox.splice(0, localMailbox.length - 100);
  return { deliveryStatus: "delivered", providerRequestId: null };
}

async function recordDeliveryAttempt(context: RequestContext, tokenId: string) {
  const result = await context.env.DB!.prepare(`UPDATE auth_email_tokens
    SET delivery_attempt_count = delivery_attempt_count + 1, last_delivery_attempt_at = ?
    WHERE id = ? AND delivery_status = 'pending' AND revoked_at IS NULL AND delivery_attempt_count < 2`)
    .bind(new Date().toISOString(), tokenId).run();
  if (result.meta.changes !== 1) throw new Error("auth email attempt limit reached");
}

async function loadUser(context: RequestContext, id: string, roles: Array<"owner" | "marketing" | "manager">) {
  return context.env.DB!.prepare(`SELECT id, email, role, revision, is_synthetic AS isSynthetic FROM users
    WHERE id = ? AND status = 'active' AND auth_provider = 'development' AND is_synthetic = 1
      AND role IN (${roles.map(() => "?").join(",")})`)
    .bind(id, ...roles).first<AuthUser>();
}

async function managerSubject(context: RequestContext, userId: string) {
  const row = await context.env.DB!.prepare(`SELECT user.id, user.email, user.role, user.revision,
      user.is_synthetic AS isSynthetic,
      employee.id AS employeeId, employee.revision AS employeeRevision
    FROM users user JOIN employee_records employee ON employee.user_id = user.id
    WHERE user.id = ? AND user.role = 'manager' AND user.status = 'active' AND user.auth_provider = 'development'
      AND user.is_synthetic = 1
      AND employee.classification = 'M' AND employee.email = user.email
      AND employee.employment_status NOT IN ('resigned', 'suspended') LIMIT 1`)
    .bind(userId).first<AuthUser & { employeeId: string; employeeRevision: number }>();
  if (!row) return null;
  await context.env.DB!.prepare("INSERT INTO account_auth_credentials (user_id, updated_at) VALUES (?, ?) ON CONFLICT(user_id) DO NOTHING")
    .bind(row.id, new Date().toISOString()).run();
  return { user: { id: row.id, email: row.email, role: "manager" as const, revision: row.revision },
    employee: { id: row.employeeId, revision: row.employeeRevision } };
}

async function loadToken(context: RequestContext, rawToken: string, purpose: AuthPurpose, isSynthetic = 1) {
  const tokenHash = await digest(rawToken);
  return context.env.DB!.prepare(`SELECT token.id, token.user_id AS userId, token.employee_record_id AS employeeRecordId,
      token.purpose, token.email_hash AS emailHash,
      token.user_revision AS userRevision, token.employee_revision AS employeeRevision,
      token.expires_at AS expiresAt, token.consumed_at AS consumedAt, token.revoked_at AS revokedAt,
      token.delivery_status AS deliveryStatus, token.is_synthetic AS isSynthetic,
      user.is_synthetic AS userIsSynthetic, user.email, user.status AS userStatus,
      user.auth_provider AS authProvider, user.role, user.revision AS currentUserRevision,
      credential.verified_email_hash AS verifiedEmailHash, credential.email_verified_at AS verifiedAt,
      credential.revision AS credentialRevision,
      employee.employment_status AS employeeStatus, employee.classification AS employeeClassification,
      employee.revision AS currentEmployeeRevision,
      emailChange.id AS emailChangeRequestId, emailChange.pending_email_hash AS pendingEmailHash,
      emailChange.expires_at AS emailChangeExpiresAt
    FROM auth_email_tokens token JOIN users user ON user.id = token.user_id
    LEFT JOIN account_auth_credentials credential ON credential.user_id = user.id
    LEFT JOIN employee_records employee ON employee.id = token.employee_record_id
    LEFT JOIN employee_email_change_requests emailChange ON emailChange.user_id = user.id
      AND emailChange.employee_record_id = employee.id AND emailChange.completed_at IS NULL
      AND emailChange.revoked_at IS NULL AND emailChange.pending_email IS NOT NULL
    WHERE token.token_hash = ? AND token.purpose = ? AND token.is_synthetic = ? LIMIT 1`)
    .bind(tokenHash, purpose, isSynthetic).first<AuthTokenRow>();
}

async function tokenIsCurrent(token: AuthTokenRow, requireVerified = false) {
  const now = new Date().toISOString();
  if (token.consumedAt || token.revokedAt || !["delivered", "provider_accepted"].includes(token.deliveryStatus) || token.expiresAt <= now
    || token.userStatus !== "active" || token.authProvider !== "development" || token.currentUserRevision !== token.userRevision
    || token.isSynthetic !== token.userIsSynthetic) return false;
  if (token.purpose === "manager_email_verification" && token.emailChangeRequestId && token.pendingEmailHash) {
    if (!token.emailChangeExpiresAt || token.emailChangeExpiresAt <= now
      || !constantTimeEqual(token.pendingEmailHash, token.emailHash)) return false;
  } else {
    const currentEmailHash = await digest(token.email.trim().toLowerCase());
    if (!constantTimeEqual(currentEmailHash, token.emailHash)) return false;
  }
  if (token.employeeRecordId && (token.employeeClassification !== "M" || !token.currentEmployeeRevision
    || token.currentEmployeeRevision !== token.employeeRevision || token.employeeStatus === "resigned" || token.employeeStatus === "suspended")) return false;
  if (requireVerified && (!token.verifiedEmailHash || !token.verifiedAt || !constantTimeEqual(token.verifiedEmailHash, token.emailHash))) return false;
  return true;
}

async function emailMatches(context: RequestContext, userId: string, email: string) {
  const verified = await context.env.DB!.prepare(`SELECT verified_email_hash AS hash FROM account_auth_credentials
    WHERE user_id = ? AND email_verified_at IS NOT NULL`).bind(userId).first<{ hash: string }>();
  return verified ? constantTimeEqual(verified.hash, await digest(email.trim().toLowerCase())) : false;
}

async function recordPasswordFailure(context: RequestContext, userId: string, passwordHash: string, now: Date) {
  const nowIso = now.toISOString();
  const nextLock = new Date(now.getTime() + loginCooldownMs).toISOString();
  await context.env.DB!.prepare(`UPDATE account_auth_credentials SET
      failed_attempts = CASE WHEN locked_until IS NOT NULL AND locked_until <= ? THEN 1 ELSE min(failed_attempts + 1, 5) END,
      locked_until = CASE WHEN locked_until IS NOT NULL AND locked_until <= ? THEN NULL
        WHEN failed_attempts >= 4 THEN ? ELSE NULL END,
      updated_at = ? WHERE user_id = ? AND password_hash = ?`)
    .bind(nowIso, nowIso, nextLock, nowIso, userId, passwordHash).run();
}

async function audit(context: RequestContext, actorId: string | null, action: string, entityId: string, details: object, now: string) {
  await auditStatement(context, actorId, action, entityId, details, now).run();
}

function auditStatement(context: RequestContext, actorId: string | null, action: string, entityId: string, details: object,
  now: string, guard?: string, guardValues: Array<string | number> = [], entityType: "user" | "employee_record" | "auth_email_token" = "user") {
  const base = `INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)`;
  const values = [crypto.randomUUID(), actorId, action, entityType, entityId, context.get("requestId"), now, JSON.stringify(details)];
  return guard
    ? context.env.DB!.prepare(`${base} SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (${guard})`).bind(...values, ...guardValues)
    : context.env.DB!.prepare(`${base} VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(...values);
}

async function readInput<T>(context: RequestContext, schema: z.ZodType<T>, maxBytes = 4096): Promise<T | Response> {
  const body = await readBoundedJsonBody(context.req.raw, maxBytes);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
    "Check the sign-in request and try again.", body.kind === "too-large" ? 413 : 400);
  const parsed = schema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the sign-in fields and try again.", 422);
  return parsed.data;
}

async function localPost(context: RequestContext) {
  if (!isLocalDevelopment(context)) return false;
  if (!sameOrigin(context)) return false;
  return context.req.header("content-type")?.toLowerCase().startsWith("application/json") ?? false;
}

async function protectedPost(context: RequestContext) {
  if (!protectedExecutionEnabled(context) || !sameOrigin(context)) return false;
  return context.req.header("content-type")?.toLowerCase().startsWith("application/json") ?? false;
}

async function ownerBootstrapRequestPost(context: RequestContext) {
  if (String(context.env.APP_ENV) === "staging" && (!stagingOwnerProof(context.env) || !stagingMfaScope(context.env))) return false;
  if (context.env.APP_ENV === "production") {
    return productionOwnerBootstrapEmailAuthorized(context.env)
      && sameOrigin(context)
      && (context.req.header("content-type")?.toLowerCase().startsWith("application/json") ?? false);
  }
  return protectedPost(context);
}

async function ownerBootstrapPost(context: RequestContext) {
  if (context.env.APP_ENV === "production") {
    return productionOwnerBootstrapAuthorized(context.env)
      && sameOrigin(context)
      && (context.req.header("content-type")?.toLowerCase().startsWith("application/json") ?? false);
  }
  return protectedPost(context);
}

async function pendingOwnerBootstrapDelivery(context: RequestContext, tokenId: string) {
  const ownerEmail = (context.env as AuthEmailBindings).PROTECTED_OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail || !context.env.DB) return false;
  const emailHash = await digest(ownerEmail);
  return Boolean(await context.env.DB.prepare(`SELECT 1 AS pending
    FROM auth_email_tokens token
    JOIN protected_owner_bootstrap bootstrap ON bootstrap.singleton_id = 1
      AND bootstrap.user_id = token.user_id AND bootstrap.email_hash = token.email_hash
    JOIN users owner ON owner.id = token.user_id AND owner.email = ? AND owner.role = 'owner'
      AND owner.status = 'active' AND owner.is_synthetic = 0
    JOIN account_auth_credentials credential ON credential.user_id = owner.id
      AND credential.password_hash IS NULL AND credential.email_verified_at IS NULL
    WHERE token.id = ? AND token.purpose = 'account_email_verification' AND token.is_synthetic = 0
      AND token.email_hash = ? AND token.delivery_status = 'pending' AND token.revoked_at IS NULL
      AND token.consumed_at IS NULL AND token.expires_at > ? AND bootstrap.completed_at IS NULL LIMIT 1`)
    .bind(ownerEmail, tokenId, emailHash, new Date().toISOString()).first());
}

async function localActor(context: RequestContext, mutation: boolean): Promise<Actor | Response> {
  if (!await localPost(context)) return notFound(context);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local development workspace.", 401);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

function accepted(context: RequestContext) {
  context.header("Cache-Control", "no-store");
  return context.json({ accepted: true }, 202);
}

function expired(context: RequestContext) {
  return apiFailure(context, "INVALID_REQUEST", "The one-time link is invalid or expired.", 410);
}

function forbidden(context: RequestContext) {
  return apiFailure(context, "FORBIDDEN", "This local account cannot use that recovery action.", 403);
}

function notFound(context: RequestContext) {
  return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
}

function pruneMailbox() {
  const cutoff = Date.now() - tokenLifetimeMs;
  for (let index = localMailbox.length - 1; index >= 0; index -= 1) {
    if (localMailbox[index]!.createdAt < cutoff) localMailbox.splice(index, 1);
  }
}
