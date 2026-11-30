CREATE TABLE service_day_reconciliations (
  id TEXT PRIMARY KEY,
  service_day_id TEXT NOT NULL REFERENCES service_days(id) ON DELETE RESTRICT,
  method TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  expected_payment_count INTEGER NOT NULL CHECK (expected_payment_count > 0),
  expected_satang INTEGER NOT NULL CHECK (expected_satang BETWEEN 0 AND 9007199254740991),
  counted_satang INTEGER NOT NULL CHECK (counted_satang BETWEEN 0 AND 9007199254740991),
  variance_reason TEXT CHECK (variance_reason IS NULL OR length(variance_reason) BETWEEN 1 AND 300),
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  created_at TEXT NOT NULL,
  UNIQUE (service_day_id, method, revision),
  CHECK (counted_satang = expected_satang OR variance_reason IS NOT NULL)
);

CREATE INDEX service_day_reconciliations_latest
  ON service_day_reconciliations (service_day_id, method, revision DESC);

CREATE TRIGGER service_day_reconciliation_insert_guard
BEFORE INSERT ON service_day_reconciliations
WHEN NOT EXISTS (
  SELECT 1 FROM service_days day
  WHERE day.id = NEW.service_day_id AND day.is_synthetic = 1 AND day.status = 'open'
) OR NEW.expected_payment_count <> (
  SELECT COUNT(*) FROM service_day_attributions attribution
  JOIN bill_payments payment ON payment.id = attribution.entity_id
  JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
  WHERE attribution.service_day_id = NEW.service_day_id AND attribution.event_type = 'payment.verified'
    AND payment.status = 'verified' AND payment.method = NEW.method
) OR NEW.expected_satang <> COALESCE((
  SELECT SUM(payment.received_amount_satang - payment.change_satang)
  FROM service_day_attributions attribution
  JOIN bill_payments payment ON payment.id = attribution.entity_id
  JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
  WHERE attribution.service_day_id = NEW.service_day_id AND attribution.event_type = 'payment.verified'
    AND payment.status = 'verified' AND payment.method = NEW.method
), 0) OR NEW.revision <> COALESCE((
  SELECT MAX(revision) + 1 FROM service_day_reconciliations
  WHERE service_day_id = NEW.service_day_id AND method = NEW.method
), 1)
BEGIN
  SELECT RAISE(ABORT, 'service_day_reconciliation_snapshot_conflict');
END;

CREATE TRIGGER service_day_reconciliation_immutable_update
BEFORE UPDATE ON service_day_reconciliations
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_day_reconciliation');
END;

CREATE TRIGGER service_day_reconciliation_immutable_delete
BEFORE DELETE ON service_day_reconciliations
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_day_reconciliation');
END;

DROP TRIGGER service_day_close_blockers_guard;
CREATE TRIGGER service_day_close_blockers_guard
BEFORE UPDATE OF status ON service_days
WHEN OLD.status = 'closing' AND NEW.status = 'closed' AND (
  EXISTS (SELECT 1 FROM dining_sessions WHERE is_synthetic = 1 AND status = 'active')
  OR EXISTS (SELECT 1 FROM bills WHERE is_synthetic = 1 AND status <> 'settled')
  OR EXISTS (SELECT 1 FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
    WHERE bill.is_synthetic = 1 AND payment.status = 'pending')
  OR EXISTS (
    SELECT 1 FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
    WHERE bill.is_synthetic = 1 AND payment.status = 'verified'
      AND payment.received_amount_satang - payment.change_satang <> COALESCE((
        SELECT SUM(allocation.amount_satang + allocation.tip_satang)
        FROM bill_payment_allocations allocation WHERE allocation.payment_id = payment.id
      ), 0)
  )
  OR EXISTS (
    SELECT 1 FROM bills bill
    WHERE bill.is_synthetic = 1 AND bill.status = 'settled' AND (
      bill.total_satang <> COALESCE((
        SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
        JOIN bill_payments payment ON payment.id = allocation.payment_id
        WHERE payment.bill_id = bill.id AND payment.status = 'verified'
      ), 0)
      OR COALESCE((SELECT tip.amount_satang FROM bill_tips tip WHERE tip.bill_id = bill.id), -1) <> COALESCE((
        SELECT SUM(allocation.tip_satang) FROM bill_payment_allocations allocation
        JOIN bill_payments payment ON payment.id = allocation.payment_id
        WHERE payment.bill_id = bill.id AND payment.status = 'verified'
      ), 0)
    )
  )
  OR EXISTS (
    SELECT 1
    FROM (
      SELECT payment.method, COUNT(*) AS payment_count,
        SUM(payment.received_amount_satang - payment.change_satang) AS expected_satang
      FROM service_day_attributions attribution
      JOIN bill_payments payment ON payment.id = attribution.entity_id
      JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
      WHERE attribution.service_day_id = OLD.id AND attribution.event_type = 'payment.verified'
        AND payment.status = 'verified'
      GROUP BY payment.method
    ) expected
    WHERE NOT EXISTS (
      SELECT 1 FROM service_day_reconciliations reconciliation
      WHERE reconciliation.service_day_id = OLD.id AND reconciliation.method = expected.method
        AND reconciliation.revision = (
          SELECT MAX(latest.revision) FROM service_day_reconciliations latest
          WHERE latest.service_day_id = OLD.id AND latest.method = expected.method
        )
        AND reconciliation.expected_payment_count = expected.payment_count
        AND reconciliation.expected_satang = expected.expected_satang
    )
  )
)
BEGIN
  SELECT RAISE(ABORT, 'service_day_has_unresolved_operations');
END;
