DROP TRIGGER IF EXISTS protected_manager_user_email_change_guard;
DROP TRIGGER IF EXISTS protected_manager_employee_email_change_guard;

CREATE TRIGGER protected_manager_user_email_change_guard
BEFORE UPDATE OF email ON users
WHEN NEW.email <> OLD.email
  AND OLD.is_synthetic = 0
  AND OLD.auth_provider = 'development'
  AND OLD.role = 'manager'
  AND EXISTS (
    SELECT 1 FROM employee_records employee
    WHERE employee.user_id = OLD.id AND employee.classification = 'M'
      AND employee.is_synthetic = 0
  )
  AND NOT EXISTS (
    SELECT 1 FROM employee_email_change_requests change
    JOIN auth_email_tokens token ON token.user_id = change.user_id
      AND token.employee_record_id = change.employee_record_id AND token.purpose = 'manager_email_verification'
      AND token.email_hash = change.pending_email_hash AND token.is_synthetic = 0 AND token.consumed_at IS NOT NULL
    WHERE change.user_id = OLD.id AND change.pending_email = lower(NEW.email)
      AND change.user_revision = OLD.revision AND change.completed_at IS NULL AND change.revoked_at IS NULL
      AND change.expires_at > NEW.updated_at
      AND EXISTS (SELECT 1 FROM employee_records employee WHERE employee.id = change.employee_record_id
        AND employee.user_id = OLD.id AND employee.revision = change.employee_revision
        AND employee.is_synthetic = 0 AND employee.classification = 'M'
        AND employee.employment_status <> 'resigned')
  )
  AND NOT (
    NEW.status = 'disabled'
    AND NEW.email = 'former+' || OLD.id || '@invalid.nonna.local'
    AND EXISTS (SELECT 1 FROM privacy_tombstones tombstone JOIN privacy_requests request
      ON request.id = tombstone.request_id AND request.target_hash = tombstone.target_hash
      WHERE tombstone.record_type = 'staff' AND tombstone.operation = 'offboard' AND tombstone.is_synthetic = 0
        AND request.record_type = 'staff' AND request.request_type = 'offboard' AND request.status = 'approved'
        AND request.target_id = OLD.id)
  )
BEGIN
  SELECT RAISE(ABORT, 'protected_manager_email_change_requires_verified_token');
END;

CREATE TRIGGER protected_manager_employee_email_change_guard
BEFORE UPDATE OF email ON employee_records
WHEN NEW.email <> OLD.email
  AND OLD.is_synthetic = 0
  AND OLD.classification = 'M'
  AND EXISTS (SELECT 1 FROM users manager WHERE manager.id = OLD.user_id
    AND manager.is_synthetic = 0 AND manager.auth_provider = 'development' AND manager.role = 'manager')
  AND NOT EXISTS (
    SELECT 1 FROM employee_email_change_requests change
    JOIN auth_email_tokens token ON token.user_id = change.user_id
      AND token.employee_record_id = change.employee_record_id AND token.purpose = 'manager_email_verification'
      AND token.email_hash = change.pending_email_hash AND token.is_synthetic = 0 AND token.consumed_at IS NOT NULL
    WHERE change.employee_record_id = OLD.id AND change.user_id = OLD.user_id
      AND change.pending_email = lower(NEW.email) AND change.employee_revision = OLD.revision
      AND change.completed_at IS NULL AND change.revoked_at IS NULL
      AND change.expires_at > NEW.updated_at
      AND OLD.is_synthetic = 0 AND OLD.classification = 'M'
  )
  AND NOT (
    NEW.email = 'former+' || OLD.id || '@invalid.nonna.local'
    AND EXISTS (SELECT 1 FROM users manager WHERE manager.id = OLD.user_id AND manager.status = 'disabled')
    AND EXISTS (SELECT 1 FROM privacy_tombstones tombstone JOIN privacy_requests request
      ON request.id = tombstone.request_id AND request.target_hash = tombstone.target_hash
      WHERE tombstone.record_type = 'staff' AND tombstone.operation = 'offboard' AND tombstone.is_synthetic = 0
        AND request.record_type = 'staff' AND request.request_type = 'offboard' AND request.status = 'approved'
        AND request.target_id = OLD.user_id)
  )
BEGIN
  SELECT RAISE(ABORT, 'protected_manager_email_change_requires_verified_token');
END;
