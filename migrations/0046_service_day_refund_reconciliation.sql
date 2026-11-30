CREATE TABLE service_day_refund_attributions (
  refund_id TEXT PRIMARY KEY REFERENCES bill_refunds(id) ON DELETE RESTRICT,
  service_day_id TEXT NOT NULL REFERENCES service_days(id) ON DELETE RESTRICT,
  method TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer')),
  amount_satang INTEGER NOT NULL CHECK (amount_satang BETWEEN 1 AND 9007199254740991),
  occurred_at TEXT NOT NULL
);

CREATE INDEX service_day_refunds_day_method ON service_day_refund_attributions (service_day_id, method, occurred_at);

CREATE TRIGGER service_day_refund_requires_open_day
BEFORE INSERT ON bill_refunds
WHEN NOT EXISTS (SELECT 1 FROM service_days WHERE is_synthetic = 1 AND status = 'open')
BEGIN
  SELECT RAISE(ABORT, 'service_day_not_open_for_refund');
END;

CREATE TRIGGER service_day_attribute_refund
AFTER INSERT ON bill_refunds
BEGIN
  INSERT INTO service_day_refund_attributions (refund_id, service_day_id, method, amount_satang, occurred_at)
  SELECT NEW.id, id, NEW.method, NEW.amount_satang + NEW.tip_satang, NEW.created_at
  FROM service_days WHERE is_synthetic = 1 AND status = 'open';
END;

CREATE TRIGGER service_day_refund_attribution_immutable_update
BEFORE UPDATE ON service_day_refund_attributions
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_day_refund_attribution');
END;

CREATE TRIGGER service_day_refund_attribution_immutable_delete
BEFORE DELETE ON service_day_refund_attributions
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_day_refund_attribution');
END;

DROP TRIGGER service_day_reconciliation_insert_guard;
CREATE TRIGGER service_day_reconciliation_insert_guard
BEFORE INSERT ON service_day_reconciliations
WHEN NOT EXISTS (
  SELECT 1 FROM service_days day
  WHERE day.id = NEW.service_day_id AND day.is_synthetic = 1 AND day.status = 'open'
) OR NEW.expected_payment_count <> (
  SELECT COUNT(*) FROM (
    SELECT payment.id
    FROM service_day_attributions attribution
    JOIN bill_payments payment ON payment.id = attribution.entity_id
    JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
    WHERE attribution.service_day_id = NEW.service_day_id AND attribution.event_type = 'payment.verified'
      AND payment.status = 'verified' AND payment.method = NEW.method
    UNION ALL
    SELECT refund.refund_id FROM service_day_refund_attributions refund
    WHERE refund.service_day_id = NEW.service_day_id AND refund.method = NEW.method
  ) movements
) OR NEW.expected_satang <> (
  COALESCE((SELECT SUM(payment.received_amount_satang - payment.change_satang)
    FROM service_day_attributions attribution
    JOIN bill_payments payment ON payment.id = attribution.entity_id
    JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
    WHERE attribution.service_day_id = NEW.service_day_id AND attribution.event_type = 'payment.verified'
      AND payment.status = 'verified' AND payment.method = NEW.method), 0)
  - COALESCE((SELECT SUM(refund.amount_satang) FROM service_day_refund_attributions refund
    WHERE refund.service_day_id = NEW.service_day_id AND refund.method = NEW.method), 0)
) OR NEW.revision <> COALESCE((
  SELECT MAX(revision) + 1 FROM service_day_reconciliations
  WHERE service_day_id = NEW.service_day_id AND method = NEW.method
), 1)
BEGIN
  SELECT RAISE(ABORT, 'service_day_reconciliation_snapshot_conflict');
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
    SELECT 1 FROM (
      SELECT movements.method, COUNT(*) AS movement_count, SUM(movements.amount_satang) AS expected_satang
      FROM (
        SELECT payment.method, payment.received_amount_satang - payment.change_satang AS amount_satang
        FROM service_day_attributions attribution
        JOIN bill_payments payment ON payment.id = attribution.entity_id
        JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
        WHERE attribution.service_day_id = OLD.id AND attribution.event_type = 'payment.verified'
          AND payment.status = 'verified'
        UNION ALL
        SELECT refund.method, -refund.amount_satang
        FROM service_day_refund_attributions refund WHERE refund.service_day_id = OLD.id
      ) movements GROUP BY movements.method
    ) expected
    WHERE NOT EXISTS (
      SELECT 1 FROM service_day_reconciliations reconciliation
      WHERE reconciliation.service_day_id = OLD.id AND reconciliation.method = expected.method
        AND reconciliation.revision = (SELECT MAX(latest.revision) FROM service_day_reconciliations latest
          WHERE latest.service_day_id = OLD.id AND latest.method = expected.method)
        AND reconciliation.expected_payment_count = expected.movement_count
        AND reconciliation.expected_satang = expected.expected_satang
    )
  )
)
BEGIN
  SELECT RAISE(ABORT, 'service_day_has_unresolved_operations');
END;
