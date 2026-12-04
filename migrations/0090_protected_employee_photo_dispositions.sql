DROP TRIGGER IF EXISTS employee_retention_disposition_insert_guard;
DROP TRIGGER IF EXISTS employee_retention_disposition_update_guard;
DROP TRIGGER IF EXISTS employee_retention_disposition_delete_guard;
DROP TRIGGER IF EXISTS employee_privacy_hold_disposition_guard;
DROP TRIGGER IF EXISTS employee_photo_disposition_exception_guard;
DROP TRIGGER IF EXISTS employee_photo_disposition_exception_update_guard;

CREATE TABLE employee_retention_dispositions_replacement (
  id TEXT PRIMARY KEY,
  employee_record_id TEXT NOT NULL REFERENCES employee_records(id) ON DELETE RESTRICT,
  photo_id TEXT REFERENCES employee_profile_photos(id) ON DELETE RESTRICT,
  disposition_type TEXT NOT NULL CHECK (disposition_type IN ('employee_photo', 'staff_metadata')),
  reason_code TEXT NOT NULL CHECK (reason_code IN ('photo_replaced_30_days', 'former_employee_photo_90_days', 'staff_metadata_365_days')),
  eligibility_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('disposing', 'disposed')),
  requested_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  requested_at TEXT NOT NULL,
  disposed_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  disposed_at TEXT,
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  CHECK ((disposition_type = 'employee_photo' AND photo_id IS NOT NULL
      AND ((status = 'disposing' AND disposed_by IS NULL AND disposed_at IS NULL)
        OR (status = 'disposed' AND disposed_by IS NOT NULL AND disposed_at IS NOT NULL)))
    OR (disposition_type = 'staff_metadata' AND photo_id IS NULL AND status = 'disposed'
      AND disposed_by IS NOT NULL AND disposed_at IS NOT NULL AND requested_by = disposed_by
      AND is_synthetic = 1))
);

INSERT INTO employee_retention_dispositions_replacement
  (id, employee_record_id, photo_id, disposition_type, reason_code, eligibility_at, status,
   requested_by, requested_at, disposed_by, disposed_at, is_synthetic)
SELECT id, employee_record_id, photo_id, disposition_type, reason_code, eligibility_at, status,
       requested_by, requested_at, disposed_by, disposed_at, is_synthetic
FROM employee_retention_dispositions;

DROP TABLE employee_retention_dispositions;
ALTER TABLE employee_retention_dispositions_replacement RENAME TO employee_retention_dispositions;

CREATE UNIQUE INDEX employee_photo_disposition_once
  ON employee_retention_dispositions (photo_id) WHERE photo_id IS NOT NULL;
CREATE UNIQUE INDEX employee_metadata_disposition_once
  ON employee_retention_dispositions (employee_record_id) WHERE disposition_type = 'staff_metadata';
CREATE INDEX employee_retention_disposition_staff
  ON employee_retention_dispositions (employee_record_id, status, requested_at DESC);

CREATE TRIGGER employee_retention_disposition_insert_guard
BEFORE INSERT ON employee_retention_dispositions
WHEN NOT EXISTS (SELECT 1 FROM users owner WHERE owner.id = NEW.requested_by
    AND owner.role = 'owner' AND owner.auth_provider = 'development' AND owner.is_synthetic = NEW.is_synthetic)
  OR NOT (
    (NEW.disposition_type = 'employee_photo' AND NEW.status = 'disposing' AND (
      (NEW.reason_code = 'photo_replaced_30_days' AND EXISTS (
        SELECT 1 FROM employee_profile_photos photo JOIN employee_records employee ON employee.id = photo.employee_record_id
        WHERE photo.id = NEW.photo_id AND photo.employee_record_id = NEW.employee_record_id
          AND photo.is_synthetic = NEW.is_synthetic AND employee.is_synthetic = NEW.is_synthetic
          AND employee.classification <> 'O'
          AND photo.replaced_at IS NOT NULL
          AND strftime('%Y-%m-%dT%H:%M:%fZ', photo.replaced_at, '+30 days') <= NEW.requested_at
          AND NEW.eligibility_at = strftime('%Y-%m-%dT%H:%M:%fZ', photo.replaced_at, '+30 days')
          AND (employee.user_id IS NULL OR EXISTS (SELECT 1 FROM users user WHERE user.id = employee.user_id
            AND user.auth_provider = 'development' AND user.is_synthetic = NEW.is_synthetic AND user.role <> 'owner'))
          AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
            AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1 AND hold.is_synthetic = NEW.is_synthetic)
          AND NOT EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
            AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1
            AND exception.is_synthetic = NEW.is_synthetic
            AND (exception.expires_at IS NULL OR exception.expires_at > NEW.requested_at))
      )) OR (NEW.reason_code = 'former_employee_photo_90_days' AND EXISTS (
        SELECT 1 FROM employee_profile_photos photo JOIN employee_records employee ON employee.id = photo.employee_record_id
        WHERE photo.id = NEW.photo_id AND photo.employee_record_id = NEW.employee_record_id
          AND photo.is_synthetic = NEW.is_synthetic AND employee.is_synthetic = NEW.is_synthetic
          AND employee.classification <> 'O'
          AND employee.employment_status = 'resigned'
          AND strftime('%Y-%m-%dT%H:%M:%fZ', COALESCE((
            SELECT event.occurred_at FROM audit_events event WHERE event.entity_type = 'employee_record'
              AND event.entity_id = employee.id AND event.action = 'employee.employment.status.changed'
              AND json_extract(event.details_json, '$.employmentStatus') = 'resigned'
            ORDER BY event.occurred_at DESC LIMIT 1
          ), employee.updated_at), '+90 days') <= NEW.requested_at
          AND NEW.eligibility_at = strftime('%Y-%m-%dT%H:%M:%fZ', COALESCE((
            SELECT event.occurred_at FROM audit_events event WHERE event.entity_type = 'employee_record'
              AND event.entity_id = employee.id AND event.action = 'employee.employment.status.changed'
              AND json_extract(event.details_json, '$.employmentStatus') = 'resigned'
            ORDER BY event.occurred_at DESC LIMIT 1
          ), employee.updated_at), '+90 days')
          AND (employee.user_id IS NULL OR EXISTS (SELECT 1 FROM users user WHERE user.id = employee.user_id
            AND user.auth_provider = 'development' AND user.is_synthetic = NEW.is_synthetic AND user.role <> 'owner'))
          AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
            AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1 AND hold.is_synthetic = NEW.is_synthetic)
          AND NOT EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
            AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1
            AND exception.is_synthetic = NEW.is_synthetic
            AND (exception.expires_at IS NULL OR exception.expires_at > NEW.requested_at))
      ))
    )) OR (NEW.is_synthetic = 1 AND NEW.disposition_type = 'staff_metadata' AND NEW.status = 'disposed'
      AND NEW.reason_code = 'staff_metadata_365_days' AND NEW.photo_id IS NULL AND EXISTS (
        SELECT 1 FROM employee_records employee JOIN users user ON user.id = employee.user_id
        WHERE employee.id = NEW.employee_record_id AND employee.is_synthetic = 1 AND employee.employment_status = 'resigned'
          AND employee.classification <> 'O' AND employee.full_name = 'Former employee'
          AND employee.nickname IS NULL AND employee.phone IS NULL AND employee.position = 'Former employee'
          AND employee.email = 'former+' || employee.id || '@invalid.nonna.local'
          AND employee.supervisor_user_id IS NULL AND employee.internal_notes IS NULL
          AND strftime('%Y-%m-%dT%H:%M:%fZ', COALESCE((
            SELECT event.occurred_at FROM audit_events event WHERE event.entity_type = 'employee_record'
              AND event.entity_id = employee.id AND event.action = 'employee.employment.status.changed'
              AND json_extract(event.details_json, '$.employmentStatus') = 'resigned'
            ORDER BY event.occurred_at DESC LIMIT 1
          ), employee.updated_at), '+365 days') <= NEW.requested_at
          AND NEW.eligibility_at = strftime('%Y-%m-%dT%H:%M:%fZ', COALESCE((
            SELECT event.occurred_at FROM audit_events event WHERE event.entity_type = 'employee_record'
              AND event.entity_id = employee.id AND event.action = 'employee.employment.status.changed'
              AND json_extract(event.details_json, '$.employmentStatus') = 'resigned'
            ORDER BY event.occurred_at DESC LIMIT 1
          ), employee.updated_at), '+365 days')
          AND user.id = employee.user_id AND user.auth_provider = 'development' AND user.is_synthetic = 1
          AND user.role <> 'owner' AND user.status = 'disabled' AND user.display_name = 'Former employee'
          AND user.email = 'former+' || user.id || '@invalid.nonna.local' AND user.provider_subject IS NULL
          AND NOT EXISTS (SELECT 1 FROM account_auth_credentials credential WHERE credential.user_id = employee.user_id
            AND (credential.password_salt IS NOT NULL OR credential.password_hash IS NOT NULL
              OR credential.password_iterations IS NOT NULL OR credential.verified_email_hash IS NOT NULL
              OR credential.email_verified_at IS NOT NULL))
          AND NOT EXISTS (SELECT 1 FROM auth_email_tokens token
            WHERE (token.user_id = employee.user_id OR token.employee_record_id = employee.id) AND token.revoked_at IS NULL)
          AND NOT EXISTS (SELECT 1 FROM sessions session WHERE session.user_id = employee.user_id AND session.revoked_at IS NULL)
          AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
            AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1 AND hold.is_synthetic = 1)
          AND NOT EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
            AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1 AND exception.is_synthetic = 1
            AND (exception.expires_at IS NULL OR exception.expires_at > NEW.requested_at))
      ))
  )
BEGIN
  SELECT RAISE(ABORT, 'employee_retention_disposition_not_eligible');
END;

CREATE TRIGGER employee_retention_disposition_update_guard
BEFORE UPDATE ON employee_retention_dispositions
WHEN NEW.id <> OLD.id OR NEW.employee_record_id <> OLD.employee_record_id OR NEW.photo_id IS NOT OLD.photo_id
  OR NEW.disposition_type <> OLD.disposition_type OR NEW.reason_code <> OLD.reason_code
  OR NEW.eligibility_at <> OLD.eligibility_at OR NEW.requested_by <> OLD.requested_by
  OR NEW.requested_at <> OLD.requested_at OR NEW.is_synthetic <> OLD.is_synthetic
  OR OLD.disposition_type <> 'employee_photo' OR OLD.status <> 'disposing' OR NEW.status <> 'disposed'
  OR NEW.disposed_by IS NULL OR NEW.disposed_at IS NULL
  OR NOT EXISTS (SELECT 1 FROM users owner WHERE owner.id = NEW.disposed_by
    AND owner.role = 'owner' AND owner.auth_provider = 'development' AND owner.is_synthetic = NEW.is_synthetic)
  OR EXISTS (SELECT 1 FROM privacy_legal_holds hold JOIN employee_records employee ON employee.id = OLD.employee_record_id
    WHERE hold.record_type = 'staff' AND hold.record_id IN (employee.id, employee.user_id)
      AND hold.active = 1 AND hold.is_synthetic = NEW.is_synthetic)
  OR EXISTS (SELECT 1 FROM privacy_retention_exceptions exception JOIN employee_records employee ON employee.id = OLD.employee_record_id
    WHERE exception.record_type = 'staff' AND exception.record_id IN (employee.id, employee.user_id)
      AND exception.active = 1 AND exception.is_synthetic = NEW.is_synthetic
      AND (exception.expires_at IS NULL OR exception.expires_at > NEW.disposed_at))
BEGIN
  SELECT RAISE(ABORT, 'invalid_employee_retention_disposition_update');
END;

CREATE TRIGGER employee_retention_disposition_delete_guard
BEFORE DELETE ON employee_retention_dispositions
BEGIN
  SELECT RAISE(ABORT, 'employee_retention_disposition_is_audited');
END;

CREATE TRIGGER employee_privacy_hold_disposition_guard
BEFORE INSERT ON privacy_legal_holds
WHEN NEW.record_type = 'staff' AND EXISTS (
  SELECT 1 FROM employee_retention_dispositions disposition
  JOIN employee_records employee ON employee.id = disposition.employee_record_id
  WHERE disposition.status = 'disposing' AND disposition.disposition_type = 'employee_photo'
    AND NEW.record_id IN (employee.id, employee.user_id) AND NEW.is_synthetic = disposition.is_synthetic
)
BEGIN
  SELECT RAISE(ABORT, 'employee_photo_disposition_in_progress');
END;

CREATE TRIGGER employee_photo_disposition_exception_guard
BEFORE INSERT ON privacy_retention_exceptions
WHEN NEW.record_type = 'staff' AND NEW.active = 1 AND EXISTS (
  SELECT 1 FROM employee_retention_dispositions disposition
  JOIN employee_records employee ON employee.id = disposition.employee_record_id
  WHERE disposition.status = 'disposing' AND disposition.disposition_type = 'employee_photo'
    AND NEW.record_id IN (employee.id, employee.user_id) AND NEW.is_synthetic = disposition.is_synthetic
)
BEGIN
  SELECT RAISE(ABORT, 'employee_photo_disposition_in_progress');
END;

CREATE TRIGGER employee_photo_disposition_exception_update_guard
BEFORE UPDATE ON privacy_retention_exceptions
WHEN OLD.active = 0 AND NEW.active = 1 AND NEW.record_type = 'staff' AND EXISTS (
  SELECT 1 FROM employee_retention_dispositions disposition
  JOIN employee_records employee ON employee.id = disposition.employee_record_id
  WHERE disposition.status = 'disposing' AND disposition.disposition_type = 'employee_photo'
    AND NEW.record_id IN (employee.id, employee.user_id) AND NEW.is_synthetic = disposition.is_synthetic
)
BEGIN
  SELECT RAISE(ABORT, 'employee_photo_disposition_in_progress');
END;
