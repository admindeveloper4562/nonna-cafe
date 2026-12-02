CREATE TABLE private_event_deposits (
  id TEXT PRIMARY KEY,
  private_event_id TEXT NOT NULL REFERENCES private_events(id) ON DELETE RESTRICT,
  policy_revision INTEGER NOT NULL CHECK (policy_revision > 0),
  amount_satang INTEGER NOT NULL CHECK (amount_satang BETWEEN 1 AND 9007199254740991),
  method TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified_held', 'applied', 'owner_review', 'rejected')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  idempotency_key TEXT NOT NULL UNIQUE CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  transaction_reference TEXT CHECK (transaction_reference IS NULL OR length(transaction_reference) BETWEEN 1 AND 120),
  received_amount_satang INTEGER CHECK (received_amount_satang IS NULL OR received_amount_satang BETWEEN 0 AND 9007199254740991),
  change_satang INTEGER NOT NULL DEFAULT 0 CHECK (change_satang BETWEEN 0 AND 9007199254740991),
  received_service_day_id TEXT REFERENCES service_days(id) ON DELETE RESTRICT,
  submitted_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  verified_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  applied_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  rejection_reason TEXT CHECK (rejection_reason IS NULL OR length(rejection_reason) BETWEEN 1 AND 300),
  owner_review_reason TEXT CHECK (owner_review_reason IS NULL OR owner_review_reason IN ('event_cancelled', 'event_no_show')),
  applied_payment_id TEXT UNIQUE REFERENCES bill_payments(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  verified_at TEXT,
  applied_at TEXT,
  updated_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic = 1),
  CHECK ((method = 'cash' AND transaction_reference IS NULL) OR
      (method = 'bank_transfer' AND transaction_reference IS NOT NULL)),
  CHECK ((status = 'pending' AND received_amount_satang IS NULL AND change_satang = 0
      AND received_service_day_id IS NULL AND verified_by IS NULL AND verified_at IS NULL
      AND applied_by IS NULL AND applied_payment_id IS NULL AND applied_at IS NULL
      AND rejection_reason IS NULL AND owner_review_reason IS NULL)
    OR (status = 'verified_held' AND received_amount_satang IS NOT NULL
      AND received_amount_satang - change_satang = amount_satang
      AND received_service_day_id IS NOT NULL AND verified_by IS NOT NULL AND verified_at IS NOT NULL
      AND applied_by IS NULL AND applied_payment_id IS NULL AND applied_at IS NULL
      AND rejection_reason IS NULL AND owner_review_reason IS NULL)
    OR (status = 'owner_review' AND received_amount_satang IS NOT NULL
      AND received_amount_satang - change_satang = amount_satang
      AND received_service_day_id IS NOT NULL AND verified_by IS NOT NULL AND verified_at IS NOT NULL
      AND applied_by IS NULL AND applied_payment_id IS NULL AND applied_at IS NULL
      AND rejection_reason IS NULL AND owner_review_reason IS NOT NULL)
    OR (status = 'applied' AND received_amount_satang IS NOT NULL
      AND received_amount_satang - change_satang = amount_satang
      AND received_service_day_id IS NOT NULL AND verified_by IS NOT NULL AND verified_at IS NOT NULL
      AND applied_by IS NOT NULL AND applied_payment_id IS NOT NULL AND applied_at IS NOT NULL
      AND rejection_reason IS NULL AND owner_review_reason IS NULL)
    OR (status = 'rejected' AND received_amount_satang IS NULL AND change_satang = 0
      AND received_service_day_id IS NULL AND verified_by IS NOT NULL AND verified_at IS NOT NULL
      AND applied_by IS NULL AND applied_payment_id IS NULL AND applied_at IS NULL
      AND rejection_reason IS NOT NULL AND owner_review_reason IS NULL))
);

CREATE UNIQUE INDEX private_event_deposit_active_event ON private_event_deposits (private_event_id)
  WHERE status IN ('pending', 'verified_held', 'owner_review', 'applied');
CREATE UNIQUE INDEX private_event_deposit_transaction_reference ON private_event_deposits (transaction_reference)
  WHERE method = 'bank_transfer' AND transaction_reference IS NOT NULL;
CREATE INDEX private_event_deposit_day_status ON private_event_deposits (received_service_day_id, status, method);

ALTER TABLE bill_portions ADD COLUMN private_event_id TEXT REFERENCES private_events(id) ON DELETE RESTRICT;
CREATE INDEX bill_portions_private_event ON bill_portions (private_event_id) WHERE private_event_id IS NOT NULL;

ALTER TABLE bill_payments ADD COLUMN private_event_deposit_id TEXT REFERENCES private_event_deposits(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX bill_payment_private_event_deposit ON bill_payments (private_event_deposit_id)
  WHERE private_event_deposit_id IS NOT NULL;

CREATE TRIGGER private_event_deposit_insert_guard
BEFORE INSERT ON private_event_deposits
WHEN NEW.status <> 'pending' OR NEW.revision <> 1 OR NEW.is_synthetic <> 1
  OR NEW.received_amount_satang IS NOT NULL OR NEW.received_service_day_id IS NOT NULL
  OR NEW.verified_by IS NOT NULL OR NEW.verified_at IS NOT NULL OR NEW.applied_payment_id IS NOT NULL
  OR NEW.applied_by IS NOT NULL OR NEW.applied_at IS NOT NULL
  OR NOT EXISTS (
    SELECT 1 FROM private_events event
    JOIN settings_revisions policy ON policy.setting_key = event.deposit_policy_key
      AND policy.revision = event.deposit_policy_revision AND policy.state IN ('published', 'archived')
    WHERE event.id = NEW.private_event_id AND event.is_synthetic = 1
      AND event.status IN ('scheduled', 'arrived')
      AND event.deposit_policy_revision = NEW.policy_revision
      AND json_valid(policy.value_json)
      AND json_type(policy.value_json, '$.mode') = 'text'
      AND json_extract(policy.value_json, '$.mode') = 'fixed'
      AND json_type(policy.value_json, '$.amountSatang') = 'integer'
      AND json_extract(policy.value_json, '$.amountSatang') = NEW.amount_satang
      AND policy.published_at IS NOT NULL
  )
  OR (NEW.method = 'bank_transfer' AND EXISTS (
    SELECT 1 FROM bill_payments payment WHERE payment.transaction_reference = NEW.transaction_reference
  ))
BEGIN
  SELECT RAISE(ABORT, 'private_event_deposit_requires_published_fixed_policy');
END;

CREATE TRIGGER private_event_deposit_identity_guard
BEFORE UPDATE OF id, private_event_id, policy_revision, amount_satang, method, idempotency_key,
  request_hash, transaction_reference, submitted_by, created_at, is_synthetic ON private_event_deposits
WHEN NEW.id <> OLD.id OR NEW.private_event_id <> OLD.private_event_id
  OR NEW.policy_revision <> OLD.policy_revision OR NEW.amount_satang <> OLD.amount_satang
  OR NEW.method <> OLD.method OR NEW.idempotency_key <> OLD.idempotency_key
  OR NEW.request_hash <> OLD.request_hash OR NEW.transaction_reference IS NOT OLD.transaction_reference
  OR NEW.submitted_by <> OLD.submitted_by OR NEW.created_at <> OLD.created_at
  OR NEW.is_synthetic <> OLD.is_synthetic
BEGIN
  SELECT RAISE(ABORT, 'immutable_private_event_deposit_identity');
END;

CREATE TRIGGER private_event_deposit_transition_guard
BEFORE UPDATE ON private_event_deposits
WHEN NEW.revision <> OLD.revision + 1 OR NOT (
  (OLD.status = 'pending' AND NEW.status = 'verified_held'
    AND NEW.received_amount_satang IS NOT NULL AND NEW.received_amount_satang - NEW.change_satang = NEW.amount_satang
    AND NEW.received_service_day_id IS NOT NULL AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL
    AND NEW.applied_by IS NULL AND NEW.applied_payment_id IS NULL AND NEW.applied_at IS NULL
    AND NEW.rejection_reason IS NULL AND NEW.owner_review_reason IS NULL
    AND EXISTS (SELECT 1 FROM service_days day WHERE day.id = NEW.received_service_day_id
      AND day.is_synthetic = 1 AND day.status = 'open')
    AND ((NEW.method = 'cash' AND NEW.change_satang = NEW.received_amount_satang - NEW.amount_satang)
      OR (NEW.method = 'bank_transfer' AND NEW.received_amount_satang = NEW.amount_satang AND NEW.change_satang = 0)))
  OR (OLD.status = 'pending' AND NEW.status = 'rejected'
    AND NEW.received_amount_satang IS NULL AND NEW.change_satang = 0
    AND NEW.received_service_day_id IS NULL AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL
    AND NEW.rejection_reason IS NOT NULL AND NEW.applied_payment_id IS NULL AND NEW.applied_at IS NULL
    AND NEW.owner_review_reason IS NULL)
  OR (OLD.status = 'verified_held' AND NEW.status = 'applied'
    AND NEW.received_amount_satang = OLD.received_amount_satang AND NEW.change_satang = OLD.change_satang
    AND NEW.received_service_day_id = OLD.received_service_day_id
    AND NEW.verified_by = OLD.verified_by AND NEW.verified_at = OLD.verified_at
    AND NEW.applied_by IS NOT NULL AND NEW.applied_payment_id IS NOT NULL AND NEW.applied_at IS NOT NULL
    AND NEW.rejection_reason IS NULL AND NEW.owner_review_reason IS NULL)
  OR (OLD.status = 'verified_held' AND NEW.status = 'owner_review'
    AND NEW.received_amount_satang = OLD.received_amount_satang AND NEW.change_satang = OLD.change_satang
    AND NEW.received_service_day_id = OLD.received_service_day_id
    AND NEW.verified_by = OLD.verified_by AND NEW.verified_at = OLD.verified_at
    AND NEW.applied_by IS NULL AND NEW.applied_payment_id IS NULL AND NEW.applied_at IS NULL
    AND NEW.rejection_reason IS NULL
    AND EXISTS (SELECT 1 FROM private_events event JOIN reservation_requests request ON request.id = event.reservation_id
      WHERE event.id = OLD.private_event_id AND event.status = 'cancelled'
        AND NEW.owner_review_reason = CASE WHEN request.status = 'no_show' THEN 'event_no_show' ELSE 'event_cancelled' END))
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_private_event_deposit_transition');
END;

CREATE TRIGGER private_event_deposit_apply_guard
BEFORE UPDATE OF status ON private_event_deposits
WHEN NEW.status = 'applied' AND NOT EXISTS (
  SELECT 1 FROM bill_payments payment
  JOIN bills bill ON bill.id = payment.bill_id
  JOIN private_events event ON event.id = NEW.private_event_id
  JOIN bill_payment_allocations allocation ON allocation.payment_id = payment.id
  JOIN bill_portions portion ON portion.id = allocation.portion_id
  WHERE payment.id = NEW.applied_payment_id AND payment.private_event_deposit_id = NEW.id
    AND payment.status = 'verified' AND payment.verified_by = NEW.applied_by
    AND bill.session_id = event.dining_session_id
    AND portion.private_event_id = NEW.private_event_id
    AND allocation.amount_satang = NEW.amount_satang AND allocation.tip_satang = 0
)
BEGIN
  SELECT RAISE(ABORT, 'private_event_deposit_requires_final_event_bill_allocation');
END;

CREATE TRIGGER private_event_deposit_audit_insert
AFTER INSERT ON private_event_deposits
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  VALUES ('event-deposit-submitted-' || NEW.id, NEW.submitted_by, 'private_event.deposit.submitted',
    'private_event_deposit', NEW.id, 'private-event-deposit', NEW.created_at,
    json_object('privateEventId', NEW.private_event_id, 'amountSatang', NEW.amount_satang,
      'method', NEW.method, 'policyRevision', NEW.policy_revision));
END;

CREATE TRIGGER private_event_deposit_audit_transition
AFTER UPDATE OF status ON private_event_deposits
WHEN OLD.status <> NEW.status
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  VALUES ('event-deposit-' || NEW.status || '-' || NEW.id,
    CASE WHEN NEW.status IN ('verified_held', 'rejected') THEN NEW.verified_by ELSE NEW.applied_by END,
    CASE NEW.status WHEN 'verified_held' THEN 'private_event.deposit.verified'
      WHEN 'applied' THEN 'private_event.deposit.applied'
      WHEN 'owner_review' THEN 'private_event.deposit.held_for_owner_review'
      ELSE 'private_event.deposit.rejected' END,
    'private_event_deposit', NEW.id, 'private-event-deposit',
    CASE WHEN NEW.status IN ('verified_held', 'rejected') THEN NEW.verified_at
      WHEN NEW.status = 'applied' THEN NEW.applied_at ELSE NEW.updated_at END,
    json_object('privateEventId', NEW.private_event_id, 'amountSatang', NEW.amount_satang,
      'method', NEW.method, 'policyRevision', NEW.policy_revision,
      'paymentId', NEW.applied_payment_id, 'serviceDayId', NEW.received_service_day_id));
END;

CREATE TRIGGER private_event_deposit_cancel_hold
AFTER UPDATE OF status ON private_events
WHEN OLD.status <> 'cancelled' AND NEW.status = 'cancelled'
BEGIN
  UPDATE private_event_deposits SET status = 'owner_review', revision = revision + 1,
    owner_review_reason = CASE WHEN EXISTS (SELECT 1 FROM reservation_requests request
      WHERE request.id = NEW.reservation_id AND request.status = 'no_show') THEN 'event_no_show' ELSE 'event_cancelled' END,
    updated_at = NEW.updated_at
  WHERE private_event_id = NEW.id AND status = 'verified_held';
END;

CREATE TRIGGER bill_portion_event_insert_guard
BEFORE INSERT ON bill_portions
WHEN NEW.private_event_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM bill_portion_sets set_row
  JOIN bills bill ON bill.id = set_row.bill_id
  JOIN private_events event ON event.id = NEW.private_event_id
  WHERE set_row.id = NEW.portion_set_id AND bill.session_id = event.dining_session_id
    AND event.status = 'arrived' AND event.preorder_status = 'converted'
)
BEGIN
  SELECT RAISE(ABORT, 'private_event_portion_requires_converted_preorder_for_session');
END;

CREATE TRIGGER bill_portion_event_immutable
BEFORE UPDATE OF private_event_id ON bill_portions
WHEN NEW.private_event_id IS NOT OLD.private_event_id
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_portion_event_link');
END;

CREATE TRIGGER bill_portion_line_event_guard
BEFORE INSERT ON bill_portion_lines
WHEN (SELECT private_event_id FROM bill_portions WHERE id = NEW.portion_id) IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM bill_portions portion
    JOIN bill_portion_sets set_row ON set_row.id = portion.portion_set_id
    JOIN bill_lines line ON line.source_order_item_id = NEW.source_order_item_id AND line.bill_id = set_row.bill_id
    JOIN order_items item ON item.id = line.source_order_item_id
    JOIN orders order_row ON order_row.id = item.order_id
    WHERE portion.id = NEW.portion_id AND portion.private_event_id = order_row.private_event_id
  )
BEGIN
  SELECT RAISE(ABORT, 'private_event_portion_contains_non_event_item');
END;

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
          WHERE allocation.portion_id = portion.id), 0) + COALESCE((SELECT SUM(refund.amount_satang)
          FROM bill_refunds refund WHERE refund.portion_id = portion.id), 0) >= deposit.amount_satang)
)
BEGIN
  SELECT RAISE(ABORT, 'event_deposit_payment_requires_verified_hold_and_final_bill');
END;

CREATE TRIGGER bill_payment_event_deposit_identity
BEFORE UPDATE OF private_event_deposit_id ON bill_payments
WHEN NEW.private_event_deposit_id IS NOT OLD.private_event_deposit_id
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_payment_event_deposit_link');
END;

CREATE TRIGGER bill_payment_event_deposit_verify_guard
BEFORE UPDATE OF status, received_amount_satang, change_satang, verified_by, verified_at ON bill_payments
WHEN OLD.private_event_deposit_id IS NOT NULL AND NEW.status = 'verified' AND NOT EXISTS (
  SELECT 1 FROM private_event_deposits deposit JOIN users verifier ON verifier.id = NEW.verified_by
  WHERE deposit.id = OLD.private_event_deposit_id AND deposit.status = 'verified_held'
    AND verifier.role = 'manager' AND NEW.received_amount_satang = deposit.received_amount_satang
    AND NEW.change_satang = deposit.change_satang AND NEW.claimed_amount_satang = deposit.amount_satang
)
BEGIN
  SELECT RAISE(ABORT, 'event_deposit_payment_requires_manager_and_verified_tender');
END;

CREATE TRIGGER bill_payment_event_deposit_reject_guard
BEFORE UPDATE OF status ON bill_payments
WHEN OLD.private_event_deposit_id IS NOT NULL AND NEW.status = 'rejected'
BEGIN
  SELECT RAISE(ABORT, 'event_deposit_application_cannot_be_rejected');
END;

CREATE TRIGGER bill_payment_event_deposit_reference_guard
BEFORE INSERT ON bill_payments
WHEN NEW.transaction_reference IS NOT NULL AND EXISTS (
  SELECT 1 FROM private_event_deposits deposit
  WHERE deposit.transaction_reference = NEW.transaction_reference
    AND deposit.status <> 'rejected'
    AND deposit.id IS NOT NEW.private_event_deposit_id
)
BEGIN
  SELECT RAISE(ABORT, 'duplicate_event_deposit_transaction_reference');
END;

CREATE TRIGGER private_event_deposit_payment_reference_guard
BEFORE INSERT ON private_event_deposits
WHEN NEW.transaction_reference IS NOT NULL AND EXISTS (
  SELECT 1 FROM bill_payments payment WHERE payment.transaction_reference = NEW.transaction_reference
)
BEGIN
  SELECT RAISE(ABORT, 'duplicate_bill_payment_transaction_reference');
END;

CREATE TRIGGER bill_payment_event_deposit_allocation_guard
BEFORE INSERT ON bill_payment_allocations
WHEN EXISTS (SELECT 1 FROM bill_payments payment WHERE payment.id = NEW.payment_id
    AND payment.private_event_deposit_id IS NOT NULL)
  AND NOT EXISTS (
    SELECT 1 FROM bill_payments payment
    JOIN private_event_deposits deposit ON deposit.id = payment.private_event_deposit_id
    JOIN bill_portions portion ON portion.id = NEW.portion_id
    WHERE payment.id = NEW.payment_id AND payment.status = 'verified'
      AND deposit.status = 'verified_held' AND portion.private_event_id = deposit.private_event_id
      AND NEW.amount_satang = deposit.amount_satang AND NEW.tip_satang = 0
      AND payment.received_amount_satang - payment.change_satang = deposit.amount_satang
  )
BEGIN
  SELECT RAISE(ABORT, 'event_deposit_must_be_allocated_once_to_its_final_event_portion');
END;

CREATE TRIGGER private_event_deposit_mark_applied
AFTER INSERT ON bill_payment_allocations
WHEN (SELECT private_event_deposit_id FROM bill_payments WHERE id = NEW.payment_id) IS NOT NULL
BEGIN
  UPDATE private_event_deposits SET status = 'applied', revision = revision + 1,
    applied_payment_id = NEW.payment_id,
    applied_by = (SELECT verified_by FROM bill_payments WHERE id = NEW.payment_id),
    applied_at = NEW.created_at, updated_at = NEW.created_at
  WHERE id = (SELECT private_event_deposit_id FROM bill_payments WHERE id = NEW.payment_id)
    AND status = 'verified_held';
END;

DROP TRIGGER service_day_recovery_insert_guard;
CREATE TRIGGER service_day_recovery_insert_guard
BEFORE INSERT ON service_day_recoveries
WHEN NOT EXISTS (
  SELECT 1 FROM service_days day
  JOIN service_day_attributions attribution ON attribution.service_day_id = day.id
    AND attribution.event_type = 'payment.verified'
  JOIN bill_payments payment ON payment.id = attribution.entity_id
  JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
  WHERE day.id = NEW.service_day_id AND day.is_synthetic = 1 AND day.status = 'open'
    AND payment.id = NEW.payment_id AND payment.status = 'verified' AND payment.private_event_deposit_id IS NULL
    AND NEW.original_occurred_at >= day.opened_at AND NEW.original_occurred_at <= payment.verified_at
)
BEGIN
  SELECT RAISE(ABORT, 'service_day_recovery_payment_or_time_conflict');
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
      AND payment.private_event_deposit_id IS NULL
    UNION ALL
    SELECT deposit.id FROM private_event_deposits deposit
    WHERE deposit.received_service_day_id = NEW.service_day_id AND deposit.method = NEW.method
      AND deposit.status IN ('verified_held', 'owner_review', 'applied')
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
      AND payment.status = 'verified' AND payment.method = NEW.method
      AND payment.private_event_deposit_id IS NULL), 0)
  + COALESCE((SELECT SUM(deposit.received_amount_satang - deposit.change_satang)
    FROM private_event_deposits deposit
    WHERE deposit.received_service_day_id = NEW.service_day_id AND deposit.method = NEW.method
      AND deposit.status IN ('verified_held', 'owner_review', 'applied')), 0)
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
          AND payment.status = 'verified' AND payment.private_event_deposit_id IS NULL
        UNION ALL
        SELECT deposit.method, deposit.received_amount_satang - deposit.change_satang
        FROM private_event_deposits deposit
        WHERE deposit.received_service_day_id = OLD.id
          AND deposit.status IN ('verified_held', 'owner_review', 'applied')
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
