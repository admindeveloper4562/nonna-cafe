DROP TRIGGER rms_notification_evidence_uploaded;
DROP TRIGGER rms_notification_payment_decision;
DROP TRIGGER rms_notification_source_guard;
DROP TRIGGER rms_notification_outbox_update_guard;
DROP TRIGGER rms_notification_outbox_no_delete;
DROP TRIGGER rms_notification_attempts_no_update;
DROP TRIGGER rms_notification_attempt_insert_guard;
DROP TRIGGER rms_notification_attempts_no_delete;
DROP INDEX rms_notification_delivery;
DROP INDEX rms_notification_payment;
DROP INDEX rms_notification_attempts_history;

ALTER TABLE rms_notification_attempts RENAME TO rms_notification_attempts_v1;
ALTER TABLE rms_notification_outbox RENAME TO rms_notification_outbox_v1;

CREATE TABLE rms_notification_outbox (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL CHECK (event_type IN ('payment_evidence_uploaded', 'payment_verified', 'payment_rejected', 'service_day_summary')),
  channel TEXT NOT NULL DEFAULT 'line' CHECK (channel = 'line'),
  payment_id TEXT REFERENCES bill_payments(id) ON DELETE RESTRICT,
  evidence_id TEXT REFERENCES bill_payment_evidence(id) ON DELETE RESTRICT,
  bill_id TEXT REFERENCES bills(id) ON DELETE RESTRICT,
  bill_reference_snapshot TEXT,
  service_day_id TEXT REFERENCES service_days(id) ON DELETE RESTRICT,
  service_day_date_snapshot TEXT,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json) AND json_type(payload_json) = 'object'
    AND json_extract(payload_json, '$.billReference') = bill_reference_snapshot
    AND json_extract(payload_json, '$.paymentId') = payment_id
    AND (
      (event_type = 'payment_evidence_uploaded' AND payment_id IS NOT NULL AND bill_id IS NOT NULL
        AND bill_reference_snapshot IS NOT NULL AND service_day_id IS NULL AND service_day_date_snapshot IS NULL
        AND evidence_id IS NOT NULL
        AND json_extract(payload_json, '$.evidenceId') = evidence_id
        AND json_remove(payload_json, '$.billReference', '$.paymentId', '$.evidenceId') = '{}')
      OR (event_type = 'payment_verified' AND payment_id IS NOT NULL AND bill_id IS NOT NULL
        AND bill_reference_snapshot IS NOT NULL AND service_day_id IS NULL AND service_day_date_snapshot IS NULL
        AND json_extract(payload_json, '$.status') = 'verified'
        AND json_remove(payload_json, '$.billReference', '$.paymentId', '$.status') = '{}')
      OR (event_type = 'payment_rejected' AND payment_id IS NOT NULL AND bill_id IS NOT NULL
        AND bill_reference_snapshot IS NOT NULL AND service_day_id IS NULL AND service_day_date_snapshot IS NULL
        AND json_extract(payload_json, '$.status') = 'rejected'
        AND json_remove(payload_json, '$.billReference', '$.paymentId', '$.status') = '{}')
      OR (event_type = 'service_day_summary' AND payment_id IS NULL AND evidence_id IS NULL AND bill_id IS NULL
        AND bill_reference_snapshot IS NULL AND service_day_id IS NOT NULL AND service_day_date_snapshot IS NOT NULL
        AND json_extract(payload_json, '$.businessDate') = service_day_date_snapshot
        AND json_type(payload_json, '$.verifiedPayments') = 'integer' AND json_extract(payload_json, '$.verifiedPayments') BETWEEN 0 AND 9007199254740991
        AND json_type(payload_json, '$.settledRevenueSatang') = 'integer' AND json_extract(payload_json, '$.settledRevenueSatang') BETWEEN 0 AND 9007199254740991
        AND json_type(payload_json, '$.cashReceivedSatang') = 'integer' AND json_extract(payload_json, '$.cashReceivedSatang') BETWEEN 0 AND 9007199254740991
        AND json_type(payload_json, '$.cashChangeSatang') = 'integer' AND json_extract(payload_json, '$.cashChangeSatang') BETWEEN 0 AND 9007199254740991
        AND json_type(payload_json, '$.cashSettledSatang') = 'integer' AND json_extract(payload_json, '$.cashSettledSatang') BETWEEN 0 AND 9007199254740991
        AND json_type(payload_json, '$.bankTransferSettledSatang') = 'integer' AND json_extract(payload_json, '$.bankTransferSettledSatang') BETWEEN 0 AND 9007199254740991
        AND json_type(payload_json, '$.tipSatang') = 'integer' AND json_extract(payload_json, '$.tipSatang') BETWEEN 0 AND 9007199254740991
        AND json_type(payload_json, '$.refundSatang') = 'integer' AND json_extract(payload_json, '$.refundSatang') BETWEEN 0 AND 9007199254740991
        AND json_type(payload_json, '$.refundedTipSatang') = 'integer' AND json_extract(payload_json, '$.refundedTipSatang') BETWEEN 0 AND 9007199254740991
        AND json_type(payload_json, '$.recoveredPayments') = 'integer' AND json_extract(payload_json, '$.recoveredPayments') BETWEEN 0 AND 9007199254740991
        AND json_remove(payload_json, '$.businessDate', '$.verifiedPayments', '$.settledRevenueSatang', '$.cashReceivedSatang',
          '$.cashChangeSatang', '$.cashSettledSatang', '$.bankTransferSettledSatang', '$.tipSatang', '$.refundSatang',
          '$.refundedTipSatang', '$.recoveredPayments') = '{}')
    )),
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'retry', 'accepted', 'delivered', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 4),
  max_attempts INTEGER NOT NULL DEFAULT 4 CHECK (max_attempts = 4),
  next_attempt_at TEXT,
  last_error_code TEXT CHECK (last_error_code IS NULL OR last_error_code IN (
    'synthetic_transient_failure', 'synthetic_permanent_failure', 'synthetic_retry_exhausted',
    'provider_transport_failed', 'provider_request_rejected', 'provider_invalid_message', 'provider_retry_exhausted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  accepted_at TEXT,
  delivered_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic = 1),
  CHECK (
    (state = 'pending' AND attempt_count = 0 AND next_attempt_at IS NULL AND last_error_code IS NULL AND accepted_at IS NULL AND delivered_at IS NULL)
    OR (state = 'retry' AND attempt_count BETWEEN 1 AND 3 AND next_attempt_at IS NOT NULL
      AND last_error_code IN ('synthetic_transient_failure', 'provider_transport_failed', 'provider_request_rejected')
      AND accepted_at IS NULL AND delivered_at IS NULL)
    OR (state = 'accepted' AND attempt_count BETWEEN 1 AND 4 AND next_attempt_at IS NULL
      AND last_error_code IS NULL AND accepted_at IS NOT NULL AND delivered_at IS NULL)
    OR (state = 'delivered' AND attempt_count BETWEEN 1 AND 4 AND next_attempt_at IS NULL
      AND last_error_code IS NULL AND accepted_at IS NULL AND delivered_at IS NOT NULL)
    OR (state = 'failed' AND attempt_count BETWEEN 1 AND 4 AND next_attempt_at IS NULL
      AND last_error_code IN ('synthetic_permanent_failure', 'synthetic_retry_exhausted', 'provider_request_rejected', 'provider_invalid_message', 'provider_retry_exhausted')
      AND accepted_at IS NULL AND delivered_at IS NULL)
  )
);

INSERT INTO rms_notification_outbox (
  id, event_key, event_type, channel, payment_id, evidence_id, bill_id, bill_reference_snapshot,
  service_day_id, service_day_date_snapshot, payload_json,
  state, attempt_count, max_attempts, next_attempt_at, last_error_code, created_at, updated_at,
  accepted_at, delivered_at, revision, is_synthetic
)
SELECT id, event_key, event_type, channel, payment_id, evidence_id, bill_id, bill_reference_snapshot,
  NULL, NULL, payload_json,
  state, attempt_count, max_attempts, next_attempt_at, last_error_code, created_at, updated_at,
  NULL, delivered_at, revision, is_synthetic
FROM rms_notification_outbox_v1;

CREATE TABLE rms_notification_attempts (
  id TEXT PRIMARY KEY,
  outbox_id TEXT NOT NULL REFERENCES rms_notification_outbox(id) ON DELETE RESTRICT,
  attempt_number INTEGER NOT NULL CHECK (attempt_number BETWEEN 1 AND 4),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  attempt_kind TEXT NOT NULL CHECK (attempt_kind IN ('synthetic', 'provider')),
  outcome TEXT NOT NULL,
  result_state TEXT NOT NULL CHECK (result_state IN ('retry', 'accepted', 'delivered', 'failed')),
  error_code TEXT CHECK (error_code IS NULL OR error_code IN (
    'synthetic_transient_failure', 'synthetic_permanent_failure', 'synthetic_retry_exhausted',
    'provider_transport_failed', 'provider_request_rejected', 'provider_invalid_message', 'provider_retry_exhausted')),
  provider_request_id TEXT CHECK (provider_request_id IS NULL OR length(provider_request_id) <= 200),
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  result_revision INTEGER NOT NULL CHECK (result_revision > 1),
  CHECK (
    (attempt_kind = 'synthetic' AND provider_request_id IS NULL AND outcome IN ('delivered', 'transient_failure', 'permanent_failure')
      AND ((outcome = 'delivered' AND result_state = 'delivered' AND error_code IS NULL)
        OR (outcome = 'transient_failure' AND result_state IN ('retry', 'failed')
          AND error_code IN ('synthetic_transient_failure', 'synthetic_retry_exhausted'))
        OR (outcome = 'permanent_failure' AND result_state = 'failed' AND error_code = 'synthetic_permanent_failure')))
    OR (attempt_kind = 'provider' AND outcome IN ('accepted', 'transient_failure', 'permanent_failure')
      AND ((outcome = 'accepted' AND result_state = 'accepted' AND error_code IS NULL)
        OR (outcome = 'transient_failure' AND result_state IN ('retry', 'failed')
          AND error_code IN ('provider_transport_failed', 'provider_request_rejected', 'provider_retry_exhausted'))
        OR (outcome = 'permanent_failure' AND result_state = 'failed'
          AND error_code IN ('provider_request_rejected', 'provider_invalid_message'))))
  ),
  UNIQUE (outbox_id, attempt_number),
  UNIQUE (outbox_id, idempotency_key)
);

INSERT INTO rms_notification_attempts (
  id, outbox_id, attempt_number, idempotency_key, request_hash, attempt_kind, outcome, result_state,
  error_code, provider_request_id, started_at, finished_at, result_revision
)
SELECT id, outbox_id, attempt_number, idempotency_key, request_hash, 'synthetic', synthetic_outcome, result_state,
  error_code, NULL, started_at, finished_at, result_revision
FROM rms_notification_attempts_v1;

DROP TABLE rms_notification_attempts_v1;
DROP TABLE rms_notification_outbox_v1;

CREATE INDEX rms_notification_delivery ON rms_notification_outbox (state, next_attempt_at, created_at);
CREATE INDEX rms_notification_payment ON rms_notification_outbox (payment_id, event_type, created_at);
CREATE INDEX rms_notification_attempts_history ON rms_notification_attempts (outbox_id, attempt_number DESC);

CREATE TRIGGER rms_notification_source_guard
BEFORE INSERT ON rms_notification_outbox
WHEN NOT (
  (NEW.event_type = 'payment_evidence_uploaded' AND EXISTS (
    SELECT 1 FROM bills bill JOIN bill_payments payment ON payment.bill_id = bill.id
      JOIN bill_payment_evidence evidence ON evidence.payment_id = payment.id
    WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1 AND payment.id = NEW.payment_id
      AND payment.status = 'pending' AND evidence.id = NEW.evidence_id AND evidence.status = 'pending'
      AND evidence.is_synthetic = 1 AND NEW.event_key = 'payment-evidence:' || evidence.id || ':uploaded'
      AND NEW.bill_reference_snapshot = bill.bill_reference))
  OR (NEW.event_type IN ('payment_verified', 'payment_rejected') AND EXISTS (
    SELECT 1 FROM bills bill JOIN bill_payments payment ON payment.bill_id = bill.id
    WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1 AND payment.id = NEW.payment_id
      AND payment.status = CASE NEW.event_type WHEN 'payment_verified' THEN 'verified' ELSE 'rejected' END
      AND NEW.event_key = 'payment:' || payment.id || ':' || payment.status
      AND NEW.bill_reference_snapshot = bill.bill_reference
      AND NEW.evidence_id IS (SELECT evidence.id FROM bill_payment_evidence evidence WHERE evidence.payment_id = payment.id)))
  OR (NEW.event_type = 'service_day_summary' AND EXISTS (
    SELECT 1 FROM service_days day
    WHERE day.id = NEW.service_day_id AND day.is_synthetic = 1 AND day.status = 'closed'
      AND NEW.event_key = 'service-day-summary:' || day.id
      AND NEW.service_day_date_snapshot = day.business_date
      AND NOT EXISTS (
        SELECT 1 FROM (
          SELECT movement.method, COUNT(*) AS movement_count, SUM(movement.amount_satang) AS expected_satang
          FROM (
            SELECT payment.method, payment.received_amount_satang - payment.change_satang AS amount_satang
            FROM service_day_attributions attribution
            JOIN bill_payments payment ON payment.id = attribution.entity_id
            JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
            WHERE attribution.service_day_id = day.id AND attribution.event_type = 'payment.verified'
              AND payment.status = 'verified'
            UNION ALL
            SELECT refund.method, -refund.amount_satang
            FROM service_day_refund_attributions refund WHERE refund.service_day_id = day.id
          ) movement GROUP BY movement.method
        ) expected
        WHERE NOT EXISTS (
          SELECT 1 FROM service_day_reconciliations reconciliation
          WHERE reconciliation.service_day_id = day.id AND reconciliation.method = expected.method
            AND reconciliation.revision = (SELECT MAX(latest.revision) FROM service_day_reconciliations latest
              WHERE latest.service_day_id = day.id AND latest.method = expected.method)
            AND reconciliation.expected_payment_count = expected.movement_count
            AND reconciliation.expected_satang = expected.expected_satang
        )
      )
  ))
)
BEGIN
  SELECT RAISE(ABORT, 'rms_notification_requires_synthetic_payment_event');
END;

CREATE TRIGGER rms_notification_outbox_update_guard
BEFORE UPDATE ON rms_notification_outbox
WHEN NEW.id <> OLD.id OR NEW.event_key <> OLD.event_key OR NEW.event_type <> OLD.event_type
  OR NEW.channel <> OLD.channel OR NEW.payment_id IS NOT OLD.payment_id OR NEW.evidence_id IS NOT OLD.evidence_id
  OR NEW.bill_id IS NOT OLD.bill_id OR NEW.bill_reference_snapshot IS NOT OLD.bill_reference_snapshot
  OR NEW.service_day_id IS NOT OLD.service_day_id OR NEW.service_day_date_snapshot IS NOT OLD.service_day_date_snapshot
  OR NEW.payload_json <> OLD.payload_json OR NEW.max_attempts <> OLD.max_attempts
  OR NEW.created_at <> OLD.created_at OR NEW.is_synthetic <> OLD.is_synthetic
  OR NEW.revision <> OLD.revision + 1 OR NEW.attempt_count <> OLD.attempt_count + 1
  OR OLD.state NOT IN ('pending', 'retry') OR NEW.state NOT IN ('retry', 'accepted', 'delivered', 'failed')
  OR (NEW.state = 'retry' AND (NEW.attempt_count >= NEW.max_attempts OR NEW.next_attempt_at IS NULL
    OR NEW.last_error_code NOT IN ('synthetic_transient_failure', 'provider_transport_failed', 'provider_request_rejected')
    OR NEW.accepted_at IS NOT NULL OR NEW.delivered_at IS NOT NULL))
  OR (NEW.state = 'accepted' AND (NEW.next_attempt_at IS NOT NULL OR NEW.last_error_code IS NOT NULL
    OR NEW.accepted_at IS NULL OR NEW.delivered_at IS NOT NULL))
  OR (NEW.state = 'delivered' AND (NEW.next_attempt_at IS NOT NULL OR NEW.last_error_code IS NOT NULL
    OR NEW.accepted_at IS NOT NULL OR NEW.delivered_at IS NULL))
  OR (NEW.state = 'failed' AND (NEW.next_attempt_at IS NOT NULL
    OR NEW.last_error_code NOT IN ('synthetic_permanent_failure', 'synthetic_retry_exhausted', 'provider_request_rejected', 'provider_invalid_message', 'provider_retry_exhausted')
    OR NEW.accepted_at IS NOT NULL OR NEW.delivered_at IS NOT NULL))
BEGIN
  SELECT RAISE(ABORT, 'invalid_rms_notification_transition');
END;

CREATE TRIGGER rms_notification_outbox_no_delete
BEFORE DELETE ON rms_notification_outbox
BEGIN
  SELECT RAISE(ABORT, 'rms_notification_history_is_immutable');
END;

CREATE TRIGGER rms_notification_attempts_no_update
BEFORE UPDATE ON rms_notification_attempts
BEGIN
  SELECT RAISE(ABORT, 'rms_notification_attempts_are_immutable');
END;

CREATE TRIGGER rms_notification_attempt_insert_guard
BEFORE INSERT ON rms_notification_attempts
WHEN NOT EXISTS (
  SELECT 1 FROM rms_notification_outbox outbox
  WHERE outbox.id = NEW.outbox_id AND outbox.is_synthetic = 1
    AND outbox.attempt_count = NEW.attempt_number AND outbox.state = NEW.result_state
    AND outbox.revision = NEW.result_revision AND outbox.last_error_code IS NEW.error_code
    AND ((NEW.result_state = 'accepted' AND outbox.accepted_at IS NOT NULL AND outbox.delivered_at IS NULL)
      OR (NEW.result_state = 'delivered' AND outbox.delivered_at IS NOT NULL AND outbox.accepted_at IS NULL)
      OR (NEW.result_state IN ('retry', 'failed') AND outbox.accepted_at IS NULL AND outbox.delivered_at IS NULL))
)
BEGIN
  SELECT RAISE(ABORT, 'rms_notification_attempt_requires_committed_outbox_state');
END;

CREATE TRIGGER rms_notification_attempts_no_delete
BEFORE DELETE ON rms_notification_attempts
BEGIN
  SELECT RAISE(ABORT, 'rms_notification_attempts_are_immutable');
END;

CREATE TRIGGER rms_notification_evidence_uploaded
AFTER UPDATE OF status ON bill_payment_evidence
WHEN OLD.status = 'uploading' AND NEW.status = 'pending' AND NEW.is_synthetic = 1
BEGIN
  INSERT OR IGNORE INTO rms_notification_outbox
    (id, event_key, event_type, payment_id, evidence_id, bill_id, bill_reference_snapshot, payload_json,
     state, attempt_count, max_attempts, created_at, updated_at, revision, is_synthetic)
  SELECT lower(hex(randomblob(16))), 'payment-evidence:' || NEW.id || ':uploaded', 'payment_evidence_uploaded',
    NEW.payment_id, NEW.id, bill.id, bill.bill_reference,
    json_object('billReference', bill.bill_reference, 'paymentId', NEW.payment_id, 'evidenceId', NEW.id),
    'pending', 0, 4, NEW.uploaded_at, NEW.uploaded_at, 1, 1
  FROM bills bill WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1;
END;

CREATE TRIGGER rms_notification_payment_decision
AFTER UPDATE OF status ON bill_payments
WHEN OLD.status = 'pending' AND NEW.status IN ('verified', 'rejected')
BEGIN
  INSERT OR IGNORE INTO rms_notification_outbox
    (id, event_key, event_type, payment_id, evidence_id, bill_id, bill_reference_snapshot, payload_json,
     state, attempt_count, max_attempts, created_at, updated_at, revision, is_synthetic)
  SELECT lower(hex(randomblob(16))), 'payment:' || NEW.id || ':' || NEW.status,
    CASE NEW.status WHEN 'verified' THEN 'payment_verified' ELSE 'payment_rejected' END,
    NEW.id, evidence.id, bill.id, bill.bill_reference,
    json_object('billReference', bill.bill_reference, 'paymentId', NEW.id, 'status', NEW.status),
    'pending', 0, 4, COALESCE(NEW.verified_at, NEW.created_at), COALESCE(NEW.verified_at, NEW.created_at), 1, 1
  FROM bills bill LEFT JOIN bill_payment_evidence evidence ON evidence.payment_id = NEW.id
  WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1;
END;

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES ('manager', 'rms:notifications:manage');
