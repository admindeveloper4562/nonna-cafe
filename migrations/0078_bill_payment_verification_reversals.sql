CREATE TABLE bill_payment_reversals (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  payment_id TEXT NOT NULL UNIQUE REFERENCES bill_payments(id) ON DELETE RESTRICT,
  allocation_id TEXT NOT NULL UNIQUE REFERENCES bill_payment_allocations(id) ON DELETE RESTRICT,
  portion_id TEXT NOT NULL REFERENCES bill_portions(id) ON DELETE RESTRICT,
  amount_satang INTEGER NOT NULL CHECK (amount_satang BETWEEN 0 AND 9007199254740991),
  tip_satang INTEGER NOT NULL CHECK (tip_satang BETWEEN 0 AND 9007199254740991),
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
  CHECK (amount_satang + tip_satang > 0)
);

CREATE INDEX bill_payment_reversals_bill_time ON bill_payment_reversals (bill_id, created_at DESC);

CREATE TRIGGER bill_payment_reversal_insert_guard
BEFORE INSERT ON bill_payment_reversals
WHEN NOT EXISTS (
  SELECT 1 FROM bills bill
  JOIN dining_sessions session ON session.id = bill.session_id
  JOIN bill_payments payment ON payment.id = NEW.payment_id AND payment.bill_id = bill.id
  JOIN bill_payment_allocations allocation ON allocation.id = NEW.allocation_id
    AND allocation.payment_id = payment.id AND allocation.portion_id = NEW.portion_id
  JOIN bill_portions portion ON portion.id = allocation.portion_id
  JOIN bill_portion_sets set_row ON set_row.id = portion.portion_set_id
    AND set_row.bill_id = bill.id AND set_row.revision = bill.portion_revision
  JOIN users actor ON actor.id = NEW.actor_id AND actor.auth_provider = 'development'
    AND actor.role IN ('owner', 'manager')
  WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1 AND session.is_synthetic = 1 AND session.status = 'active'
    AND bill.status = NEW.status_before AND bill.status IN ('partially_paid', 'settled')
    AND bill.revision = NEW.bill_revision_before AND bill.revision + 1 = NEW.bill_revision_after
    AND bill.portion_revision = NEW.portion_revision
    AND payment.status = 'verified' AND payment.private_event_deposit_id IS NULL
    AND (SELECT COUNT(*) FROM bill_payment_allocations payment_allocation WHERE payment_allocation.payment_id = payment.id) = 1
    AND NEW.amount_satang = allocation.amount_satang AND NEW.tip_satang = allocation.tip_satang
    AND NEW.amount_satang + NEW.tip_satang = payment.received_amount_satang - payment.change_satang
    AND NOT EXISTS (SELECT 1 FROM bill_payments pending WHERE pending.bill_id = bill.id AND pending.status = 'pending')
    AND NOT EXISTS (SELECT 1 FROM bill_refunds refund WHERE refund.payment_id = payment.id)
    AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals prior WHERE prior.payment_id = payment.id)
    AND NOT EXISTS (SELECT 1 FROM service_day_recoveries recovery WHERE recovery.payment_id = payment.id)
    AND EXISTS (SELECT 1 FROM service_day_attributions attribution
      JOIN service_days day ON day.id = attribution.service_day_id
      WHERE attribution.entity_id = payment.id AND attribution.event_type = 'payment.verified'
        AND day.is_synthetic = 1 AND day.status = 'open')
    AND EXISTS (SELECT 1 FROM table_allocations current_allocation
      WHERE current_allocation.session_id = session.id AND current_allocation.released_at IS NULL
        AND current_allocation.operation_id = session.last_operation_id)
    AND NOT EXISTS (SELECT 1 FROM table_allocations current_allocation
      JOIN dining_tables table_row ON table_row.id = current_allocation.table_id
      WHERE current_allocation.session_id = session.id AND current_allocation.released_at IS NULL
        AND current_allocation.operation_id = session.last_operation_id
        AND table_row.operational_status <> CASE WHEN bill.status = 'settled' THEN 'paid' ELSE 'paying' END)
    AND bill.status = CASE
      WHEN COALESCE((SELECT SUM(current_allocation.amount_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0) >= bill.total_satang
       AND COALESCE((SELECT SUM(current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0)
          >= (SELECT amount_satang FROM bill_tips WHERE bill_id = bill.id) THEN 'settled'
      WHEN COALESCE((SELECT SUM(current_allocation.amount_satang + current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.amount_satang + refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang + reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0) > 0
        THEN 'partially_paid' ELSE 'outstanding' END
    AND NEW.status_after = CASE
      WHEN COALESCE((SELECT SUM(current_allocation.amount_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0)
        - NEW.amount_satang >= bill.total_satang
       AND COALESCE((SELECT SUM(current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0)
        - NEW.tip_satang >= (SELECT amount_satang FROM bill_tips WHERE bill_id = bill.id) THEN 'settled'
      WHEN COALESCE((SELECT SUM(current_allocation.amount_satang + current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.amount_satang + refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang + reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0)
        - NEW.amount_satang - NEW.tip_satang > 0 THEN 'partially_paid' ELSE 'outstanding' END
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_payment_verification_reversal');
END;

CREATE TRIGGER bill_payment_reversal_immutable_update
BEFORE UPDATE ON bill_payment_reversals
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_payment_reversal');
END;

CREATE TRIGGER bill_payment_reversal_immutable_delete
BEFORE DELETE ON bill_payment_reversals
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_payment_reversal');
END;

CREATE TRIGGER bill_payment_reversal_apply_bill
AFTER INSERT ON bill_payment_reversals
BEGIN
  UPDATE bills SET status = NEW.status_after, revision = NEW.bill_revision_after, updated_at = NEW.created_at
  WHERE id = NEW.bill_id AND revision = NEW.bill_revision_before;
END;

CREATE TRIGGER bill_payment_reversal_audit
AFTER INSERT ON bill_payment_reversals
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  VALUES ('payment-verification-reversal-' || NEW.id, NEW.actor_id, 'billing.payment.verification_reversed',
    'payment', NEW.payment_id, NEW.request_id, NEW.created_at,
    json_object('reversalId', NEW.id, 'billId', NEW.bill_id, 'amountSatang', NEW.amount_satang,
      'tipSatang', NEW.tip_satang, 'billRevisionBefore', NEW.bill_revision_before,
      'billRevisionAfter', NEW.bill_revision_after, 'reason', NEW.reason,
      'correctionType', 'ledger_verification_reversal_no_refund',
      'paymentMethod', (SELECT method FROM bill_payments WHERE id = NEW.payment_id),
      'cashRefundRecorded', json('false'), 'reasonSource', 'operator_attestation',
      'externalEvidenceVerified', json('false')));
END;

CREATE TRIGGER bill_refund_reversal_conflict
BEFORE INSERT ON bill_refunds
WHEN EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = NEW.payment_id)
BEGIN
  SELECT RAISE(ABORT, 'payment_verification_already_reversed');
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
      OR EXISTS (SELECT 1 FROM bill_refunds refund
        WHERE refund.bill_id = OLD.id AND refund.bill_revision_before = OLD.revision
          AND refund.bill_revision_after = NEW.revision AND refund.portion_revision = OLD.portion_revision
          AND refund.status_before = OLD.status AND refund.status_after = NEW.status)
      OR EXISTS (SELECT 1 FROM bill_payment_reversals reversal
        WHERE reversal.bill_id = OLD.id AND reversal.bill_revision_before = OLD.revision
          AND reversal.bill_revision_after = NEW.revision AND reversal.portion_revision = OLD.portion_revision
          AND reversal.status_before = OLD.status AND reversal.status_after = NEW.status)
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
        (NEW.subtotal_satang = OLD.subtotal_satang AND NEW.discount_satang = OLD.discount_satang AND NEW.total_satang = OLD.total_satang)
        OR EXISTS (SELECT 1 FROM bill_adjustments adjustment
          WHERE adjustment.bill_id = OLD.id AND adjustment.adjustment_type = 'discount'
            AND adjustment.bill_revision_before = OLD.revision AND adjustment.bill_revision_after = NEW.revision
            AND adjustment.portion_revision_before = OLD.portion_revision
            AND adjustment.portion_revision_after = NEW.portion_revision
            AND adjustment.discount_before_satang = OLD.discount_satang
            AND adjustment.discount_after_satang = NEW.discount_satang
            AND adjustment.total_before_satang = OLD.total_satang
            AND adjustment.total_after_satang = NEW.total_satang
            AND NEW.subtotal_satang = OLD.subtotal_satang)
        OR EXISTS (SELECT 1 FROM bill_amendments amendment
          JOIN bill_reopen_requests request ON request.id = amendment.reopen_id AND request.status = 'open'
          WHERE amendment.bill_id = OLD.id AND amendment.bill_revision_before = OLD.revision
            AND amendment.bill_revision_after = NEW.revision
            AND amendment.portion_revision_before = OLD.portion_revision
            AND amendment.portion_revision_after = NEW.portion_revision
            AND amendment.subtotal_before_satang = OLD.subtotal_satang
            AND amendment.subtotal_after_satang = NEW.subtotal_satang
            AND amendment.total_before_satang = OLD.total_satang
            AND amendment.total_after_satang = NEW.total_satang
            AND NEW.discount_satang = OLD.discount_satang AND NEW.discount_satang = 0
            AND (SELECT COALESCE(SUM(amount_satang), -1) FROM bill_portions
              WHERE portion_set_id = (SELECT id FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision)) = NEW.total_satang
            AND (SELECT mode FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision) = 'custom'
            AND (SELECT COUNT(*) FROM bill_portions WHERE portion_set_id =
              (SELECT id FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision)) = 1
            AND amendment.line_count_before + amendment.item_count =
              (SELECT COUNT(*) FROM bill_lines line WHERE line.bill_id = OLD.id)
            AND amendment.subtotal_after_satang = (SELECT COALESCE(SUM(line.total_satang), 0)
              FROM bill_lines line WHERE line.bill_id = OLD.id))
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
      - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.portion_id = portion.id), 0)
      - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.portion_id = portion.id), 0) <= portion.amount_satang
    AND NEW.tip_satang + COALESCE((SELECT SUM(allocation.tip_satang) FROM bill_payment_allocations allocation
      JOIN bill_payments prior ON prior.id = allocation.payment_id AND prior.status = 'verified'
      WHERE prior.bill_id = bill.id), 0)
      - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
      - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0) <= tip.amount_satang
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
        - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.bill_id = bills.id), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bills.id), 0) >= bills.total_satang
        AND (SELECT COALESCE(SUM(allocation.tip_satang), 0) FROM bill_payment_allocations allocation
          JOIN bill_payments payment ON payment.id = allocation.payment_id AND payment.status = 'verified'
          WHERE payment.bill_id = bills.id)
        - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bills.id), 0)
        - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bills.id), 0)
          >= (SELECT amount_satang FROM bill_tips WHERE bill_id = bills.id) THEN 'settled'
      WHEN (SELECT COALESCE(SUM(allocation.amount_satang + allocation.tip_satang), 0) FROM bill_payment_allocations allocation
        JOIN bill_payments payment ON payment.id = allocation.payment_id AND payment.status = 'verified'
        WHERE payment.bill_id = bills.id)
        - COALESCE((SELECT SUM(refund.amount_satang + refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bills.id), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang + reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bills.id), 0) > 0
        THEN 'partially_paid' ELSE 'outstanding' END,
    revision = revision + 1,
    updated_at = NEW.created_at
  WHERE id = (SELECT bill_id FROM bill_payments WHERE id = NEW.payment_id);

  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  SELECT 'payment-verified-' || payment.id, payment.verified_by, 'billing.payment.verified', 'payment', payment.id,
    'billing', NEW.created_at, json_object('amountSatang', NEW.amount_satang, 'tipSatang', NEW.tip_satang)
  FROM bill_payments payment WHERE payment.id = NEW.payment_id;
END;

DROP TRIGGER bill_payment_event_deposit_insert_guard;
CREATE TRIGGER bill_payment_event_deposit_insert_guard
BEFORE INSERT ON bill_payments
WHEN NEW.private_event_deposit_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM private_event_deposits deposit
  JOIN private_events event ON event.id = deposit.private_event_id
  JOIN bills bill ON bill.id = NEW.bill_id AND bill.session_id = event.dining_session_id
  WHERE deposit.id = NEW.private_event_deposit_id AND deposit.status = 'verified_held'
    AND event.status = 'arrived' AND bill.status IN ('outstanding', 'partially_paid')
    AND NEW.status = 'pending' AND NEW.method = deposit.method
    AND NEW.claimed_amount_satang = deposit.amount_satang
    AND NEW.transaction_reference IS deposit.transaction_reference
    AND EXISTS (SELECT 1 FROM bill_portion_sets set_row JOIN bill_portions portion ON portion.portion_set_id = set_row.id
      WHERE set_row.bill_id = bill.id AND set_row.revision = bill.portion_revision AND portion.private_event_id = event.id
        AND portion.amount_satang - COALESCE((SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
          JOIN bill_payments prior ON prior.id = allocation.payment_id AND prior.status = 'verified'
          WHERE allocation.portion_id = portion.id), 0)
          + COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.portion_id = portion.id), 0)
          + COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.portion_id = portion.id), 0) >= deposit.amount_satang)
)
BEGIN
  SELECT RAISE(ABORT, 'event_deposit_payment_requires_verified_hold_and_final_bill');
END;

DROP TRIGGER service_day_recovery_insert_guard;
CREATE TRIGGER service_day_recovery_insert_guard
BEFORE INSERT ON service_day_recoveries
WHEN NOT EXISTS (
  SELECT 1 FROM service_days day
  JOIN service_day_attributions attribution ON attribution.service_day_id = day.id AND attribution.event_type = 'payment.verified'
  JOIN bill_payments payment ON payment.id = attribution.entity_id
  JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
  WHERE day.id = NEW.service_day_id AND day.is_synthetic = 1 AND day.status = 'open'
    AND payment.id = NEW.payment_id AND payment.status = 'verified' AND payment.private_event_deposit_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)
    AND NEW.original_occurred_at >= day.opened_at AND NEW.original_occurred_at <= payment.verified_at
)
BEGIN
  SELECT RAISE(ABORT, 'service_day_recovery_payment_or_time_conflict');
END;

DROP TRIGGER service_day_reconciliation_insert_guard;
CREATE TRIGGER service_day_reconciliation_insert_guard
BEFORE INSERT ON service_day_reconciliations
WHEN NOT EXISTS (SELECT 1 FROM service_days day
  WHERE day.id = NEW.service_day_id AND day.is_synthetic = 1 AND day.status = 'open')
  OR NEW.expected_payment_count <> (
    SELECT COUNT(*) FROM (
      SELECT payment.id FROM service_day_attributions attribution
      JOIN bill_payments payment ON payment.id = attribution.entity_id
      JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
      WHERE attribution.service_day_id = NEW.service_day_id AND attribution.event_type = 'payment.verified'
        AND payment.status = 'verified' AND payment.method = NEW.method AND payment.private_event_deposit_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)
      UNION ALL
      SELECT deposit.id FROM private_event_deposits deposit
      WHERE deposit.received_service_day_id = NEW.service_day_id AND deposit.method = NEW.method
        AND deposit.status IN ('verified_held', 'owner_review', 'applied')
      UNION ALL
      SELECT refund.refund_id FROM service_day_refund_attributions refund
      WHERE refund.service_day_id = NEW.service_day_id AND refund.method = NEW.method
    ) movements
  )
  OR NEW.expected_satang <> (
    COALESCE((SELECT SUM(payment.received_amount_satang - payment.change_satang)
      FROM service_day_attributions attribution
      JOIN bill_payments payment ON payment.id = attribution.entity_id
      JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
      WHERE attribution.service_day_id = NEW.service_day_id AND attribution.event_type = 'payment.verified'
        AND payment.status = 'verified' AND payment.method = NEW.method AND payment.private_event_deposit_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)), 0)
    + COALESCE((SELECT SUM(deposit.received_amount_satang - deposit.change_satang)
      FROM private_event_deposits deposit WHERE deposit.received_service_day_id = NEW.service_day_id
        AND deposit.method = NEW.method AND deposit.status IN ('verified_held', 'owner_review', 'applied')), 0)
    - COALESCE((SELECT SUM(refund.amount_satang) FROM service_day_refund_attributions refund
      WHERE refund.service_day_id = NEW.service_day_id AND refund.method = NEW.method), 0)
  )
  OR NEW.revision <> COALESCE((SELECT MAX(revision) + 1 FROM service_day_reconciliations
    WHERE service_day_id = NEW.service_day_id AND method = NEW.method), 1)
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
  OR EXISTS (SELECT 1 FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
    WHERE bill.is_synthetic = 1 AND payment.status = 'verified'
      AND payment.received_amount_satang - payment.change_satang <> COALESCE((
        SELECT SUM(allocation.amount_satang + allocation.tip_satang) FROM bill_payment_allocations allocation
        WHERE allocation.payment_id = payment.id), 0))
  OR EXISTS (SELECT 1 FROM bills bill WHERE bill.is_synthetic = 1 AND bill.status = 'settled' AND (
    bill.total_satang <> COALESCE((SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
      JOIN bill_payments payment ON payment.id = allocation.payment_id
      WHERE payment.bill_id = bill.id AND payment.status = 'verified'), 0)
      - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
      - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0)
    OR COALESCE((SELECT tip.amount_satang FROM bill_tips tip WHERE tip.bill_id = bill.id), -1) <> COALESCE((
      SELECT SUM(allocation.tip_satang) FROM bill_payment_allocations allocation
      JOIN bill_payments payment ON payment.id = allocation.payment_id
      WHERE payment.bill_id = bill.id AND payment.status = 'verified'), 0)
      - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
      - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0)
  ))
  OR EXISTS (SELECT 1 FROM (
    SELECT movements.method, COUNT(*) AS movement_count, SUM(movements.amount_satang) AS expected_satang
    FROM (
      SELECT payment.method, payment.received_amount_satang - payment.change_satang AS amount_satang
      FROM service_day_attributions attribution
      JOIN bill_payments payment ON payment.id = attribution.entity_id
      JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
      WHERE attribution.service_day_id = OLD.id AND attribution.event_type = 'payment.verified'
        AND payment.status = 'verified' AND payment.private_event_deposit_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)
      UNION ALL
      SELECT deposit.method, deposit.received_amount_satang - deposit.change_satang
      FROM private_event_deposits deposit WHERE deposit.received_service_day_id = OLD.id
        AND deposit.status IN ('verified_held', 'owner_review', 'applied')
      UNION ALL
      SELECT refund.method, -refund.amount_satang FROM service_day_refund_attributions refund
      WHERE refund.service_day_id = OLD.id
    ) movements GROUP BY movements.method
  ) expected WHERE NOT EXISTS (
    SELECT 1 FROM service_day_reconciliations reconciliation
    WHERE reconciliation.service_day_id = OLD.id AND reconciliation.method = expected.method
      AND reconciliation.revision = (SELECT MAX(latest.revision) FROM service_day_reconciliations latest
        WHERE latest.service_day_id = OLD.id AND latest.method = expected.method)
      AND reconciliation.expected_payment_count = expected.movement_count
      AND reconciliation.expected_satang = expected.expected_satang
  ))
)
BEGIN
  SELECT RAISE(ABORT, 'service_day_has_unresolved_operations');
END;
