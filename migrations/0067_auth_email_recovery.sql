CREATE TABLE sessions_replacement (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_seen_at TEXT,
  auth_method TEXT NOT NULL DEFAULT 'development'
    CHECK (auth_method IN ('development', 'employee_pin', 'email_password'))
);

INSERT INTO sessions_replacement
  (id, user_id, token_hash, csrf_token, issued_at, expires_at, revoked_at, last_seen_at, auth_method)
SELECT id, user_id, token_hash, csrf_token, issued_at, expires_at, revoked_at, last_seen_at, auth_method
FROM sessions;

DROP TABLE sessions;
ALTER TABLE sessions_replacement RENAME TO sessions;
CREATE INDEX sessions_active_lookup ON sessions (token_hash, expires_at) WHERE revoked_at IS NULL;

CREATE TRIGGER employee_pin_session_limit
BEFORE INSERT ON sessions
WHEN NEW.auth_method = 'employee_pin'
  AND (SELECT count(*) FROM sessions session
    WHERE session.user_id = NEW.user_id
      AND session.revoked_at IS NULL
      AND session.expires_at > NEW.issued_at
      AND session.issued_at > strftime('%Y-%m-%dT%H:%M:%fZ', NEW.issued_at, '-12 hours')
      AND COALESCE(session.last_seen_at, session.issued_at) > strftime('%Y-%m-%dT%H:%M:%fZ', NEW.issued_at, '-30 minutes')) >= 3
BEGIN
  SELECT RAISE(ABORT, 'employee_active_session_limit');
END;

CREATE TABLE account_auth_credentials (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  password_salt TEXT CHECK (password_salt IS NULL OR (length(password_salt) = 32 AND password_salt NOT GLOB '*[^a-f0-9]*')),
  password_hash TEXT CHECK (password_hash IS NULL OR (length(password_hash) = 64 AND password_hash NOT GLOB '*[^a-f0-9]*')),
  password_iterations INTEGER CHECK (password_iterations IS NULL OR password_iterations BETWEEN 100000 AND 500000),
  verified_email_hash TEXT CHECK (verified_email_hash IS NULL OR (length(verified_email_hash) = 64 AND verified_email_hash NOT GLOB '*[^a-f0-9]*')),
  email_verified_at TEXT,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  locked_until TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at TEXT NOT NULL,
  CHECK ((password_salt IS NULL AND password_hash IS NULL AND password_iterations IS NULL)
    OR (password_salt IS NOT NULL AND password_hash IS NOT NULL AND password_iterations IS NOT NULL)),
  CHECK ((verified_email_hash IS NULL AND email_verified_at IS NULL)
    OR (verified_email_hash IS NOT NULL AND email_verified_at IS NOT NULL))
);

CREATE TRIGGER account_auth_credentials_insert_guard
BEFORE INSERT ON account_auth_credentials
WHEN NOT EXISTS (
  SELECT 1 FROM users user WHERE user.id = NEW.user_id AND user.auth_provider = 'development'
    AND user.role IN ('owner', 'marketing', 'manager')
)
BEGIN
  SELECT RAISE(ABORT, 'development_account_credentials_only');
END;

CREATE TRIGGER account_auth_credentials_update_guard
BEFORE UPDATE ON account_auth_credentials
WHEN NOT EXISTS (
  SELECT 1 FROM users user WHERE user.id = NEW.user_id AND user.auth_provider = 'development'
    AND user.role IN ('owner', 'marketing', 'manager')
)
BEGIN
  SELECT RAISE(ABORT, 'development_account_credentials_only');
END;

CREATE TRIGGER email_password_session_guard
BEFORE INSERT ON sessions
WHEN NEW.auth_method = 'email_password' AND NOT EXISTS (
  SELECT 1 FROM users user JOIN account_auth_credentials credential ON credential.user_id = user.id
  WHERE user.id = NEW.user_id AND user.status = 'active' AND user.auth_provider = 'development'
    AND user.role IN ('owner', 'marketing') AND credential.password_hash IS NOT NULL
    AND credential.email_verified_at IS NOT NULL AND credential.verified_email_hash IS NOT NULL
)
BEGIN
  SELECT RAISE(ABORT, 'email_password_session_requires_verified_development_account');
END;

CREATE TABLE auth_email_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  employee_record_id TEXT REFERENCES employee_records(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN (
    'account_email_verification', 'account_password_recovery',
    'manager_email_verification', 'manager_pin_recovery'
  )),
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64 AND token_hash NOT GLOB '*[^a-f0-9]*'),
  email_hash TEXT NOT NULL CHECK (length(email_hash) = 64 AND email_hash NOT GLOB '*[^a-f0-9]*'),
  user_revision INTEGER NOT NULL CHECK (user_revision > 0),
  employee_revision INTEGER CHECK (employee_revision IS NULL OR employee_revision > 0),
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL CHECK (expires_at > created_at),
  consumed_at TEXT,
  revoked_at TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'delivered', 'failed')),
  is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic = 1),
  CHECK ((purpose IN ('manager_email_verification', 'manager_pin_recovery')
      AND employee_record_id IS NOT NULL AND employee_revision IS NOT NULL)
    OR (purpose IN ('account_email_verification', 'account_password_recovery')
      AND employee_record_id IS NULL AND employee_revision IS NULL))
);

CREATE INDEX auth_email_tokens_user_purpose
  ON auth_email_tokens (user_id, purpose, created_at DESC);
CREATE INDEX auth_email_tokens_expiry
  ON auth_email_tokens (expires_at) WHERE consumed_at IS NULL AND revoked_at IS NULL;

CREATE TRIGGER auth_email_token_insert_guard
BEFORE INSERT ON auth_email_tokens
WHEN NOT EXISTS (
  SELECT 1 FROM users user WHERE user.id = NEW.user_id AND user.auth_provider = 'development'
    AND ((NEW.purpose IN ('account_email_verification', 'account_password_recovery') AND user.role IN ('owner', 'marketing'))
      OR (NEW.purpose IN ('manager_email_verification', 'manager_pin_recovery') AND user.role = 'manager'
        AND EXISTS (SELECT 1 FROM employee_records employee WHERE employee.id = NEW.employee_record_id
          AND employee.user_id = user.id AND employee.classification = 'M'
          AND employee.employment_status NOT IN ('resigned', 'suspended'))))
)
BEGIN
  SELECT RAISE(ABORT, 'development_auth_email_token_scope');
END;

CREATE TABLE auth_email_rate_limits (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  window_started_at TEXT NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count BETWEEN 1 AND 5),
  last_requested_at TEXT NOT NULL,
  last_request_id TEXT NOT NULL
);
