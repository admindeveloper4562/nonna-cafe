-- Apply ONLY to the existing isolated staging D1, via a separately approved
-- staging schema step. Never include this directory in production migrations.
CREATE TABLE staging_owner_mfa (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  factor_id TEXT NOT NULL UNIQUE,
  proof_token_id TEXT NOT NULL REFERENCES auth_email_tokens(id),
  key_id TEXT NOT NULL CHECK(length(key_id) = 64),
  nonce_hex TEXT NOT NULL CHECK(length(nonce_hex) = 24),
  ciphertext_hex TEXT NOT NULL CHECK(length(ciphertext_hex) = 72),
  expires_at TEXT NOT NULL,
  verified_at TEXT,
  revoked_at TEXT,
  last_used_step INTEGER NOT NULL DEFAULT -1 CHECK(last_used_step >= -1),
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK(failed_attempts BETWEEN 0 AND 5),
  locked_until TEXT,
  last_operation_id TEXT,
  UNIQUE(user_id, factor_id),
  CHECK(verified_at IS NULL OR last_used_step >= 0)
);
CREATE TABLE staging_owner_mfa_recovery (
  user_id TEXT NOT NULL,
  factor_id TEXT NOT NULL,
  code_hash TEXT NOT NULL CHECK(length(code_hash) = 64),
  used_at TEXT,
  operation_id TEXT,
  PRIMARY KEY(factor_id, code_hash),
  FOREIGN KEY(user_id, factor_id) REFERENCES staging_owner_mfa(user_id, factor_id),
  CHECK((used_at IS NULL) = (operation_id IS NULL))
);
CREATE TABLE staging_owner_mfa_sessions (
  session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  factor_id TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  method TEXT NOT NULL CHECK(method IN ('totp','recovery')),
  FOREIGN KEY(user_id, factor_id) REFERENCES staging_owner_mfa(user_id, factor_id)
);
