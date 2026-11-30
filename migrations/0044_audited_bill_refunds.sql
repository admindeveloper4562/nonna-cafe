CREATE TABLE bill_refunds (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  payment_id TEXT NOT NULL REFERENCES bill_payments(id) ON DELETE RESTRICT,
  allocation_id TEXT NOT NULL REFERENCES bill_payment_allocations(id) ON DELETE RESTRICT,
  portion_id TEXT NOT NULL REFERENCES bill_portions(id) ON DELETE RESTRICT,
  amount_satang INTEGER NOT NULL CHECK (amount_satang BETWEEN 0 AND 9007199254740991),
  tip_satang INTEGER NOT NULL CHECK (tip_satang BETWEEN 0 AND 9007199254740991),
  method TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer')),
  transaction_reference TEXT CHECK (transaction_reference IS NULL OR length(transaction_reference) BETWEEN 1 AND 120),
  bill_revision_before INTEGER NOT NULL CHECK (bill_revision_before > 0),
  bill_revision_after INTEGER NOT NULL CHECK (bill_revision_after = bill_revision_before + 1),
  portion_revision INTEGER NOT NULL CHECK (portion_revision > 0),
  status_before TEXT NOT NULL CHECK (status_before IN ('partially_paid', 'settled')),
  status_after TEXT NOT NULL CHECK (status_after IN ('outstanding', 'partially_paid', 'settled')),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 300),
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (bill_id, idempotency_key),
  UNIQUE (bill_id, bill_revision_after),
  CHECK (amount_satang + tip_satang > 0),
  CHECK ((method = 'cash' AND transaction_reference IS NULL)
    OR (method = 'bank_transfer' AND transaction_reference IS NOT NULL))
);

CREATE UNIQUE INDEX bill_refunds_transaction_reference_unique
  ON bill_refunds (transaction_reference) WHERE transaction_reference IS NOT NULL;
CREATE INDEX bill_refunds_bill_time ON bill_refunds (bill_id, created_at DESC);
CREATE INDEX bill_refunds_allocation ON bill_refunds (allocation_id, created_at);

CREATE TRIGGER bill_refund_insert_guard
BEFORE INSERT ON bill_refunds
WHEN NOT EXISTS (
  SELECT 1
  FROM bills bill
  JOIN dining_sessions session ON session.id = bill.session_id
  JOIN bill_tips tip ON tip.bill_id = bill.id
  JOIN bill_payments payment ON payment.id = NEW.payment_id AND payment.bill_id = bill.id AND payment.status = 'verified'
  JOIN bill_payment_allocations allocation ON allocation.id = NEW.allocation_id
    AND allocation.payment_id = payment.id AND allocation.portion_id = NEW.portion_id
  JOIN bill_portions portion ON portion.id = allocation.portion_id
  JOIN bill_portion_sets portion_set ON portion_set.id = portion.portion_set_id
    AND portion_set.bill_id = bill.id AND portion_set.revision = bill.portion_revision
  WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1
    AND bill.revision = NEW.bill_revision_before AND bill.revision + 1 = NEW.bill_revision_after
    AND bill.portion_revision = NEW.portion_revision AND bill.status = NEW.status_before
    AND bill.status IN ('partially_paid', 'settled')
    AND session.is_synthetic = 1 AND session.status = 'active'
    AND EXISTS (
      SELECT 1 FROM table_allocations current_allocation
      WHERE current_allocation.session_id = session.id AND current_allocation.released_at IS NULL
        AND current_allocation.operation_id = session.last_operation_id
    )
    AND NOT EXISTS (
      SELECT 1 FROM table_allocations current_allocation
      JOIN dining_tables table_row ON table_row.id = current_allocation.table_id
      WHERE current_allocation.session_id = session.id AND current_allocation.released_at IS NULL
        AND current_allocation.operation_id = session.last_operation_id
        AND table_row.operational_status <> CASE WHEN bill.status = 'settled' THEN 'paid' ELSE 'paying' END
    )
    AND NOT EXISTS (SELECT 1 FROM bill_payments pending WHERE pending.bill_id = bill.id AND pending.status = 'pending')
    AND NEW.amount_satang + COALESCE((SELECT SUM(prior.amount_satang) FROM bill_refunds prior
      WHERE prior.allocation_id = allocation.id), 0) <= allocation.amount_satang
    AND NEW.tip_satang + COALESCE((SELECT SUM(prior.tip_satang) FROM bill_refunds prior
      WHERE prior.allocation_id = allocation.id), 0) <= allocation.tip_satang
    AND (NEW.transaction_reference IS NULL OR NOT EXISTS (
      SELECT 1 FROM bill_payments prior_payment WHERE prior_payment.transaction_reference = NEW.transaction_reference
    ))
    AND bill.status = CASE
      WHEN COALESCE((SELECT SUM(current_allocation.amount_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(prior.amount_satang) FROM bill_refunds prior WHERE prior.bill_id = bill.id), 0) >= bill.total_satang
       AND COALESCE((SELECT SUM(current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(prior.tip_satang) FROM bill_refunds prior WHERE prior.bill_id = bill.id), 0) >= tip.amount_satang
        THEN 'settled'
      WHEN COALESCE((SELECT SUM(current_allocation.amount_satang + current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(prior.amount_satang + prior.tip_satang) FROM bill_refunds prior WHERE prior.bill_id = bill.id), 0) > 0
        THEN 'partially_paid' ELSE 'outstanding' END
    AND NEW.status_after = CASE
      WHEN COALESCE((SELECT SUM(current_allocation.amount_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(prior.amount_satang) FROM bill_refunds prior WHERE prior.bill_id = bill.id), 0)
        - NEW.amount_satang >= bill.total_satang
       AND COALESCE((SELECT SUM(current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(prior.tip_satang) FROM bill_refunds prior WHERE prior.bill_id = bill.id), 0)
        - NEW.tip_satang >= tip.amount_satang
        THEN 'settled'
      WHEN COALESCE((SELECT SUM(current_allocation.amount_satang + current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(prior.amount_satang + prior.tip_satang) FROM bill_refunds prior WHERE prior.bill_id = bill.id), 0)
        - NEW.amount_satang - NEW.tip_satang > 0
        THEN 'partially_paid' ELSE 'outstanding' END
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_refund');
END;

CREATE TRIGGER bill_refund_immutable_update
BEFORE UPDATE ON bill_refunds
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_refund');
END;

CREATE TRIGGER bill_refund_immutable_delete
BEFORE DELETE ON bill_refunds
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_refund');
END;

DROP TRIGGER bill_revision_guard;
CREATE TRIGGER bill_revision_guard
BEFORE UPDATE OF status, revision, portion_revision ON bills
WHEN NEW.revision <> OLD.revision + 1
  OR NOT (
    (NEW.portion_revision = OLD.portion_revision AND (
      NEW.status = OLD.status
      OR (OLD.status = 'outstanding' AND NEW.status IN ('partially_paid', 'settled'))
      OR (OLD.status = 'partially_paid' AND NEW.status = 'settled')
      OR EXISTS (
        SELECT 1 FROM bill_refunds refund
        WHERE refund.bill_id = OLD.id AND refund.bill_revision_before = OLD.revision
          AND refund.bill_revision_after = NEW.revision AND refund.portion_revision = OLD.portion_revision
          AND refund.status_before = OLD.status AND refund.status_after = NEW.status
      )
    ))
    OR (NEW.portion_revision = OLD.portion_revision + 1 AND OLD.status = 'outstanding' AND NEW.status = 'outstanding'
      AND NOT EXISTS (SELECT 1 FROM bill_payments WHERE bill_id = OLD.id)
      AND (SELECT COALESCE(SUM(amount_satang), -1) FROM bill_portions
        WHERE portion_set_id = (SELECT id FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision)) = NEW.total_satang
      AND (COALESCE((SELECT mode FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision), 'single') <> 'items'
        OR (
          NOT EXISTS (SELECT 1 FROM bill_lines line WHERE line.bill_id = OLD.id AND line.quantity <>
            (SELECT COALESCE(SUM(portion_line.quantity), 0) FROM bill_portion_lines portion_line
              JOIN bill_portions portion ON portion.id = portion_line.portion_id
              WHERE portion.portion_set_id = (SELECT id FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision)
                AND portion_line.source_order_item_id = line.source_order_item_id))
          AND NOT EXISTS (SELECT 1 FROM bill_portions portion WHERE portion.portion_set_id =
              (SELECT id FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision)
            AND NOT EXISTS (SELECT 1 FROM bill_portion_lines portion_line WHERE portion_line.portion_id = portion.id))
        ))
      AND (
        (NEW.discount_satang = OLD.discount_satang AND NEW.total_satang = OLD.total_satang)
        OR EXISTS (
          SELECT 1 FROM bill_adjustments adjustment
          WHERE adjustment.bill_id = OLD.id AND adjustment.adjustment_type = 'discount'
            AND adjustment.bill_revision_before = OLD.revision AND adjustment.bill_revision_after = NEW.revision
            AND adjustment.portion_revision_before = OLD.portion_revision
            AND adjustment.portion_revision_after = NEW.portion_revision
            AND adjustment.discount_before_satang = OLD.discount_satang
            AND adjustment.discount_after_satang = NEW.discount_satang
            AND adjustment.total_before_satang = OLD.total_satang
            AND adjustment.total_after_satang = NEW.total_satang
        )
      )
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_revision_or_transition');
END;

DROP TRIGGER bill_payment_allocation_guard;
CREATE TRIGGER bill_payment_allocation_guard
BEFORE INSERT ON bill_payment_allocations
WHEN NOT EXISTS (
  SELECT 1 FROM bill_payments payment
  JOIN bill_portions portion ON portion.id = NEW.portion_id
  JOIN bill_portion_sets set_row ON set_row.id = portion.portion_set_id
  JOIN bills bill ON bill.id = payment.bill_id AND bill.id = set_row.bill_id
  JOIN bill_tips tip ON tip.bill_id = bill.id
  WHERE payment.id = NEW.payment_id AND payment.status = 'verified'
    AND bill.status IN ('outstanding', 'partially_paid') AND set_row.revision = bill.portion_revision
    AND NEW.amount_satang + NEW.tip_satang = payment.received_amount_satang - payment.change_satang
    AND NEW.amount_satang + COALESCE((SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
      JOIN bill_payments prior ON prior.id = allocation.payment_id AND prior.status = 'verified'
      WHERE allocation.portion_id = portion.id), 0)
      - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.portion_id = portion.id), 0) <= portion.amount_satang
    AND NEW.tip_satang + COALESCE((SELECT SUM(allocation.tip_satang) FROM bill_payment_allocations allocation
      JOIN bill_payments prior ON prior.id = allocation.payment_id AND prior.status = 'verified'
      WHERE prior.bill_id = bill.id), 0)
      - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0) <= tip.amount_satang
)
BEGIN
  SELECT RAISE(ABORT, 'bill_payment_allocation_exceeds_balance');
END;

DROP TRIGGER bill_payment_allocation_update_bill;
CREATE TRIGGER bill_payment_allocation_update_bill
AFTER INSERT ON bill_payment_allocations
BEGIN
  UPDATE bills SET
    status = CASE
      WHEN (SELECT COALESCE(SUM(allocation.amount_satang), 0) FROM bill_payment_allocations allocation
        JOIN bill_payments payment ON payment.id = allocation.payment_id AND payment.status = 'verified'
        JOIN bill_portions portion ON portion.id = allocation.portion_id
        JOIN bill_portion_sets set_row ON set_row.id = portion.portion_set_id
        WHERE payment.bill_id = bills.id AND set_row.revision = bills.portion_revision)
        - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.bill_id = bills.id), 0) >= bills.total_satang
        AND (SELECT COALESCE(SUM(allocation.tip_satang), 0) FROM bill_payment_allocations allocation
          JOIN bill_payments payment ON payment.id = allocation.payment_id AND payment.status = 'verified'
          WHERE payment.bill_id = bills.id)
        - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bills.id), 0) >=
          (SELECT amount_satang FROM bill_tips WHERE bill_id = bills.id) THEN 'settled'
      WHEN (SELECT COALESCE(SUM(allocation.amount_satang + allocation.tip_satang), 0) FROM bill_payment_allocations allocation
        JOIN bill_payments payment ON payment.id = allocation.payment_id AND payment.status = 'verified'
        WHERE payment.bill_id = bills.id)
        - COALESCE((SELECT SUM(refund.amount_satang + refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bills.id), 0) > 0
        THEN 'partially_paid' ELSE 'outstanding' END,
    revision = revision + 1,
    updated_at = NEW.created_at
  WHERE id = (SELECT bill_id FROM bill_payments WHERE id = NEW.payment_id);

  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  SELECT 'payment-verified-' || payment.id, payment.verified_by, 'billing.payment.verified', 'payment', payment.id,
    'billing', NEW.created_at, json_object('amountSatang', NEW.amount_satang, 'tipSatang', NEW.tip_satang)
  FROM bill_payments payment WHERE payment.id = NEW.payment_id;
END;

CREATE TRIGGER bill_refund_apply_bill
AFTER INSERT ON bill_refunds
BEGIN
  UPDATE bills SET status = NEW.status_after, revision = NEW.bill_revision_after, updated_at = NEW.created_at
  WHERE id = NEW.bill_id AND revision = NEW.bill_revision_before;
END;

CREATE TRIGGER bill_refund_reopen_paid_tables
AFTER UPDATE OF status ON bills
WHEN OLD.status = 'settled' AND NEW.status <> 'settled'
BEGIN
  UPDATE dining_tables SET operational_status = 'paying', revision = revision + 1, updated_at = NEW.updated_at
  WHERE operational_status = 'paid' AND id IN (
    SELECT allocation.table_id FROM table_allocations allocation
    JOIN dining_sessions session ON session.id = allocation.session_id
    WHERE allocation.session_id = NEW.session_id AND session.status = 'active'
      AND allocation.released_at IS NULL AND allocation.operation_id = session.last_operation_id
  );
END;

CREATE TRIGGER bill_refund_audit
AFTER INSERT ON bill_refunds
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  VALUES ('bill-refund-' || NEW.id, NEW.actor_id, 'billing.bill.refunded', 'bill', NEW.bill_id,
    NEW.request_id, NEW.created_at,
    json_object('refundId', NEW.id, 'paymentId', NEW.payment_id, 'amountSatang', NEW.amount_satang,
      'tipSatang', NEW.tip_satang, 'method', NEW.method, 'statusBefore', NEW.status_before,
      'statusAfter', NEW.status_after, 'billRevision', NEW.bill_revision_after, 'reason', NEW.reason));
END;
