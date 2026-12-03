ALTER TABLE employee_records ADD COLUMN is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic IN (0, 1));

CREATE TRIGGER employee_record_synthetic_status_immutable
BEFORE UPDATE OF is_synthetic ON employee_records
WHEN NEW.is_synthetic <> OLD.is_synthetic
BEGIN
  SELECT RAISE(ABORT, 'employee_record_synthetic_status_immutable');
END;

CREATE TRIGGER employee_record_identity_provenance_insert_guard
BEFORE INSERT ON employee_records
WHEN NEW.user_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM users user WHERE user.id = NEW.user_id AND user.is_synthetic = NEW.is_synthetic
)
BEGIN
  SELECT RAISE(ABORT, 'employee_record_identity_provenance_mismatch');
END;

CREATE TRIGGER employee_record_identity_provenance_update_guard
BEFORE UPDATE OF user_id, is_synthetic ON employee_records
WHEN NEW.user_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM users user WHERE user.id = NEW.user_id AND user.is_synthetic = NEW.is_synthetic
)
BEGIN
  SELECT RAISE(ABORT, 'employee_record_identity_provenance_mismatch');
END;
