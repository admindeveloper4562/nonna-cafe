// Staging-only challenge primitive. Callers require wrapper capability and current owner state.
// Integration must obtain the existing wrapper capability and check the singleton
// owner, current credential revision and purpose-specific authorization first.
export type EmailCodePurpose = "enrollment" | "login" | "revoke";
export type EmailCodeBinding = Readonly<{
  ownerId: string; email: string; purpose: EmailCodePurpose; requestId: string;
  credentialRevision: number; userRevision: number; wallHash: string;
}>;
export type EmailCodeDelivery = (message: Readonly<{ to: string; code: string; purpose: EmailCodePurpose; challengeId: string }>) => Promise<void>;
const encoder = new TextEncoder();
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
const lifetime = 5 * 60_000;
export const stagingEmailChallengeTable = `CREATE TABLE staging_owner_email_challenges (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, binding_hash TEXT NOT NULL,
  code_hash TEXT NOT NULL, issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  delivered INTEGER NOT NULL DEFAULT 0 CHECK(delivered IN (0,1)),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
  consumed INTEGER NOT NULL DEFAULT 0 CHECK(consumed IN (0,1)), operation_id TEXT UNIQUE,
  CHECK((consumed = 1) = (operation_id IS NOT NULL))
)`;
const bindingBytes = (binding: EmailCodeBinding) => JSON.stringify([
  "nonna-staging-owner-email-v1", binding.ownerId, binding.email, binding.purpose,
  binding.requestId, binding.credentialRevision, binding.userRevision, binding.wallHash,
]);
async function mac(key: CryptoKey, value: string) {
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}
function randomCode() {
  const n = new Uint32Array(1);
  do { crypto.getRandomValues(n); } while (n[0]! >= 4_294_000_000);
  return String(n[0]! % 1_000_000).padStart(6, "0");
}
export async function issueStagingEmailChallenge(db: D1Database, key: CryptoKey,
  binding: EmailCodeBinding, deliver: EmailCodeDelivery, now = Date.now()): Promise<string | null> {
  const id = crypto.randomUUID();
  const code = randomCode();
  const bound = await mac(key, bindingBytes(binding));
  const digest = await mac(key, JSON.stringify([id, bound, code]));
  try {
    // One atomic statement enforces account-wide cooldown and hourly budget.
    const result = await db.prepare(`INSERT INTO staging_owner_email_challenges
      (id, owner_id, binding_hash, code_hash, issued_at, expires_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (
        SELECT 1 FROM staging_owner_email_challenges WHERE owner_id = ? AND issued_at > ?)
      AND (SELECT COUNT(*) FROM staging_owner_email_challenges WHERE owner_id = ? AND issued_at > ?) < 5`)
      .bind(id, binding.ownerId, bound, digest, now, now + lifetime,
        binding.ownerId, now - 60_000, binding.ownerId, now - 3_600_000).run();
    if (result.meta.changes !== 1) return null;
    await deliver({ to: binding.email, code, purpose: binding.purpose, challengeId: id });
    const delivered = await db.prepare(`UPDATE staging_owner_email_challenges SET delivered = 1
      WHERE id = ? AND consumed = 0 AND delivered = 0 AND expires_at > ?`).bind(id, Date.now()).run();
    return delivered.meta.changes === 1 ? id : null;
  } catch { return null; }
}
// This statement must be included in the same atomic batch as the guarded
// privileged operation. A caller must not treat a preliminary read as evidence.
export async function consumeStagingEmailChallenge(db: D1Database, key: CryptoKey,
  binding: EmailCodeBinding, id: string, code: string, operationId: string, now = Date.now()): Promise<D1PreparedStatement> {
  const bound = await mac(key, bindingBytes(binding));
  const digest = await mac(key, JSON.stringify([id, bound, code]));
  return db.prepare(`UPDATE staging_owner_email_challenges SET attempts = attempts + 1,
    consumed = CASE WHEN code_hash = ? THEN 1 ELSE 0 END,
    operation_id = CASE WHEN code_hash = ? THEN ? ELSE NULL END
    WHERE id = ? AND owner_id = ? AND binding_hash = ? AND delivered = 1
      AND consumed = 0 AND attempts < 5 AND expires_at > ? `)
    .bind(digest, digest, operationId, id, binding.ownerId, bound, now);
}
