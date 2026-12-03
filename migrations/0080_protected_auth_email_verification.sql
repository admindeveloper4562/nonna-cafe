DROP TRIGGER IF EXISTS auth_email_token_insert_guard;
-- The retention guard queries auth_email_tokens, so restore it after the table replacement.
DROP TRIGGER IF EXISTS employee_retention_disposition_insert_guard;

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
  is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic IN (0, 1)),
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
  request_id, created_at, expires_at, consumed_at, revoked_at, delivery_status, is_synthetic,
  delivery_attempt_count, last_delivery_attempt_at, provider_accepted_at, provider_request_id
)
SELECT
  id, user_id, employee_record_id, purpose, token_hash, email_hash, user_revision, employee_revision,
  request_id, created_at, expires_at, consumed_at, revoked_at, delivery_status, is_synthetic,
  delivery_attempt_count, last_delivery_attempt_at, provider_accepted_at, provider_request_id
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
  SELECT 1 FROM users user
  WHERE user.id = NEW.user_id AND user.status = 'active' AND user.auth_provider = 'development'
    AND user.is_synthetic = NEW.is_synthetic
    AND ((NEW.purpose IN ('account_email_verification', 'account_password_recovery')
        AND user.role IN ('owner', 'marketing')
        AND (NEW.is_synthetic = 1 OR EXISTS (
          SELECT 1 FROM account_auth_credentials credential
          WHERE credential.user_id = user.id AND credential.password_hash IS NOT NULL
        )))
      OR (NEW.purpose IN ('manager_email_verification', 'manager_pin_recovery')
        AND user.role = 'manager'
        AND EXISTS (SELECT 1 FROM employee_records employee
          WHERE employee.id = NEW.employee_record_id AND employee.user_id = user.id
            AND employee.classification = 'M'
            AND employee.employment_status NOT IN ('resigned', 'suspended'))))
)
BEGIN
  SELECT RAISE(ABORT, 'development_auth_email_token_scope');
END;

CREATE TRIGGER employee_retention_disposition_insert_guard
BEFORE INSERT ON employee_retention_dispositions
WHEN NEW.is_synthetic <> 1
  OR NOT EXISTS (SELECT 1 FROM users owner WHERE owner.id = NEW.requested_by
    AND owner.role = 'owner' AND owner.auth_provider = 'development')
  OR NOT (
  (NEW.disposition_type = 'employee_photo' AND NEW.status = 'disposing' AND (
    (NEW.reason_code = 'photo_replaced_30_days' AND EXISTS (
      SELECT 1 FROM employee_profile_photos photo JOIN employee_records employee ON employee.id = photo.employee_record_id
      LEFT JOIN users user ON user.id = employee.user_id
      WHERE photo.id = NEW.photo_id AND photo.employee_record_id = NEW.employee_record_id AND photo.is_synthetic = 1
        AND photo.replaced_at IS NOT NULL
        AND strftime('%Y-%m-%dT%H:%M:%fZ', photo.replaced_at, '+30 days') <= NEW.requested_at
        AND NEW.eligibility_at = strftime('%Y-%m-%dT%H:%M:%fZ', photo.replaced_at, '+30 days')
        AND employee.user_id IS NOT NULL AND user.auth_provider = 'development' AND user.role <> 'owner'
        AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
          AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1 AND hold.is_synthetic = 1)
        AND NOT EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
          AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1 AND exception.is_synthetic = 1
          AND (exception.expires_at IS NULL OR exception.expires_at > NEW.requested_at))
    )) OR (NEW.reason_code = 'former_employee_photo_90_days' AND EXISTS (
      SELECT 1 FROM employee_profile_photos photo JOIN employee_records employee ON employee.id = photo.employee_record_id
      LEFT JOIN users user ON user.id = employee.user_id
      WHERE photo.id = NEW.photo_id AND photo.employee_record_id = NEW.employee_record_id AND photo.is_synthetic = 1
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
        AND employee.user_id IS NOT NULL AND user.auth_provider = 'development' AND user.role <> 'owner'
        AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
          AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1 AND hold.is_synthetic = 1)
        AND NOT EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
          AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1 AND exception.is_synthetic = 1
          AND (exception.expires_at IS NULL OR exception.expires_at > NEW.requested_at))
    ))
  )) OR (NEW.disposition_type = 'staff_metadata' AND NEW.status = 'disposed'
    AND NEW.reason_code = 'staff_metadata_365_days' AND NEW.photo_id IS NULL AND EXISTS (
      SELECT 1 FROM employee_records employee LEFT JOIN users user ON user.id = employee.user_id
      WHERE employee.id = NEW.employee_record_id AND employee.employment_status = 'resigned'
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
        AND employee.user_id IS NOT NULL AND user.auth_provider = 'development' AND user.role <> 'owner'
        AND user.status = 'disabled' AND user.display_name = 'Former employee'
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
