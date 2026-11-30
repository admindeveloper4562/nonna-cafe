CREATE TABLE service_day_recoveries (
  id TEXT PRIMARY KEY,
  service_day_id TEXT NOT NULL REFERENCES service_days(id) ON DELETE RESTRICT,
  payment_id TEXT NOT NULL REFERENCES bill_payments(id) ON DELETE RESTRICT,
  paper_reference TEXT NOT NULL CHECK (length(paper_reference) BETWEEN 3 AND 80
    AND paper_reference GLOB '[A-Za-z0-9]*'
    AND paper_reference NOT GLOB '*[^A-Za-z0-9._/-]*'),
  original_occurred_at TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  created_at TEXT NOT NULL,
  UNIQUE (payment_id),
  UNIQUE (service_day_id, paper_reference COLLATE NOCASE)
);

CREATE INDEX service_day_recoveries_day_time
  ON service_day_recoveries (service_day_id, created_at DESC);

CREATE TRIGGER service_day_recovery_insert_guard
BEFORE INSERT ON service_day_recoveries
WHEN NOT EXISTS (
  SELECT 1
  FROM service_days day
  JOIN service_day_attributions attribution ON attribution.service_day_id = day.id
    AND attribution.event_type = 'payment.verified'
  JOIN bill_payments payment ON payment.id = attribution.entity_id
  JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
  WHERE day.id = NEW.service_day_id AND day.is_synthetic = 1 AND day.status = 'open'
    AND payment.id = NEW.payment_id AND payment.status = 'verified'
    AND NEW.original_occurred_at >= day.opened_at
    AND NEW.original_occurred_at <= payment.verified_at
)
BEGIN
  SELECT RAISE(ABORT, 'service_day_recovery_payment_or_time_conflict');
END;

CREATE TRIGGER service_day_recovery_immutable_update
BEFORE UPDATE ON service_day_recoveries
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_day_recovery');
END;

CREATE TRIGGER service_day_recovery_immutable_delete
BEFORE DELETE ON service_day_recoveries
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_day_recovery');
END;
