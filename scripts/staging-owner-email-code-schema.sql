-- Apply only to the existing isolated staging D1, after staging-owner-mfa-schema.sql.
-- Not a production migration. No account, token or credential is seeded.
CREATE TABLE staging_owner_email_challenges (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), binding_hash TEXT NOT NULL CHECK(length(binding_hash)=64),
  code_hash TEXT NOT NULL CHECK(length(code_hash)=64), issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  delivered INTEGER NOT NULL DEFAULT 0 CHECK(delivered IN (0,1)),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
  consumed INTEGER NOT NULL DEFAULT 0 CHECK(consumed IN (0,1)), operation_id TEXT UNIQUE,
  CHECK(expires_at > issued_at), CHECK((consumed = 1) = (operation_id IS NOT NULL))
);
CREATE INDEX staging_owner_email_challenges_owner_time ON staging_owner_email_challenges(owner_id,issued_at);
CREATE TABLE staging_owner_email_factors (
  user_id TEXT PRIMARY KEY REFERENCES users(id), factor_id TEXT NOT NULL UNIQUE,
  approval_id TEXT NOT NULL UNIQUE, key_id TEXT NOT NULL CHECK(length(key_id)=64),
  verified_at TEXT NOT NULL, revoked_at TEXT, UNIQUE(user_id,factor_id)
);
CREATE TABLE staging_owner_email_sessions (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL, factor_id TEXT NOT NULL, credential_revision INTEGER NOT NULL,
  user_revision INTEGER NOT NULL, wall_hash TEXT NOT NULL CHECK(length(wall_hash)=64),
  verified_at TEXT NOT NULL, challenge_id TEXT NOT NULL UNIQUE REFERENCES staging_owner_email_challenges(id),
  FOREIGN KEY(user_id,factor_id) REFERENCES staging_owner_email_factors(user_id,factor_id)
);
