ALTER TABLE dining_sessions
  ADD COLUMN source TEXT NOT NULL DEFAULT 'dining'
  CHECK (source IN ('dining', 'paper_recovery'));

DROP TRIGGER dining_session_identity_guard;
CREATE TRIGGER dining_session_identity_guard
BEFORE UPDATE OF id, is_synthetic, opened_by, opened_at, source ON dining_sessions
WHEN NEW.id <> OLD.id OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.opened_by <> OLD.opened_by
  OR NEW.opened_at <> OLD.opened_at OR NEW.source <> OLD.source
BEGIN
  SELECT RAISE(ABORT, 'immutable_dining_session_identity');
END;

CREATE TABLE service_day_paper_recovery_intents (
  id TEXT PRIMARY KEY,
  service_day_id TEXT NOT NULL REFERENCES service_days(id) ON DELETE RESTRICT,
  session_id TEXT NOT NULL UNIQUE REFERENCES dining_sessions(id) ON DELETE RESTRICT,
  paper_reference TEXT NOT NULL CHECK (length(paper_reference) BETWEEN 3 AND 80
    AND paper_reference GLOB '[A-Za-z0-9]*'
    AND paper_reference NOT GLOB '*[^A-Za-z0-9._/-]*'),
  total_satang INTEGER NOT NULL CHECK (total_satang BETWEEN 1 AND 9007199254740991),
  original_occurred_at TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  recorded_at TEXT NOT NULL,
  UNIQUE (service_day_id, paper_reference COLLATE NOCASE)
);

CREATE TRIGGER service_day_paper_recovery_intent_insert_guard
BEFORE INSERT ON service_day_paper_recovery_intents
WHEN NOT EXISTS (
  SELECT 1 FROM service_days day JOIN dining_sessions session ON session.id = NEW.session_id
  WHERE day.id = NEW.service_day_id AND day.is_synthetic = 1 AND day.status = 'open'
    AND NEW.original_occurred_at >= day.opened_at AND NEW.original_occurred_at <= NEW.recorded_at
    AND session.is_synthetic = 1 AND session.source = 'paper_recovery' AND session.status = 'closed'
    AND session.opened_by = NEW.actor_id AND session.closed_by = NEW.actor_id
    AND session.opened_at = NEW.original_occurred_at AND session.closed_at = NEW.recorded_at
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_paper_recovery_intent');
END;

CREATE TRIGGER service_day_paper_recovery_intent_immutable_update
BEFORE UPDATE ON service_day_paper_recovery_intents
BEGIN
  SELECT RAISE(ABORT, 'immutable_paper_recovery_intent');
END;

CREATE TRIGGER service_day_paper_recovery_intent_delete_guard
BEFORE DELETE ON service_day_paper_recovery_intents
WHEN NOT EXISTS (
  SELECT 1 FROM service_day_recoveries recovery
  JOIN bill_payments payment ON payment.id = recovery.payment_id AND payment.status = 'verified'
  JOIN bills bill ON bill.id = payment.bill_id AND bill.session_id = OLD.session_id
  WHERE recovery.service_day_id = OLD.service_day_id AND recovery.paper_reference = OLD.paper_reference
    AND recovery.original_occurred_at = OLD.original_occurred_at
    AND recovery.actor_id = OLD.actor_id AND recovery.request_id = OLD.request_id
    AND recovery.idempotency_key = OLD.idempotency_key AND recovery.request_hash = OLD.request_hash
    AND bill.total_satang = OLD.total_satang AND bill.status = 'settled'
    AND payment.received_amount_satang - payment.change_satang = bill.total_satang
    AND EXISTS (SELECT 1 FROM bill_payment_allocations allocation
      WHERE allocation.payment_id = payment.id AND allocation.amount_satang = bill.total_satang
        AND allocation.tip_satang = 0)
)
BEGIN
  SELECT RAISE(ABORT, 'paper_recovery_intent_requires_committed_bill_payment');
END;

DROP TRIGGER bill_insert_guard;
CREATE TRIGGER bill_insert_guard
BEFORE INSERT ON bills
WHEN NEW.status <> 'outstanding' OR NEW.revision <> 1 OR NEW.portion_revision <> 1
  OR NEW.discount_satang <> 0 OR NEW.total_satang <> NEW.subtotal_satang
  OR NOT EXISTS (
    SELECT 1 FROM dining_sessions session
    WHERE session.id = NEW.session_id AND session.is_synthetic = 1
      AND (
        (session.source = 'dining' AND session.status = 'active'
          AND EXISTS (SELECT 1 FROM table_allocations allocation
            WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
              AND allocation.operation_id = session.last_operation_id)
          AND NOT EXISTS (SELECT 1 FROM table_allocations allocation
            JOIN dining_tables table_row ON table_row.id = allocation.table_id
            WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
              AND allocation.operation_id = session.last_operation_id AND table_row.operational_status <> 'occupied')
          AND NEW.subtotal_satang = COALESCE((SELECT SUM(item.line_total_satang)
            FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
            WHERE order_row.session_id = session.id AND order_row.is_synthetic = 1
              AND order_row.status NOT IN ('rejected', 'cancelled')
              AND item.is_synthetic = 1 AND item.status NOT IN ('rejected', 'cancelled', 'corrected')), -1)
          AND EXISTS (SELECT 1 FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
            WHERE order_row.session_id = session.id AND order_row.is_synthetic = 1
              AND order_row.status NOT IN ('rejected', 'cancelled')
              AND item.is_synthetic = 1 AND item.status NOT IN ('rejected', 'cancelled', 'corrected')))
        OR (session.source = 'paper_recovery' AND session.status = 'closed'
          AND EXISTS (SELECT 1 FROM service_day_paper_recovery_intents intent
            JOIN service_days day ON day.id = intent.service_day_id AND day.status = 'open' AND day.is_synthetic = 1
            WHERE intent.session_id = session.id AND intent.total_satang = NEW.total_satang
              AND intent.actor_id = NEW.requested_by AND intent.request_id = NEW.request_id
              AND intent.original_occurred_at = NEW.requested_at AND intent.recorded_at = NEW.created_at
              AND session.opened_by = intent.actor_id AND session.closed_by = intent.actor_id
              AND session.opened_at = intent.original_occurred_at AND session.closed_at = intent.recorded_at))
      )
  )
BEGIN
  SELECT RAISE(ABORT, 'bill_session_not_billable');
END;

DROP TRIGGER service_day_attribute_session_open;
CREATE TRIGGER service_day_attribute_session_open
AFTER INSERT ON dining_sessions
WHEN NEW.is_synthetic = 1 AND NEW.source = 'dining'
BEGIN
  INSERT OR IGNORE INTO service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
  SELECT 'service-day-session-open-' || NEW.id, id, 'dining_session.opened', NEW.id, NEW.opened_at, 1
  FROM service_days WHERE is_synthetic = 1 AND status = 'open';
END;

DROP TRIGGER service_day_attribute_session_close;
CREATE TRIGGER service_day_attribute_session_close
AFTER UPDATE OF status ON dining_sessions
WHEN OLD.status = 'active' AND NEW.status = 'closed' AND NEW.is_synthetic = 1 AND NEW.source = 'dining'
BEGIN
  INSERT OR IGNORE INTO service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
  SELECT 'service-day-session-close-' || NEW.id, id, 'dining_session.closed', NEW.id, NEW.closed_at, 1
  FROM service_days WHERE is_synthetic = 1 AND status = 'open';
END;
