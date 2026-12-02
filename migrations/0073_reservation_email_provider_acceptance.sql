ALTER TABLE notification_outbox ADD COLUMN provider_state TEXT NOT NULL DEFAULT 'not_submitted'
  CHECK (provider_state IN ('not_submitted', 'accepted'));
ALTER TABLE notification_outbox ADD COLUMN provider_accepted_at TEXT;
ALTER TABLE notification_outbox ADD COLUMN provider_request_id TEXT
  CHECK (provider_request_id IS NULL OR length(provider_request_id) <= 200);

ALTER TABLE notification_attempts RENAME TO notification_attempts_v1;

CREATE TABLE notification_attempts (
  id TEXT PRIMARY KEY,
  outbox_id TEXT NOT NULL REFERENCES notification_outbox(id) ON DELETE RESTRICT,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  state TEXT NOT NULL CHECK (state IN ('sending', 'retry', 'accepted', 'delivered', 'failed')),
  error_code TEXT,
  provider_request_id TEXT CHECK (provider_request_id IS NULL OR length(provider_request_id) <= 200),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  UNIQUE (outbox_id, attempt_number)
);

INSERT INTO notification_attempts (id, outbox_id, attempt_number, state, error_code, started_at, finished_at)
SELECT id, outbox_id, attempt_number, state, error_code, started_at, finished_at
FROM notification_attempts_v1;

DROP TABLE notification_attempts_v1;
CREATE INDEX notification_attempts_history ON notification_attempts (outbox_id, attempt_number DESC);

CREATE TRIGGER reservation_email_source_guard
BEFORE INSERT ON notification_outbox
WHEN NEW.channel = 'email' AND NOT EXISTS (
  SELECT 1 FROM reservation_requests request
  JOIN reservation_events event ON event.reservation_id = request.id
  WHERE request.id = NEW.reservation_id AND request.is_synthetic = 1 AND request.contact_type = 'email'
    AND NEW.event_type IN ('reservation.confirmed', 'reservation.declined', 'reservation.cancelled')
    AND NEW.event_type = 'reservation.' || event.next_state
    AND event.revision = request.revision
    AND NEW.idempotency_key = 'reservation-change:' || request.id || ':' || event.revision
    AND NEW.state = 'pending' AND NEW.attempts = 0 AND NEW.next_attempt_at IS NULL
    AND NEW.provider_state = 'not_submitted' AND NEW.provider_accepted_at IS NULL
    AND NEW.provider_request_id IS NULL AND NEW.delivered_at IS NULL
)
BEGIN
  SELECT RAISE(ABORT, 'reservation_email_source_not_eligible');
END;

CREATE TRIGGER reservation_email_outbox_update_guard
BEFORE UPDATE ON notification_outbox
WHEN OLD.channel = 'email' AND (
  NEW.channel <> OLD.channel OR NEW.reservation_id <> OLD.reservation_id
  OR NEW.event_type <> OLD.event_type OR NEW.idempotency_key <> OLD.idempotency_key
  OR NEW.state = 'delivered' OR NEW.delivered_at IS NOT NULL
  OR NOT EXISTS (
    SELECT 1 FROM reservation_requests request
    JOIN reservation_events event ON event.reservation_id = request.id
    WHERE request.id = NEW.reservation_id AND request.is_synthetic = 1 AND request.contact_type = 'email'
      AND NEW.event_type = 'reservation.' || event.next_state
      AND NEW.idempotency_key = 'reservation-change:' || request.id || ':' || event.revision
  )
  OR (NEW.provider_state = 'not_submitted' AND (NEW.provider_accepted_at IS NOT NULL OR NEW.provider_request_id IS NOT NULL))
  OR (OLD.provider_state = 'accepted' AND (
    NEW.provider_state <> 'accepted' OR NEW.provider_accepted_at IS NOT OLD.provider_accepted_at
      OR NEW.provider_request_id IS NOT OLD.provider_request_id
  ))
  OR (NEW.provider_state = 'accepted' AND OLD.provider_state <> 'accepted' AND NOT (
    OLD.provider_state = 'not_submitted' AND OLD.state = 'sending' AND NEW.state = 'sending'
      AND NEW.provider_accepted_at IS NOT NULL AND NEW.lease_until IS NULL
      AND NEW.next_attempt_at IS NULL AND NEW.delivered_at IS NULL
  ))
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_reservation_email_outbox_update');
END;
