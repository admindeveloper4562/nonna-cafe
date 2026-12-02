CREATE TABLE system_incidents (
  id TEXT PRIMARY KEY,
  classification TEXT NOT NULL CHECK (classification IN ('backup_failure', 'recovery_failure', 'critical_operational')),
  evidence_reference TEXT NOT NULL CHECK (length(evidence_reference) BETWEEN 8 AND 100
    AND evidence_reference NOT GLOB '*[^A-Za-z0-9:._/-]*'),
  verified_by TEXT NOT NULL REFERENCES users(id),
  verified_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  UNIQUE (classification, evidence_reference)
);

CREATE TABLE system_notification_outbox (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE CHECK (length(event_key) BETWEEN 12 AND 200),
  classification TEXT NOT NULL CHECK (classification IN (
    'privacy_request_received', 'privacy_owner_action_required', 'privacy_request_lifecycle', 'critical_system_incident')),
  reference TEXT NOT NULL CHECK (length(reference) BETWEEN 8 AND 32),
  cms_path TEXT NOT NULL CHECK (substr(cms_path, 1, 7) = '/admin/' AND length(cms_path) <= 200),
  request_type TEXT CHECK (request_type IS NULL OR request_type IN ('access', 'correction', 'delete', 'anonymize', 'offboard', 'revoke_token')),
  record_type TEXT CHECK (record_type IS NULL OR record_type IN ('reservation', 'feedback', 'staff', 'payment_evidence')),
  request_status TEXT CHECK (request_status IS NULL OR request_status IN ('open', 'approved', 'completed', 'denied')),
  incident_type TEXT CHECK (incident_type IS NULL OR incident_type IN ('backup_failure', 'recovery_failure', 'critical_operational')),
  recipient TEXT NOT NULL DEFAULT 'owner-operations'
    CHECK (recipient = 'owner-operations'),
  occurred_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'retry', 'accepted', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 4),
  max_attempts INTEGER NOT NULL DEFAULT 4 CHECK (max_attempts = 4),
  next_attempt_at TEXT,
  last_error_code TEXT CHECK (last_error_code IS NULL OR last_error_code IN (
    'provider_transport_failed', 'provider_request_rejected', 'provider_invalid_message', 'provider_retry_exhausted')),
  provider_request_id TEXT CHECK (provider_request_id IS NULL OR length(provider_request_id) <= 200),
  provider_accepted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  CHECK ((classification IN ('privacy_request_received', 'privacy_owner_action_required', 'privacy_request_lifecycle')
      AND request_type IS NOT NULL AND record_type IS NOT NULL AND request_status IS NOT NULL AND incident_type IS NULL)
    OR (classification = 'critical_system_incident' AND request_type IS NULL AND record_type IS NULL
      AND request_status IS NULL AND incident_type IS NOT NULL)),
  CHECK (
    (state = 'pending' AND attempt_count = 0 AND next_attempt_at IS NULL AND last_error_code IS NULL
      AND provider_request_id IS NULL AND provider_accepted_at IS NULL)
    OR (state = 'retry' AND attempt_count BETWEEN 1 AND 3 AND next_attempt_at IS NOT NULL
      AND last_error_code IN ('provider_transport_failed', 'provider_request_rejected')
      AND provider_request_id IS NULL AND provider_accepted_at IS NULL)
    OR (state = 'accepted' AND attempt_count BETWEEN 1 AND 4 AND next_attempt_at IS NULL
      AND last_error_code IS NULL AND provider_accepted_at IS NOT NULL)
    OR (state = 'failed' AND attempt_count BETWEEN 1 AND 4 AND next_attempt_at IS NULL
      AND last_error_code IN ('provider_invalid_message', 'provider_retry_exhausted', 'provider_request_rejected')
      AND provider_request_id IS NULL AND provider_accepted_at IS NULL)
  )
);

CREATE INDEX system_notification_delivery ON system_notification_outbox (state, next_attempt_at, created_at);
CREATE INDEX system_notification_operator_queue ON system_notification_outbox (created_at DESC, id);

INSERT OR IGNORE INTO system_notification_outbox
  (id, event_key, classification, reference, cms_path, request_type, record_type, request_status,
    occurred_at, is_synthetic, created_at, updated_at)
SELECT lower(hex(randomblob(16))), 'privacy-request:' || request.id || ':backfill',
  CASE WHEN request.status = 'approved' THEN 'privacy_owner_action_required' ELSE 'privacy_request_received' END,
  'PRV-' || upper(substr(replace(request.id, '-', ''), 1, 8)), '/admin/privacy?section=privacy&request=' || request.id,
  request.request_type, request.record_type, request.status, request.created_at,
  request.is_synthetic, request.created_at, request.updated_at
FROM privacy_requests request WHERE request.status IN ('open', 'approved');

CREATE TABLE system_notification_attempts (
  id TEXT PRIMARY KEY,
  outbox_id TEXT NOT NULL REFERENCES system_notification_outbox(id) ON DELETE RESTRICT,
  attempt_number INTEGER NOT NULL CHECK (attempt_number BETWEEN 1 AND 4),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 256),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  outcome TEXT NOT NULL CHECK (outcome IN ('accepted', 'transient_failure', 'permanent_failure')),
  result_state TEXT NOT NULL CHECK (result_state IN ('retry', 'accepted', 'failed')),
  error_code TEXT CHECK (error_code IS NULL OR error_code IN (
    'provider_transport_failed', 'provider_request_rejected', 'provider_invalid_message', 'provider_retry_exhausted')),
  provider_request_id TEXT CHECK (provider_request_id IS NULL OR length(provider_request_id) <= 200),
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  result_revision INTEGER NOT NULL CHECK (result_revision > 1),
  CHECK ((outcome = 'accepted' AND result_state = 'accepted' AND error_code IS NULL)
    OR (outcome = 'transient_failure' AND result_state IN ('retry', 'failed')
      AND error_code IN ('provider_transport_failed', 'provider_request_rejected', 'provider_retry_exhausted'))
    OR (outcome = 'permanent_failure' AND result_state = 'failed'
      AND error_code IN ('provider_invalid_message', 'provider_request_rejected'))),
  UNIQUE (outbox_id, attempt_number),
  UNIQUE (outbox_id, idempotency_key)
);

CREATE INDEX system_notification_attempt_history ON system_notification_attempts (outbox_id, attempt_number DESC);

CREATE TRIGGER system_notification_privacy_insert
AFTER INSERT ON privacy_requests
BEGIN
  INSERT OR IGNORE INTO system_notification_outbox
    (id, event_key, classification, reference, cms_path, request_type, record_type, request_status,
      occurred_at, is_synthetic, created_at, updated_at)
  VALUES
    (lower(hex(randomblob(16))), 'privacy-request:' || NEW.id || ':created', 'privacy_request_received',
      'PRV-' || upper(substr(replace(NEW.id, '-', ''), 1, 8)), '/admin/privacy?section=privacy&request=' || NEW.id,
      NEW.request_type, NEW.record_type, NEW.status, NEW.created_at, NEW.is_synthetic, NEW.created_at, NEW.created_at);
END;

CREATE TRIGGER system_notification_privacy_update
AFTER UPDATE OF revision ON privacy_requests
WHEN NEW.revision > OLD.revision AND (NEW.status <> OLD.status OR NEW.identity_status <> OLD.identity_status)
BEGIN
  INSERT OR IGNORE INTO system_notification_outbox
    (id, event_key, classification, reference, cms_path, request_type, record_type, request_status,
      occurred_at, is_synthetic, created_at, updated_at)
  VALUES
    (lower(hex(randomblob(16))), 'privacy-request:' || NEW.id || ':revision:' || NEW.revision,
      CASE WHEN NEW.status = 'open' AND NEW.identity_status = 'verified'
        THEN 'privacy_owner_action_required' ELSE 'privacy_request_lifecycle' END,
      'PRV-' || upper(substr(replace(NEW.id, '-', ''), 1, 8)), '/admin/privacy?section=privacy&request=' || NEW.id,
      NEW.request_type, NEW.record_type, NEW.status, NEW.updated_at, NEW.is_synthetic, NEW.updated_at, NEW.updated_at);
END;

CREATE TRIGGER system_incident_notification
AFTER INSERT ON system_incidents
WHEN EXISTS (SELECT 1 FROM users WHERE id = NEW.verified_by AND status = 'active' AND role IN ('owner', 'manager'))
BEGIN
  INSERT OR IGNORE INTO system_notification_outbox
    (id, event_key, classification, reference, cms_path, incident_type,
      occurred_at, is_synthetic, created_at, updated_at)
  VALUES
    (lower(hex(randomblob(16))), 'critical-incident:' || NEW.id, 'critical_system_incident',
      'INC-' || upper(substr(replace(NEW.id, '-', ''), 1, 8)), '/admin/system-health?section=system-health&incident=' || NEW.id,
      NEW.classification, NEW.verified_at, NEW.is_synthetic, NEW.verified_at, NEW.verified_at);
END;

CREATE TRIGGER system_incident_verified_actor_guard
BEFORE INSERT ON system_incidents
WHEN NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.verified_by AND status = 'active' AND role IN ('owner', 'manager'))
BEGIN
  SELECT RAISE(ABORT, 'system_incident_requires_active_owner_or_manager');
END;

CREATE TRIGGER system_incidents_immutable_update
BEFORE UPDATE ON system_incidents
BEGIN
  SELECT RAISE(ABORT, 'system_incident_history_is_immutable');
END;

CREATE TRIGGER system_incidents_immutable_delete
BEFORE DELETE ON system_incidents
BEGIN
  SELECT RAISE(ABORT, 'system_incident_history_is_immutable');
END;

CREATE TRIGGER system_notification_outbox_update_guard
BEFORE UPDATE ON system_notification_outbox
WHEN NEW.id <> OLD.id OR NEW.event_key <> OLD.event_key OR NEW.classification <> OLD.classification
  OR NEW.reference <> OLD.reference OR NEW.cms_path <> OLD.cms_path OR NEW.request_type IS NOT OLD.request_type
  OR NEW.record_type IS NOT OLD.record_type OR NEW.request_status IS NOT OLD.request_status
  OR NEW.incident_type IS NOT OLD.incident_type OR NEW.recipient <> OLD.recipient OR NEW.occurred_at <> OLD.occurred_at
  OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.max_attempts <> OLD.max_attempts
  OR NEW.created_at <> OLD.created_at OR NEW.revision <> OLD.revision + 1
  OR NEW.attempt_count <> OLD.attempt_count + 1 OR OLD.state NOT IN ('pending', 'retry')
  OR NEW.state NOT IN ('retry', 'accepted', 'failed')
  OR (NEW.state = 'retry' AND (NEW.attempt_count >= NEW.max_attempts OR NEW.next_attempt_at IS NULL
    OR NEW.last_error_code NOT IN ('provider_transport_failed', 'provider_request_rejected')
    OR NEW.provider_request_id IS NOT NULL OR NEW.provider_accepted_at IS NOT NULL))
  OR (NEW.state = 'accepted' AND (NEW.next_attempt_at IS NOT NULL OR NEW.last_error_code IS NOT NULL
    OR NEW.provider_accepted_at IS NULL))
  OR (NEW.state = 'failed' AND (NEW.next_attempt_at IS NOT NULL
    OR NEW.last_error_code NOT IN ('provider_invalid_message', 'provider_retry_exhausted', 'provider_request_rejected')
    OR NEW.provider_request_id IS NOT NULL OR NEW.provider_accepted_at IS NOT NULL))
BEGIN
  SELECT RAISE(ABORT, 'invalid_system_notification_transition');
END;

CREATE TRIGGER system_notification_attempt_guard
BEFORE INSERT ON system_notification_attempts
WHEN NOT EXISTS (
  SELECT 1 FROM system_notification_outbox outbox
  WHERE outbox.id = NEW.outbox_id AND outbox.attempt_count = NEW.attempt_number
    AND outbox.state = NEW.result_state AND outbox.revision = NEW.result_revision
    AND outbox.last_error_code IS NEW.error_code
    AND (NEW.result_state <> 'accepted' OR outbox.provider_accepted_at IS NOT NULL)
)
BEGIN
  SELECT RAISE(ABORT, 'system_notification_attempt_requires_committed_state');
END;

CREATE TRIGGER system_notification_outbox_no_delete
BEFORE DELETE ON system_notification_outbox
BEGIN
  SELECT RAISE(ABORT, 'system_notification_history_is_immutable');
END;

CREATE TRIGGER system_notification_attempt_no_update
BEFORE UPDATE ON system_notification_attempts
BEGIN
  SELECT RAISE(ABORT, 'system_notification_attempts_are_immutable');
END;

CREATE TRIGGER system_notification_attempt_no_delete
BEFORE DELETE ON system_notification_attempts
BEGIN
  SELECT RAISE(ABORT, 'system_notification_attempts_are_immutable');
END;
