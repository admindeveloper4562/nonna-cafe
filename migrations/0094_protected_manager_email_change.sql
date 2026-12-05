CREATE TABLE employee_email_change_requests (
  id TEXT PRIMARY KEY,
  employee_record_id TEXT NOT NULL REFERENCES employee_records(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  pending_email TEXT,
  pending_email_hash TEXT NOT NULL CHECK (length(pending_email_hash) = 64 AND pending_email_hash NOT GLOB '*[^a-f0-9]*'),
  employee_revision INTEGER NOT NULL CHECK (employee_revision > 0),
  user_revision INTEGER NOT NULL CHECK (user_revision > 0),
  requested_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  requested_at TEXT NOT NULL,
  expires_at TEXT NOT NULL CHECK (expires_at > requested_at),
  completed_at TEXT,
  revoked_at TEXT,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic = 0),
  CHECK (completed_at IS NULL OR revoked_at IS NULL),
  CHECK ((pending_email IS NOT NULL AND completed_at IS NULL AND revoked_at IS NULL)
    OR (pending_email IS NULL AND (completed_at IS NOT NULL OR revoked_at IS NOT NULL)))
);

CREATE UNIQUE INDEX employee_email_change_one_pending
  ON employee_email_change_requests (employee_record_id) WHERE completed_at IS NULL AND revoked_at IS NULL;
CREATE UNIQUE INDEX employee_email_change_email_pending
  ON employee_email_change_requests (lower(pending_email))
  WHERE pending_email IS NOT NULL AND completed_at IS NULL AND revoked_at IS NULL;
CREATE INDEX employee_email_change_user_history
  ON employee_email_change_requests (user_id, requested_at DESC);

CREATE TRIGGER employee_email_change_request_insert_guard
BEFORE INSERT ON employee_email_change_requests
WHEN NEW.is_synthetic <> 0
  OR NEW.pending_email IS NULL
  OR NEW.pending_email <> lower(trim(NEW.pending_email))
  OR NOT EXISTS (
    SELECT 1 FROM employee_records employee JOIN users manager ON manager.id = employee.user_id
    JOIN users owner ON owner.id = NEW.requested_by
    WHERE employee.id = NEW.employee_record_id AND employee.user_id = NEW.user_id
      AND employee.revision = NEW.employee_revision AND employee.is_synthetic = 0
      AND employee.classification = 'M' AND employee.email = manager.email
      AND employee.employment_status NOT IN ('resigned', 'suspended')
      AND manager.revision = NEW.user_revision AND manager.is_synthetic = 0
      AND manager.auth_provider = 'development' AND manager.role = 'manager' AND manager.status = 'active'
      AND lower(manager.email) <> NEW.pending_email
      AND owner.role = 'owner' AND owner.auth_provider = 'development' AND owner.is_synthetic = 0
      AND owner.status = 'active'
      AND NOT EXISTS (SELECT 1 FROM users other WHERE lower(other.email) = NEW.pending_email AND other.id <> manager.id)
      AND NOT EXISTS (SELECT 1 FROM employee_records other WHERE lower(other.email) = NEW.pending_email
        AND other.id <> employee.id)
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_protected_employee_email_change_request');
END;

CREATE TRIGGER employee_email_change_request_update_guard
BEFORE UPDATE ON employee_email_change_requests
WHEN NEW.id <> OLD.id OR NEW.employee_record_id <> OLD.employee_record_id OR NEW.user_id <> OLD.user_id
  OR NEW.pending_email_hash <> OLD.pending_email_hash OR NEW.employee_revision <> OLD.employee_revision
  OR NEW.user_revision <> OLD.user_revision OR NEW.requested_by <> OLD.requested_by
  OR NEW.requested_at <> OLD.requested_at OR NEW.expires_at <> OLD.expires_at OR NEW.is_synthetic <> OLD.is_synthetic
  OR OLD.completed_at IS NOT NULL OR OLD.revoked_at IS NOT NULL
  OR NOT (
    (NEW.completed_at IS NULL AND NEW.revoked_at IS NOT NULL AND NEW.pending_email IS NULL)
    OR (NEW.completed_at IS NOT NULL AND NEW.revoked_at IS NULL AND NEW.pending_email IS NULL
      AND EXISTS (SELECT 1 FROM auth_email_tokens token WHERE token.user_id = OLD.user_id
        AND token.employee_record_id = OLD.employee_record_id AND token.purpose = 'manager_email_verification'
        AND token.email_hash = OLD.pending_email_hash AND token.is_synthetic = 0
        AND token.consumed_at = NEW.completed_at))
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_protected_employee_email_change_transition');
END;

CREATE TRIGGER protected_manager_user_email_change_guard
BEFORE UPDATE OF email ON users
WHEN NEW.email <> OLD.email AND NOT EXISTS (
  SELECT 1 FROM employee_email_change_requests change
  JOIN auth_email_tokens token ON token.user_id = change.user_id
    AND token.employee_record_id = change.employee_record_id AND token.purpose = 'manager_email_verification'
    AND token.email_hash = change.pending_email_hash AND token.is_synthetic = 0 AND token.consumed_at IS NOT NULL
  WHERE change.user_id = OLD.id AND change.pending_email = lower(NEW.email)
    AND change.user_revision = OLD.revision AND change.completed_at IS NULL AND change.revoked_at IS NULL
    AND change.expires_at > NEW.updated_at
    AND EXISTS (SELECT 1 FROM employee_records employee WHERE employee.id = change.employee_record_id
      AND employee.user_id = OLD.id AND employee.revision = change.employee_revision
      AND employee.is_synthetic = 0 AND employee.classification = 'M')
)
BEGIN
  SELECT RAISE(ABORT, 'protected_manager_email_change_requires_verified_token');
END;

CREATE TRIGGER protected_manager_employee_email_change_guard
BEFORE UPDATE OF email ON employee_records
WHEN NEW.email <> OLD.email AND NOT EXISTS (
  SELECT 1 FROM employee_email_change_requests change
  JOIN auth_email_tokens token ON token.user_id = change.user_id
    AND token.employee_record_id = change.employee_record_id AND token.purpose = 'manager_email_verification'
    AND token.email_hash = change.pending_email_hash AND token.is_synthetic = 0 AND token.consumed_at IS NOT NULL
  WHERE change.employee_record_id = OLD.id AND change.user_id = OLD.user_id
    AND change.pending_email = lower(NEW.email) AND change.employee_revision = OLD.revision
    AND change.completed_at IS NULL AND change.revoked_at IS NULL
    AND change.expires_at > NEW.updated_at AND OLD.is_synthetic = 0 AND OLD.classification = 'M'
)
BEGIN
  SELECT RAISE(ABORT, 'protected_manager_email_change_requires_verified_token');
END;
