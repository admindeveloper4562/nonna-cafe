import { z } from "zod";
import { apiFailure, digest, randomToken, sessionCookie, sessionProfile, type Actor, type RequestContext } from "./auth";
import { deriveSecretHash, toHex } from "./employee-auth";
import { consumeStagingEmailChallenge, issueStagingEmailChallenge, type EmailCodeBinding } from "../runtime/staging-owner-email-code";
import { stagingEmailScope } from "../runtime/staging-owner-email-scope";
import { stagingMfaScope } from "../runtime/staging-owner-mfa";

type Scope = NonNullable<ReturnType<typeof stagingEmailScope>>;
type Pending = { id: string; userRevision: number; credentialRevision: number };
type LoginOwner = { id: string; email: string; displayName: string; revision: number; passwordHash: string; emailHash: string };
const iterations = 200_000;
const sessionSeconds = 12 * 60 * 60;
const denied = (context: RequestContext) => apiFailure(context, "UNAUTHORIZED", "Owner verification could not be completed.", 401);
const unavailable = (context: RequestContext) => apiFailure(context, "SERVICE_UNAVAILABLE", "Owner verification is temporarily unavailable.", 503);
const uuid = z.string().uuid();
const code = z.string().regex(/^\d{6}$/);
export const emailEnrollmentSchema = z.object({ challengeId: uuid, code, password: z.string().min(12).max(128), passwordConfirmation: z.string().min(12).max(128) }).strict();
export const emailLoginCompletionFields = { challengeId: uuid, requestId: uuid, code };

// An expired, never-verified authenticator setup may remain in the database.
// Do not remove it, replace it, accept its proof or convert a verified/revoked factor.
const pendingGuard = `owner.role='owner' AND owner.status='active' AND owner.is_synthetic=0 AND owner.auth_provider='development'
  AND bootstrap.singleton_id=1 AND bootstrap.completed_at IS NULL AND bootstrap.email_hash=?
  AND credential.password_hash IS NULL AND credential.password_salt IS NULL AND credential.email_verified_at IS NULL AND credential.verified_email_hash IS NULL
  AND (credential.locked_until IS NULL OR credential.locked_until<=?)
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role='owner' AND other.id<>owner.id)
  AND NOT EXISTS (SELECT 1 FROM protected_auth_identities identity WHERE identity.user_id=owner.id)
  AND NOT EXISTS (SELECT 1 FROM staging_owner_email_factors factor WHERE factor.user_id=owner.id)
  AND NOT EXISTS (SELECT 1 FROM staging_owner_mfa factor WHERE factor.user_id=owner.id
    AND (factor.verified_at IS NOT NULL OR factor.revoked_at IS NOT NULL OR factor.expires_at>?))
  AND NOT EXISTS (SELECT 1 FROM auth_email_tokens token WHERE token.user_id=owner.id AND token.consumed_at IS NULL
    AND token.revoked_at IS NULL AND token.expires_at>?)`;
const pendingFrom = `FROM users owner JOIN account_auth_credentials credential ON credential.user_id=owner.id
  JOIN protected_owner_bootstrap bootstrap ON bootstrap.user_id=owner.id`;
async function readPending(db: D1Database, scope: Scope, at: string) {
  const emailHash = await digest(scope.email);
  return db.prepare(`SELECT owner.id, owner.revision AS userRevision, credential.revision AS credentialRevision
    ${pendingFrom} WHERE owner.email=? AND ${pendingGuard}`).bind(scope.email, emailHash, at, at, at).first<Pending>();
}
function binding(scope: Scope, owner: Pending, purpose: EmailCodeBinding["purpose"], requestId: string): EmailCodeBinding {
  return { ownerId: owner.id, email: scope.email, purpose, requestId, userRevision: owner.userRevision,
    credentialRevision: owner.credentialRevision, wallHash: scope.wallHash };
}
function operationGuard() {
  return `EXISTS (SELECT 1 FROM staging_owner_email_challenges challenge WHERE challenge.id=? AND challenge.owner_id=? AND challenge.operation_id=? AND challenge.consumed=1 AND challenge.delivered=1)`;
}
function audit(context: RequestContext, db: D1Database, ownerId: string, action: string, at: string, guard: string, values: string[]) {
  return db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'user', ?, ?, ?, '{}' WHERE ${guard}`)
    .bind(crypto.randomUUID(), ownerId, action, ownerId, context.get("requestId"), at, ...values);
}
async function distinctPassword(context: RequestContext, scope: Scope, password: string) {
  const hash = await digest(password);
  return hash !== scope.wallHash && hash !== scope.keyId && hash !== stagingMfaScope(context.env)?.keyId;
}
export async function requestEmailEnrollment(context: RequestContext) {
  const scope = stagingEmailScope(context.env), db = context.env.DB;
  if (!scope?.approval || !db) return denied(context);
  try {
    const at = new Date().toISOString();
    if (scope.approval.expiresAt <= at) return denied(context);
    const owner = await readPending(db, scope, at);
    if (!owner) return denied(context);
    const challengeId = await issueStagingEmailChallenge(db, scope.key, binding(scope, owner, "enrollment", scope.approval.id), scope.deliver);
    if (!challengeId) return unavailable(context);
    context.header("Cache-Control", "no-store");
    return context.json({ challengeId }, 202);
  } catch { return unavailable(context); }
}

export async function completeEmailEnrollment(context: RequestContext, input: z.infer<typeof emailEnrollmentSchema>) {
  const scope = stagingEmailScope(context.env), db = context.env.DB;
  if (!scope?.approval || !db || input.password !== input.passwordConfirmation || !await distinctPassword(context, scope, input.password)) return denied(context);
  try {
    const owner = await readPending(db, scope, new Date().toISOString());
    if (!owner) return denied(context);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const passwordHash = await deriveSecretHash(input.password, salt, iterations);
    const at = new Date().toISOString(), emailHash = await digest(scope.email);
    if (scope.approval.expiresAt <= at) return denied(context);
    const op = crypto.randomUUID(), factor = crypto.randomUUID();
    const consume = await consumeStagingEmailChallenge(db, scope.key, binding(scope, owner, "enrollment", scope.approval.id), input.challengeId, input.code, op, Date.parse(at));
    const evidence = operationGuard(), evidenceValues = [input.challengeId, owner.id, op] as const;
    const credentialGuard = `EXISTS (SELECT 1 FROM account_auth_credentials WHERE user_id=? AND password_hash=? AND email_verified_at=? AND verified_email_hash=?)`;
    const credentialValues = [owner.id, passwordHash, at, emailHash] as const;
    const completed = `EXISTS (SELECT 1 FROM protected_owner_bootstrap WHERE singleton_id=1 AND user_id=? AND email_hash=? AND completed_at=?)`;
    const completedValues = [owner.id, emailHash, at] as const;
    const result = await db.batch([
      consume,
      db.prepare(`UPDATE account_auth_credentials SET password_salt=?, password_hash=?, password_iterations=?,
        verified_email_hash=?, email_verified_at=?, failed_attempts=0, locked_until=NULL, revision=revision+1, updated_at=?
        WHERE user_id=? AND revision=? AND ${evidence} AND EXISTS (SELECT 1 ${pendingFrom}
          WHERE owner.id=? AND owner.email=? AND owner.revision=? AND ${pendingGuard})`)
        .bind(toHex(salt), passwordHash, iterations, emailHash, at, at, owner.id, owner.credentialRevision, ...evidenceValues,
          owner.id, scope.email, owner.userRevision, emailHash, at, at, at),
      db.prepare(`INSERT INTO protected_auth_identities (user_id,auth_method,created_at,activated_at)
        SELECT ?, 'email_password', ?, ? WHERE ${evidence} AND ${credentialGuard}`).bind(owner.id, at, at, ...evidenceValues, ...credentialValues),
      db.prepare(`UPDATE protected_owner_bootstrap SET completed_at=? WHERE singleton_id=1 AND user_id=? AND email_hash=? AND completed_at IS NULL
        AND ${evidence} AND ${credentialGuard} AND EXISTS (SELECT 1 FROM protected_auth_identities WHERE user_id=? AND auth_method='email_password' AND activated_at=?)`)
        .bind(at, owner.id, emailHash, ...evidenceValues, ...credentialValues, owner.id, at),
      db.prepare(`INSERT INTO staging_owner_email_factors (user_id,factor_id,approval_id,key_id,verified_at)
        SELECT ?,?,?,?,? WHERE ${evidence} AND ${completed}`).bind(owner.id, factor, scope.approval.id, scope.keyId, at, ...evidenceValues, ...completedValues),
      db.prepare(`UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL
        AND EXISTS (SELECT 1 FROM staging_owner_email_factors WHERE user_id=? AND factor_id=?)`).bind(at, owner.id, owner.id, factor),
      audit(context, db, owner.id, "auth.owner.email_factor.enrolled", at,
        "EXISTS (SELECT 1 FROM staging_owner_email_factors WHERE user_id=? AND factor_id=?)", [owner.id, factor]),
    ]);
    // A wrong code changes only its attempt counter; no owner privilege or session follows.
    if (result.length !== 7 || result.slice(0,5).some(entry => entry?.meta.changes !== 1) || result[6]?.meta.changes !== 1) return denied(context);
    context.header("Cache-Control", "no-store");
    return context.json({ verified: true, passwordCreated: true });
  } catch { return denied(context); }
}

const loginGuard = `owner.email=? AND owner.revision=? AND owner.role='owner' AND owner.status='active' AND owner.is_synthetic=0 AND owner.auth_provider='development'
  AND credential.password_hash=? AND credential.verified_email_hash=? AND credential.email_verified_at IS NOT NULL
  AND (credential.locked_until IS NULL OR credential.locked_until<=?)
  AND bootstrap.singleton_id=1 AND bootstrap.completed_at IS NOT NULL AND bootstrap.email_hash=credential.verified_email_hash
  AND factor.key_id=? AND factor.revoked_at IS NULL
  AND EXISTS (SELECT 1 FROM protected_auth_identities identity WHERE identity.user_id=owner.id AND identity.auth_method='email_password' AND identity.is_synthetic=0 AND identity.activated_at IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role='owner' AND other.id<>owner.id)
  AND NOT EXISTS (SELECT 1 FROM staging_owner_mfa totp WHERE totp.user_id=owner.id AND (totp.verified_at IS NOT NULL OR totp.revoked_at IS NOT NULL))`;
const loginFrom = `${pendingFrom} JOIN staging_owner_email_factors factor ON factor.user_id=owner.id`;
async function readLoginOwner(db: D1Database, scope: Scope, owner: LoginOwner, at: string) {
  return db.prepare(`SELECT owner.id, owner.revision AS userRevision, credential.revision AS credentialRevision, factor.factor_id AS factorId
    ${loginFrom} WHERE owner.id=? AND ${loginGuard}`).bind(owner.id, scope.email, owner.revision, owner.passwordHash, owner.emailHash, at, scope.keyId)
    .first<Pending & {factorId: string}>();
}

// Invoked only after the original passwordSession has verified password, email,
// protected identity and cooldown. The completion repeats that verification.
export async function emailOwnerLogin(context: RequestContext, owner: LoginOwner, password: string,
  completion?: { challengeId: string; requestId: string; code: string }) {
  const scope = stagingEmailScope(context.env), db = context.env.DB;
  if (!scope || !db || owner.email !== scope.email || !await distinctPassword(context, scope, password)) return denied(context);
  try {
    const at = new Date().toISOString();
    const current = await readLoginOwner(db, scope, owner, at);
    if (!current) return denied(context);
    if (!completion) {
      const requestId = crypto.randomUUID();
      const challengeId = await issueStagingEmailChallenge(db, scope.key, binding(scope, current, "login", requestId), scope.deliver);
      if (!challengeId) return unavailable(context);
      context.header("Cache-Control", "no-store");
      return context.json({ challengeId, requestId }, 202);
    }
    const sessionId = crypto.randomUUID(), token = randomToken(), csrfToken = randomToken();
    const tokenHash = await digest(token);
    const now = new Date(), issuedAt = now.toISOString();
    const evidence = operationGuard(), evidenceValues = [completion.challengeId, owner.id, sessionId] as const;
    const consume = await consumeStagingEmailChallenge(db, scope.key, binding(scope, current, "login", completion.requestId), completion.challengeId, completion.code, sessionId, now.getTime());
    const result = await db.batch([
      consume,
      db.prepare(`INSERT INTO sessions (id,user_id,token_hash,csrf_token,issued_at,expires_at,auth_method)
        SELECT ?,?,?,?,?,?,'email_password' WHERE ${evidence} AND EXISTS (SELECT 1 ${loginFrom}
          WHERE owner.id=? AND credential.revision=? AND factor.factor_id=? AND ${loginGuard})`)
        .bind(sessionId, owner.id, tokenHash, csrfToken, issuedAt, new Date(now.getTime()+sessionSeconds*1000).toISOString(), ...evidenceValues,
          owner.id, current.credentialRevision, current.factorId, scope.email, owner.revision, owner.passwordHash, owner.emailHash, issuedAt, scope.keyId),
      db.prepare(`INSERT INTO staging_owner_email_sessions (session_id,user_id,factor_id,credential_revision,user_revision,wall_hash,verified_at,challenge_id)
        SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM sessions WHERE id=? AND user_id=?) AND ${evidence}`)
        .bind(sessionId, owner.id, current.factorId, current.credentialRevision, current.userRevision, scope.wallHash, issuedAt, completion.challengeId, sessionId, owner.id, ...evidenceValues),
      db.prepare(`UPDATE sessions SET revoked_at=? WHERE user_id=? AND id<>? AND revoked_at IS NULL
        AND EXISTS (SELECT 1 FROM staging_owner_email_sessions WHERE session_id=? AND user_id=?)`).bind(issuedAt, owner.id, sessionId, sessionId, owner.id),
      db.prepare(`UPDATE account_auth_credentials SET failed_attempts=0,locked_until=NULL,updated_at=? WHERE user_id=?
        AND EXISTS (SELECT 1 FROM staging_owner_email_sessions WHERE session_id=? AND user_id=?)`).bind(issuedAt, owner.id, sessionId, owner.id),
      audit(context, db, owner.id, "auth.owner.email_factor.session.created", issuedAt,
        "EXISTS (SELECT 1 FROM staging_owner_email_sessions WHERE session_id=? AND user_id=?)", [sessionId, owner.id]),
    ]);
    if (result.length !== 6 || result.slice(0,3).some(entry => entry?.meta.changes !== 1) || result[5]?.meta.changes !== 1) return denied(context);
    const profile = await sessionProfile(db, { id: owner.id, email: owner.email, displayName: owner.displayName, role: "owner" }, csrfToken);
    context.header("Set-Cookie", sessionCookie(token, context.req.url, sessionSeconds));
    context.header("Cache-Control", "no-store");
    return context.json(profile, 201);
  } catch { return denied(context); }
}

// Revoke only the email factor attached to the currently authenticated session.
// A TOTP session, a stale session or a login challenge cannot authorize this.
export const emailRevocationSchema = z.object({ challengeId: uuid, code }).strict();
const revocationFrom = `FROM sessions session JOIN staging_owner_email_sessions proof ON proof.session_id=session.id
  JOIN staging_owner_email_factors factor ON factor.user_id=proof.user_id AND factor.factor_id=proof.factor_id
  JOIN users owner ON owner.id=proof.user_id AND session.user_id=owner.id
  JOIN account_auth_credentials credential ON credential.user_id=owner.id
  JOIN protected_owner_bootstrap bootstrap ON bootstrap.user_id=owner.id AND bootstrap.completed_at IS NOT NULL
  JOIN protected_auth_identities identity ON identity.user_id=owner.id AND identity.auth_method='email_password' AND identity.is_synthetic=0`;
const revocationGuard = `session.id=? AND session.csrf_token=? AND session.revoked_at IS NULL AND session.expires_at>?
  AND session.auth_method='email_password' AND owner.id=? AND owner.email=? AND owner.role='owner'
  AND owner.status='active' AND owner.is_synthetic=0 AND owner.auth_provider='development' AND identity.activated_at IS NOT NULL
  AND factor.key_id=? AND factor.revoked_at IS NULL AND proof.wall_hash=?
  AND proof.credential_revision=credential.revision AND proof.user_revision=owner.revision
  AND credential.email_verified_at IS NOT NULL AND credential.password_hash IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role='owner' AND other.id<>owner.id)
  AND NOT EXISTS (SELECT 1 FROM staging_owner_mfa totp WHERE totp.user_id=owner.id AND (totp.verified_at IS NOT NULL OR totp.revoked_at IS NOT NULL))`;
const revocationValues = (scope: Scope, actor: Actor, at: string) =>
  [actor.sessionId, actor.csrfToken, at, actor.user.id, scope.email, scope.keyId, scope.wallHash] as const;
export async function emailOwnerRevocation(context: RequestContext, actor: Actor, completion?: z.infer<typeof emailRevocationSchema>) {
  const scope = stagingEmailScope(context.env), db = context.env.DB;
  if (!scope || !db || actor.user.role !== "owner" || actor.user.email !== scope.email) return denied(context);
  try {
    const at = new Date().toISOString();
    const owner = await db.prepare(`SELECT owner.id, owner.revision AS userRevision, credential.revision AS credentialRevision, factor.factor_id AS factorId
      ${revocationFrom} WHERE ${revocationGuard}`).bind(...revocationValues(scope,actor,at)).first<Pending & {factorId: string}>();
    if (!owner) return denied(context);
    const bound = binding(scope, owner, "revoke", actor.sessionId);
    if (!completion) {
      const challengeId = await issueStagingEmailChallenge(db, scope.key, bound, scope.deliver);
      if (!challengeId) return unavailable(context);
      context.header("Cache-Control", "no-store");
      return context.json({ challengeId }, 202);
    }
    const operation = crypto.randomUUID();
    const now = new Date();
    const timestamp = now.toISOString();
    const evidence = operationGuard(), values = [completion.challengeId, owner.id, operation] as const;
    const consume = await consumeStagingEmailChallenge(db, scope.key, bound, completion.challengeId, completion.code, operation, now.getTime());
    const revoked = `EXISTS (SELECT 1 FROM staging_owner_email_factors WHERE user_id=? AND factor_id=? AND revoked_at=?)`;
    const revokedValues = [owner.id, owner.factorId, timestamp] as const;
    const result = await db.batch([
      consume,
      db.prepare(`UPDATE staging_owner_email_factors SET revoked_at=? WHERE user_id=? AND factor_id=? AND key_id=? AND revoked_at IS NULL
        AND ${evidence} AND EXISTS (SELECT 1 ${revocationFrom} WHERE ${revocationGuard} AND credential.revision=? AND owner.revision=? AND factor.factor_id=?)`)
        .bind(timestamp, owner.id, owner.factorId, scope.keyId, ...values, ...revocationValues(scope,actor,timestamp), owner.credentialRevision, owner.userRevision, owner.factorId),
      db.prepare(`UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL AND ${revoked} AND ${evidence}`)
        .bind(timestamp, owner.id, ...revokedValues, ...values),
      // Retain evidence without treating undelivered/unused codes as successfully verified.
      db.prepare(`UPDATE staging_owner_email_challenges SET attempts=5 WHERE owner_id=? AND consumed=0 AND ${revoked} AND ${evidence}`)
        .bind(owner.id, ...revokedValues, ...values),
      audit(context, db, owner.id, "auth.owner.email_factor.revoked", timestamp, `${revoked} AND ${evidence}`, [...revokedValues,...values]),
    ]);
    if (result.length !== 5 || result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1 || result[4]?.meta.changes !== 1) return denied(context);
    context.header("Set-Cookie", sessionCookie("", context.req.url, 0));
    context.header("Cache-Control", "no-store");
    return context.json({ revoked: true });
  } catch { return denied(context); }
}
