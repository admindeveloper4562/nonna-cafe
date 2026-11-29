ALTER TABLE sessions ADD COLUMN auth_method TEXT NOT NULL DEFAULT 'development'
  CHECK (auth_method IN ('development', 'employee_pin'));

CREATE TABLE employee_auth_credentials (
  employee_record_id TEXT PRIMARY KEY REFERENCES employee_records(id) ON DELETE CASCADE,
  setup_expires_at TEXT NOT NULL,
  activated_at TEXT,
  pin_salt TEXT CHECK (pin_salt IS NULL OR (length(pin_salt) = 32 AND pin_salt NOT GLOB '*[^0-9a-f]*')),
  pin_hash TEXT CHECK (pin_hash IS NULL OR (length(pin_hash) = 64 AND pin_hash NOT GLOB '*[^0-9a-f]*')),
  pin_iterations INTEGER CHECK (pin_iterations IS NULL OR pin_iterations BETWEEN 100000 AND 500000),
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  locked_until TEXT,
  credential_revision INTEGER NOT NULL DEFAULT 1 CHECK (credential_revision > 0),
  last_operation_id TEXT NOT NULL DEFAULT 'initial',
  reset_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((activated_at IS NULL AND pin_salt IS NULL AND pin_hash IS NULL AND pin_iterations IS NULL)
      OR (activated_at IS NOT NULL AND pin_salt IS NOT NULL AND pin_hash IS NOT NULL AND pin_iterations IS NOT NULL))
);

CREATE INDEX employee_auth_setup_expiry ON employee_auth_credentials (setup_expires_at, activated_at);

CREATE TABLE employee_id_reuse_pool (
  employee_id TEXT PRIMARY KEY,
  classification TEXT NOT NULL CHECK (classification IN ('S', 'R', 'C', 'M', 'O')),
  released_at TEXT NOT NULL,
  released_by TEXT NOT NULL REFERENCES users(id),
  CHECK (substr(employee_id, 1, 1) = classification AND length(employee_id) >= 4
    AND substr(employee_id, 2) NOT GLOB '*[^0-9]*')
);

CREATE INDEX employee_id_reuse_available ON employee_id_reuse_pool (classification, released_at, employee_id);

CREATE TRIGGER employee_id_reuse_pool_guard
BEFORE INSERT ON employee_id_reuse_pool
WHEN NOT EXISTS (
  SELECT 1 FROM employee_records employee
  JOIN employee_auth_credentials auth ON auth.employee_record_id = employee.id
  WHERE employee.employee_id = NEW.employee_id
    AND employee.classification = NEW.classification
    AND employee.user_id IS NULL
    AND auth.activated_at IS NULL
    AND auth.setup_expires_at <= NEW.released_at
)
BEGIN
  SELECT RAISE(ABORT, 'employee_id_activated_or_linked_cannot_be_reused');
END;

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
