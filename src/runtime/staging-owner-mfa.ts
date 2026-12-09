import { evaluateRuntimePolicy, type RuntimeEnvironment } from "./environment-policy";
import { configuredStagingOwnerEmail, stagingOwnerOrigin } from "./staging-owner-enrollment";

export interface StagingOwnerMfaBindings {
  STAGING_OWNER_MFA_KEY?: string;
}
type Scope = { email: string; key: CryptoKey; keyId: string; wallHash: string };
const scopes = new WeakMap<object, Scope>();
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const decodeHex = (value: string) => Uint8Array.from(value.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16));
const encoder = new TextEncoder();
const hashPattern = /^[a-f0-9]{64}$/;
const restrictedFlags = [
  "PRODUCTION_AUTH_ENABLED", "PRODUCTION_OWNER_ACCESS_APPROVED", "PRODUCTION_OPERATION_ENABLED",
  "PRODUCTION_PUBLIC_CONTENT_ENABLED", "PRODUCTION_PUBLIC_CONTENT_APPROVED", "PRODUCTION_SECURITY_REVIEW_APPROVED",
  "PRODUCTION_RELEASE_APPROVED", "PRIVACY_POLICY_APPROVED", "TEST_OPERATION_ENABLED", "TEST_PUBLIC_CONTENT_ENABLED",
  "TEST_AUTH_EMAIL_SINK_ENABLED", "AUTH_EMAIL_LIVE_ENABLED", "RESEND_DELIVERY_ENABLED", "RESEND_LIVE_DELIVERY_APPROVED",
  "LINE_DELIVERY_ENABLED", "LINE_LIVE_DELIVERY_APPROVED", "RESERVATION_EMAIL_DELIVERY_ENABLED",
  "SYSTEM_NOTIFICATION_DELIVERY_ENABLED", "PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED", "PUBLIC_CONTENT_ENABLED",
  "MEDIA_PUBLISHING_ENABLED", "RESERVATIONS_ENABLED", "PUBLIC_FEEDBACK_ENABLED", "FEEDBACK_SURVEY_APPROVED",
  "PROTECTED_ACTUAL_FEEDBACK_ENABLED", "ANALYTICS_ENABLED", "PROTECTED_PRIVACY_ENABLED", "PROTECTED_EMPLOYEE_ROSTER_ENABLED",
  "PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED", "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED", "PROTECTED_STAFF_ORDERING_ENABLED",
  "PROTECTED_SERVICE_DAYS_ENABLED", "PROTECTED_ACTUAL_RESERVATIONS_ENABLED", "PROTECTED_ACTUAL_ARRIVALS_ENABLED",
  "PROTECTED_ZONE_LAYOUT_ENABLED", "PROTECTED_ACTUAL_REPORTING_ENABLED", "PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED",
  "PROTECTED_ACTUAL_KITCHEN_ENABLED", "PROTECTED_ACTUAL_FULFILLMENT_ENABLED", "PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED",
] as const satisfies readonly (keyof RuntimeEnvironment)[];

export async function sha256(value: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}
export function equalHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

// Called only after the wrapper authenticates the private Preview. No HTTP
// header, ordinary binding, or environment flag grants this capability.
export async function grantStagingOwnerMfa(env: RuntimeEnvironment, request: Request, rawKey: string | undefined,
  wallHash: string): Promise<boolean> {
  const email = configuredStagingOwnerEmail(env);
  if (!email || typeof rawKey !== "string" || !hashPattern.test(rawKey) || !hashPattern.test(wallHash)
    || new URL(request.url).origin !== stagingOwnerOrigin
    || env.APP_ENV !== "staging" || env.APP_LIFECYCLE !== "maintenance"
    || env.DATA_PROVENANCE !== "isolated" || env.RESOURCE_SCOPE !== "staging"
    || env.DEV_AUTH_ENABLED !== "false" || env.PROTECTED_AUTH_ENABLED !== "true"
    || env.PROTECTED_CMS_ENABLED !== "true" || !env.DB
    || evaluateRuntimePolicy(env).issues.length !== 0
    || restrictedFlags.some((flag) => env[flag] !== undefined && env[flag] !== "false")
    || env.RESEND_API_KEY || env.LINE_CHANNEL_ACCESS_TOKEN || "AUTH_EMAIL_SINK" in env || "AUTH_EMAIL_FETCHER" in env) return false;
  const keyId = await sha256(rawKey);
  if (equalHex(keyId, wallHash)) return false;
  const key = await crypto.subtle.importKey("raw", decodeHex(rawKey), "AES-GCM", false, ["encrypt", "decrypt"]);
  scopes.set(env, { email, key, keyId, wallHash });
  return true;
}
export function stagingMfaScope(env: RuntimeEnvironment): Scope | undefined {
  return env.APP_ENV === "staging" ? scopes.get(env) : undefined;
}

export type Factor = {
  userId: string; factorId: string; proofTokenId: string; keyId: string; nonce: string; ciphertext: string;
  expiresAt: string; verifiedAt: string | null; revokedAt: string | null; lastUsedStep: number;
};
const factorProjection = `user_id AS userId, factor_id AS factorId, proof_token_id AS proofTokenId, key_id AS keyId,
  nonce_hex AS nonce, ciphertext_hex AS ciphertext, expires_at AS expiresAt, verified_at AS verifiedAt,
  revoked_at AS revokedAt, last_used_step AS lastUsedStep`;
const contextBytes = (email: string, userId: string, factorId: string, keyId: string) =>
  encoder.encode(JSON.stringify(["nonna-staging-owner-totp-v1", stagingOwnerOrigin, email, userId, factorId, keyId]));

export async function encryptFactor(scope: Scope, userId: string, factorId: string, secret: Uint8Array<ArrayBuffer>) {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: contextBytes(scope.email, userId, factorId, scope.keyId), tagLength: 128 }, scope.key, secret);
  return { nonce: hex(nonce), ciphertext: hex(new Uint8Array(encrypted)) };
}
export async function decryptFactor(scope: Scope, factor: Factor): Promise<Uint8Array<ArrayBuffer> | null> {
  if (scope.keyId !== factor.keyId || !/^[a-f0-9]{24}$/.test(factor.nonce) || !/^[a-f0-9]{72}$/.test(factor.ciphertext)) return null;
  try {
    const secret = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: decodeHex(factor.nonce),
      additionalData: contextBytes(scope.email, factor.userId, factor.factorId, factor.keyId), tagLength: 128 }, scope.key, decodeHex(factor.ciphertext)));
    return secret.length === 20 ? secret : null;
  } catch { return null; }
}

export function base32(secret: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let value = 0, bits = 0, output = "";
  for (const byte of secret) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { bits -= 5; output += alphabet[(value >>> bits) & 31]; }
  }
  if (bits) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}
// RFC 6238 / RFC 4226: HMAC-SHA1, 30-second steps, six decimal digits.
export async function totpAt(secret: Uint8Array<ArrayBuffer>, step: number): Promise<string> {
  const counter = new ArrayBuffer(8);
  new DataView(counter).setBigUint64(0, BigInt(step));
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, counter));
  const offset = bytes[bytes.length - 1] & 15;
  const number = new DataView(bytes.buffer).getUint32(offset) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, "0");
}
export async function matchingStep(secret: Uint8Array<ArrayBuffer>, code: string, nowMs = Date.now()): Promise<number | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const step = Math.floor(nowMs / 30_000);
  let matched: number | null = null;
  for (const candidate of [step - 1, step, step + 1]) {
    if (candidate >= 0 && equalHex(await totpAt(secret, candidate), code)) matched = candidate;
  }
  return matched;
}
export function readFactor(db: D1Database, userId: string) {
  return db.prepare(`SELECT ${factorProjection} FROM staging_owner_mfa WHERE user_id = ?`).bind(userId).first<Factor>();
}

export async function reserveFactorAttempt(db: D1Database, factor: Factor, now: Date): Promise<boolean> {
  const timestamp = now.toISOString();
  const result = await db.prepare(`UPDATE staging_owner_mfa SET
    failed_attempts = CASE WHEN locked_until IS NOT NULL AND locked_until <= ? THEN 1 ELSE failed_attempts + 1 END,
    locked_until = CASE WHEN failed_attempts >= 4 AND locked_until IS NULL THEN ? ELSE NULL END
    WHERE user_id = ? AND factor_id = ? AND key_id = ? AND verified_at IS NOT NULL AND revoked_at IS NULL
      AND (locked_until IS NULL OR locked_until <= ?)
      AND (failed_attempts < 5 OR (locked_until IS NOT NULL AND locked_until <= ?))`)
    .bind(timestamp, new Date(now.getTime() + 5 * 60_000).toISOString(), factor.userId, factor.factorId, factor.keyId, timestamp, timestamp).run();
  return result.meta.changes === 1;
}

export async function recoveryDigest(userId: string, factorId: string, code: string) {
  return sha256(JSON.stringify(["nonna-staging-owner-recovery-v1", stagingOwnerOrigin, userId, factorId, code]));
}
export function generateRecoveryCodes(): string[] {
  return Array.from({ length: 8 }, () => hex(crypto.getRandomValues(new Uint8Array(16))));
}

// Every use of an owner session must have a current factor and a matching
// attestation, including sessions issued before this implementation existed.
export async function stagingOwnerSessionValid(env: RuntimeEnvironment & { DB?: D1Database }, userId: string, email: string, sessionId: string): Promise<boolean> {
  const scope = stagingMfaScope(env);
  const db = env.DB;
  if (!scope || !db || email !== scope.email) return false;
  try {
    const row = await db.prepare(`SELECT 1 AS permitted FROM staging_owner_mfa_sessions proof
      JOIN staging_owner_mfa factor ON factor.user_id = proof.user_id AND factor.factor_id = proof.factor_id
      JOIN users owner ON owner.id = proof.user_id
      JOIN protected_owner_bootstrap bootstrap ON bootstrap.user_id = owner.id AND bootstrap.completed_at IS NOT NULL
      JOIN sessions session ON session.id = proof.session_id AND session.user_id = owner.id
      WHERE proof.session_id = ? AND proof.user_id = ? AND factor.key_id = ? AND factor.verified_at IS NOT NULL
        AND factor.revoked_at IS NULL AND owner.email = ? AND owner.role = 'owner' AND owner.status = 'active'
        AND owner.is_synthetic = 0 AND session.revoked_at IS NULL AND session.expires_at > ?
        AND NOT EXISTS (SELECT 1 FROM users other WHERE other.role = 'owner' AND other.id <> owner.id)`)
      .bind(sessionId, userId, scope.keyId, scope.email, new Date().toISOString()).first<{ permitted: number }>();
    if (!row) return false;
    const factor = await readFactor(db, userId);
    return Boolean(factor && !factor.revokedAt && await decryptFactor(scope, factor));
  } catch { return false; }
}
