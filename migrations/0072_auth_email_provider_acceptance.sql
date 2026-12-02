CREATE TABLE auth_email_tokens_replacement (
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
  delivery_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (delivery_status IN ('pending', 'provider_accepted', 'delivered', 'failed')),
  is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic = 1),
  delivery_attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (delivery_attempt_count BETWEEN 0 AND 2),
  last_delivery_attempt_at TEXT,
  provider_accepted_at TEXT,
  provider_request_id TEXT CHECK (provider_request_id IS NULL OR length(provider_request_id) <= 256),
  CHECK ((delivery_attempt_count = 0 AND last_delivery_attempt_at IS NULL)
    OR (delivery_attempt_count > 0 AND last_delivery_attempt_at IS NOT NULL)),
  CHECK (
    (delivery_status = 'provider_accepted' AND provider_accepted_at IS NOT NULL)
    OR (delivery_status <> 'provider_accepted' AND provider_accepted_at IS NULL AND provider_request_id IS NULL)
  ),
  CHECK ((purpose IN ('manager_email_verification', 'manager_pin_recovery')
      AND employee_record_id IS NOT NULL AND employee_revision IS NOT NULL)
    OR (purpose IN ('account_email_verification', 'account_password_recovery')
      AND employee_record_id IS NULL AND employee_revision IS NULL))
);

INSERT INTO auth_email_tokens_replacement (
  id, user_id, employee_record_id, purpose, token_hash, email_hash, user_revision, employee_revision,
  request_id, created_at, expires_at, consumed_at, revoked_at, delivery_status, is_synthetic
)
SELECT
  id, user_id, employee_record_id, purpose, token_hash, email_hash, user_revision, employee_revision,
  request_id, created_at, expires_at, consumed_at, revoked_at, delivery_status, is_synthetic
FROM auth_email_tokens;

DROP TABLE auth_email_tokens;
ALTER TABLE auth_email_tokens_replacement RENAME TO auth_email_tokens;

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
