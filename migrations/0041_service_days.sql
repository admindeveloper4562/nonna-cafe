CREATE TABLE service_days (
  id TEXT PRIMARY KEY,
  business_date TEXT NOT NULL UNIQUE CHECK (length(business_date) = 10),
  status TEXT NOT NULL CHECK (status IN ('open', 'closing', 'closed')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic = 1),
  opened_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_at TEXT NOT NULL,
  closing_started_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  closing_started_at TEXT,
  closed_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  closed_at TEXT,
  last_operation_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (status = 'open' AND closing_started_by IS NULL AND closing_started_at IS NULL AND closed_by IS NULL AND closed_at IS NULL)
    OR (status = 'closing' AND closing_started_by IS NOT NULL AND closing_started_at IS NOT NULL AND closed_by IS NULL AND closed_at IS NULL)
    OR (status = 'closed' AND closing_started_by IS NOT NULL AND closing_started_at IS NOT NULL AND closed_by IS NOT NULL AND closed_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX service_days_one_open ON service_days (is_synthetic) WHERE status IN ('open', 'closing');
CREATE INDEX service_days_status_date ON service_days (status, business_date DESC);

CREATE TABLE service_day_attributions (
  id TEXT PRIMARY KEY,
  service_day_id TEXT NOT NULL REFERENCES service_days(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'dining_session.opened', 'dining_session.closed', 'order.submitted', 'bill.requested',
    'bill.settled', 'payment.submitted', 'payment.verified', 'payment.rejected'
  )),
  entity_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic = 1),
  UNIQUE (event_type, entity_id)
);

CREATE INDEX service_day_attributions_day_time ON service_day_attributions (service_day_id, occurred_at);

CREATE TRIGGER service_day_insert_guard
BEFORE INSERT ON service_days
WHEN NEW.status <> 'open' OR NEW.revision <> 1 OR NEW.is_synthetic <> 1
  OR NEW.closing_started_by IS NOT NULL OR NEW.closing_started_at IS NOT NULL
  OR NEW.closed_by IS NOT NULL OR NEW.closed_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'invalid_service_day_open');
END;

CREATE TRIGGER service_day_identity_guard
BEFORE UPDATE OF id, business_date, is_synthetic, opened_by, opened_at, created_at ON service_days
WHEN NEW.id <> OLD.id OR NEW.business_date <> OLD.business_date OR NEW.is_synthetic <> OLD.is_synthetic
  OR NEW.opened_by <> OLD.opened_by OR NEW.opened_at <> OLD.opened_at OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_day_identity');
END;

CREATE TRIGGER service_day_transition_guard
BEFORE UPDATE ON service_days
WHEN NEW.revision <> OLD.revision + 1 OR NEW.last_operation_id = OLD.last_operation_id
  OR NOT (
    (OLD.status = 'open' AND NEW.status = 'closing'
      AND NEW.closing_started_by IS NOT NULL AND NEW.closing_started_at IS NOT NULL
      AND NEW.closed_by IS NULL AND NEW.closed_at IS NULL)
    OR (OLD.status = 'closing' AND NEW.status = 'closed'
      AND NEW.closing_started_by = OLD.closing_started_by AND NEW.closing_started_at = OLD.closing_started_at
      AND NEW.closed_by IS NOT NULL AND NEW.closed_at IS NOT NULL)
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_service_day_transition');
END;

CREATE TRIGGER service_day_close_blockers_guard
BEFORE UPDATE OF status ON service_days
WHEN OLD.status = 'closing' AND NEW.status = 'closed' AND (
  EXISTS (SELECT 1 FROM dining_sessions WHERE is_synthetic = 1 AND status = 'active')
  OR EXISTS (SELECT 1 FROM bills WHERE is_synthetic = 1 AND status <> 'settled')
  OR EXISTS (SELECT 1 FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
    WHERE bill.is_synthetic = 1 AND payment.status = 'pending')
)
BEGIN
  SELECT RAISE(ABORT, 'service_day_has_unresolved_operations');
END;

CREATE TRIGGER service_day_attribute_session_open
AFTER INSERT ON dining_sessions
WHEN NEW.is_synthetic = 1
BEGIN
  INSERT OR IGNORE INTO service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
  SELECT 'service-day-session-open-' || NEW.id, id, 'dining_session.opened', NEW.id, NEW.opened_at, 1
  FROM service_days WHERE is_synthetic = 1 AND status = 'open';
END;

CREATE TRIGGER service_day_attribute_session_close
AFTER UPDATE OF status ON dining_sessions
WHEN OLD.status = 'active' AND NEW.status = 'closed' AND NEW.is_synthetic = 1
BEGIN
  INSERT OR IGNORE INTO service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
  SELECT 'service-day-session-close-' || NEW.id, id, 'dining_session.closed', NEW.id, NEW.closed_at, 1
  FROM service_days WHERE is_synthetic = 1 AND status = 'open';
END;

CREATE TRIGGER service_day_attribute_order
AFTER INSERT ON orders
WHEN NEW.is_synthetic = 1
BEGIN
  INSERT OR IGNORE INTO service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
  SELECT 'service-day-order-' || NEW.id, id, 'order.submitted', NEW.id, NEW.created_at, 1
  FROM service_days WHERE is_synthetic = 1 AND status = 'open';
END;

CREATE TRIGGER service_day_attribute_bill
AFTER INSERT ON bills
WHEN NEW.is_synthetic = 1
BEGIN
  INSERT OR IGNORE INTO service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
  SELECT 'service-day-bill-' || NEW.id, id, 'bill.requested', NEW.id, NEW.requested_at, 1
  FROM service_days WHERE is_synthetic = 1 AND status = 'open';
END;

CREATE TRIGGER service_day_attribute_bill_settled
AFTER UPDATE OF status ON bills
WHEN OLD.status <> 'settled' AND NEW.status = 'settled' AND NEW.is_synthetic = 1
BEGIN
  INSERT OR IGNORE INTO service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
  SELECT 'service-day-bill-settled-' || NEW.id, id, 'bill.settled', NEW.id, NEW.updated_at, 1
  FROM service_days WHERE is_synthetic = 1 AND status = 'open';
END;

CREATE TRIGGER service_day_attribute_payment_submit
AFTER INSERT ON bill_payments
WHEN NEW.status = 'pending'
BEGIN
  INSERT OR IGNORE INTO service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
  SELECT 'service-day-payment-submitted-' || NEW.id, day.id, 'payment.submitted', NEW.id, NEW.created_at, 1
  FROM service_days day JOIN bills bill ON bill.is_synthetic = 1 AND bill.id = NEW.bill_id
  WHERE day.is_synthetic = 1 AND day.status = 'open';
END;

CREATE TRIGGER service_day_attribute_payment_resolution
AFTER UPDATE OF status ON bill_payments
WHEN OLD.status = 'pending' AND NEW.status IN ('verified', 'rejected')
BEGIN
  INSERT OR IGNORE INTO service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at, is_synthetic)
  SELECT 'service-day-payment-' || NEW.status || '-' || NEW.id, day.id,
    'payment.' || NEW.status, NEW.id, NEW.verified_at, 1
  FROM service_days day JOIN bills bill ON bill.is_synthetic = 1 AND bill.id = NEW.bill_id
  WHERE day.is_synthetic = 1 AND day.status = 'open';
END;

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'service-days:manage');
