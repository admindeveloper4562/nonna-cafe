CREATE TABLE bill_reference_sequences (
  business_date TEXT PRIMARY KEY CHECK (length(business_date) = 10),
  last_number INTEGER NOT NULL CHECK (last_number > 0)
);

CREATE TABLE bills (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE REFERENCES dining_sessions(id) ON DELETE RESTRICT,
  bill_reference TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'outstanding' CHECK (status IN ('outstanding', 'partially_paid', 'settled')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  portion_revision INTEGER NOT NULL DEFAULT 1 CHECK (portion_revision > 0),
  subtotal_satang INTEGER NOT NULL CHECK (subtotal_satang BETWEEN 0 AND 9007199254740991),
  discount_satang INTEGER NOT NULL DEFAULT 0 CHECK (discount_satang BETWEEN 0 AND 9007199254740991),
  total_satang INTEGER NOT NULL CHECK (total_satang BETWEEN 0 AND 9007199254740991),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic = 1),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  requested_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (total_satang = subtotal_satang - discount_satang)
);

CREATE INDEX bills_status_time ON bills (status, requested_at DESC);

CREATE TABLE bill_lines (
  source_order_item_id TEXT PRIMARY KEY REFERENCES order_items(id) ON DELETE RESTRICT,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  item_name_snapshot TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en')),
  preparation_station TEXT NOT NULL CHECK (preparation_station IN ('food', 'beverage')),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  unit_price_satang INTEGER NOT NULL CHECK (unit_price_satang BETWEEN 0 AND 9007199254740991),
  total_satang INTEGER NOT NULL CHECK (total_satang = unit_price_satang * quantity),
  special_instructions TEXT NOT NULL,
  takeaway INTEGER NOT NULL CHECK (takeaway IN (0, 1)),
  source_status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX bill_lines_bill ON bill_lines (bill_id, source_order_item_id);

CREATE TABLE bill_portion_sets (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  mode TEXT NOT NULL CHECK (mode IN ('single', 'equal', 'custom', 'items')),
  base_bill_revision INTEGER NOT NULL CHECK (base_bill_revision > 0),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  UNIQUE (bill_id, revision)
);

CREATE TABLE bill_portions (
  id TEXT PRIMARY KEY,
  portion_set_id TEXT NOT NULL REFERENCES bill_portion_sets(id) ON DELETE RESTRICT,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 20),
  amount_satang INTEGER NOT NULL CHECK (amount_satang BETWEEN 0 AND 9007199254740991),
  label TEXT CHECK (label IS NULL OR length(label) <= 80),
  UNIQUE (portion_set_id, position)
);

CREATE INDEX bill_portions_set ON bill_portions (portion_set_id, position);

CREATE TABLE bill_portion_lines (
  id TEXT PRIMARY KEY,
  portion_id TEXT NOT NULL REFERENCES bill_portions(id) ON DELETE RESTRICT,
  source_order_item_id TEXT NOT NULL REFERENCES bill_lines(source_order_item_id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  amount_satang INTEGER NOT NULL CHECK (amount_satang BETWEEN 0 AND 9007199254740991),
  UNIQUE (portion_id, source_order_item_id)
);

CREATE TABLE bill_tips (
  bill_id TEXT PRIMARY KEY REFERENCES bills(id) ON DELETE RESTRICT,
  amount_satang INTEGER NOT NULL DEFAULT 0 CHECK (amount_satang BETWEEN 0 AND 9007199254740991),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  bill_revision INTEGER NOT NULL DEFAULT 1 CHECK (bill_revision > 0),
  updated_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_at TEXT NOT NULL
);

CREATE TABLE bill_payments (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  method TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  transaction_reference TEXT CHECK (transaction_reference IS NULL OR length(transaction_reference) BETWEEN 1 AND 120),
  claimed_amount_satang INTEGER NOT NULL CHECK (claimed_amount_satang BETWEEN 1 AND 9007199254740991),
  received_amount_satang INTEGER CHECK (received_amount_satang IS NULL OR received_amount_satang BETWEEN 0 AND 9007199254740991),
  change_satang INTEGER NOT NULL DEFAULT 0 CHECK (change_satang BETWEEN 0 AND 9007199254740991),
  submitted_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  verified_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  rejection_reason TEXT CHECK (rejection_reason IS NULL OR length(rejection_reason) BETWEEN 1 AND 300),
  created_at TEXT NOT NULL,
  verified_at TEXT,
  UNIQUE (bill_id, idempotency_key),
  CHECK ((method = 'cash' AND transaction_reference IS NULL) OR method = 'bank_transfer'),
  CHECK ((status = 'pending' AND received_amount_satang IS NULL AND verified_by IS NULL AND verified_at IS NULL AND rejection_reason IS NULL)
      OR (status = 'verified' AND received_amount_satang IS NOT NULL AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND rejection_reason IS NULL)
      OR (status = 'rejected' AND received_amount_satang IS NULL AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND rejection_reason IS NOT NULL))
);

CREATE UNIQUE INDEX bill_payment_reference_unique ON bill_payments (transaction_reference)
  WHERE method = 'bank_transfer' AND transaction_reference IS NOT NULL;
CREATE INDEX bill_payments_bill_time ON bill_payments (bill_id, created_at DESC);

CREATE TABLE bill_payment_allocations (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES bill_payments(id) ON DELETE RESTRICT,
  portion_id TEXT NOT NULL REFERENCES bill_portions(id) ON DELETE RESTRICT,
  amount_satang INTEGER NOT NULL CHECK (amount_satang BETWEEN 0 AND 9007199254740991),
  tip_satang INTEGER NOT NULL DEFAULT 0 CHECK (tip_satang BETWEEN 0 AND 9007199254740991),
  created_at TEXT NOT NULL,
  UNIQUE (payment_id, portion_id),
  CHECK (amount_satang + tip_satang > 0)
);

CREATE INDEX bill_allocations_portion ON bill_payment_allocations (portion_id, created_at);

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'billing:read'), ('manager', 'billing:request'), ('manager', 'billing:write'),
  ('manager', 'payments:submit'), ('manager', 'payments:verify');

CREATE TRIGGER bill_insert_guard
BEFORE INSERT ON bills
WHEN NEW.status <> 'outstanding' OR NEW.revision <> 1 OR NEW.portion_revision <> 1
  OR NEW.discount_satang <> 0 OR NEW.total_satang <> NEW.subtotal_satang
  OR NOT EXISTS (SELECT 1 FROM dining_sessions session WHERE session.id = NEW.session_id
    AND session.status = 'active' AND session.is_synthetic = 1)
  OR NOT EXISTS (SELECT 1 FROM table_allocations allocation WHERE allocation.session_id = NEW.session_id
    AND allocation.released_at IS NULL AND allocation.operation_id = (SELECT last_operation_id FROM dining_sessions WHERE id = NEW.session_id))
  OR EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
    WHERE allocation.session_id = NEW.session_id AND allocation.released_at IS NULL
      AND allocation.operation_id = (SELECT last_operation_id FROM dining_sessions WHERE id = NEW.session_id)
      AND table_row.operational_status <> 'occupied')
  OR NEW.subtotal_satang <> COALESCE((SELECT SUM(item.line_total_satang)
    FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
    WHERE order_row.session_id = NEW.session_id AND order_row.is_synthetic = 1
      AND order_row.status NOT IN ('rejected', 'cancelled')
      AND item.is_synthetic = 1 AND item.status NOT IN ('rejected', 'cancelled', 'corrected')), -1)
  OR NOT EXISTS (SELECT 1 FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
    WHERE order_row.session_id = NEW.session_id AND order_row.is_synthetic = 1
      AND order_row.status NOT IN ('rejected', 'cancelled')
      AND item.is_synthetic = 1 AND item.status NOT IN ('rejected', 'cancelled', 'corrected'))
BEGIN
  SELECT RAISE(ABORT, 'bill_session_not_billable');
END;

CREATE TRIGGER bill_create_snapshot
AFTER INSERT ON bills
BEGIN
  INSERT INTO bill_lines (source_order_item_id, bill_id, item_name_snapshot, locale, preparation_station,
    quantity, unit_price_satang, total_satang, special_instructions, takeaway, source_status, created_at)
  SELECT item.id, NEW.id, item.item_name_snapshot, item.locale, item.preparation_station,
    item.quantity, item.unit_price_satang, item.line_total_satang, item.special_instructions, item.takeaway, item.status, NEW.created_at
  FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
  WHERE order_row.session_id = NEW.session_id AND order_row.is_synthetic = 1
    AND order_row.status NOT IN ('rejected', 'cancelled')
    AND item.is_synthetic = 1 AND item.status NOT IN ('rejected', 'cancelled', 'corrected');

  INSERT INTO bill_portion_sets (id, bill_id, revision, mode, base_bill_revision, created_by, created_at)
    VALUES ('portion-set-' || NEW.id, NEW.id, 1, 'single', 1, NEW.requested_by, NEW.created_at);
  INSERT INTO bill_portions (id, portion_set_id, position, amount_satang, label)
    VALUES ('portion-' || NEW.id, 'portion-set-' || NEW.id, 1, NEW.total_satang, NULL);
  INSERT INTO bill_tips (bill_id, amount_satang, revision, bill_revision, updated_by, updated_at)
    VALUES (NEW.id, 0, 1, 1, NEW.requested_by, NEW.created_at);

  UPDATE dining_tables SET operational_status = 'paying', revision = revision + 1, updated_at = NEW.updated_at
  WHERE id IN (SELECT allocation.table_id FROM table_allocations allocation
    JOIN dining_sessions session ON session.id = allocation.session_id
    WHERE allocation.session_id = NEW.session_id AND allocation.released_at IS NULL
      AND allocation.operation_id = session.last_operation_id)
    AND operational_status = 'occupied';

  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES ('bill-request-' || NEW.id, NEW.requested_by, 'billing.bill.requested', 'bill', NEW.id,
      NEW.request_id, NEW.requested_at, json_object('reference', NEW.bill_reference, 'totalSatang', NEW.total_satang));
END;

CREATE TRIGGER bill_identity_guard
BEFORE UPDATE OF id, session_id, bill_reference, subtotal_satang, discount_satang, total_satang, currency,
  is_synthetic, idempotency_key, request_hash, requested_by, request_id, requested_at, created_at ON bills
WHEN NEW.id <> OLD.id OR NEW.session_id <> OLD.session_id OR NEW.bill_reference <> OLD.bill_reference
  OR NEW.subtotal_satang <> OLD.subtotal_satang OR NEW.discount_satang <> OLD.discount_satang
  OR NEW.total_satang <> OLD.total_satang OR NEW.currency <> OLD.currency OR NEW.is_synthetic <> OLD.is_synthetic
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.requested_by <> OLD.requested_by OR NEW.request_id <> OLD.request_id
  OR NEW.requested_at <> OLD.requested_at OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_snapshot');
END;

CREATE TRIGGER bill_revision_guard
BEFORE UPDATE OF status, revision, portion_revision ON bills
WHEN NEW.revision <> OLD.revision + 1
  OR NOT (
    (NEW.portion_revision = OLD.portion_revision AND (
      NEW.status = OLD.status
      OR (OLD.status = 'outstanding' AND NEW.status IN ('partially_paid', 'settled'))
      OR (OLD.status = 'partially_paid' AND NEW.status = 'settled')
    ))
    OR (NEW.portion_revision = OLD.portion_revision + 1 AND OLD.status = 'outstanding' AND NEW.status = 'outstanding'
      AND NOT EXISTS (SELECT 1 FROM bill_payments WHERE bill_id = OLD.id)
      AND (SELECT COALESCE(SUM(amount_satang), -1) FROM bill_portions
        WHERE portion_set_id = (SELECT id FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision)) = OLD.total_satang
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
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_revision_or_transition');
END;

CREATE TRIGGER bill_revision_sync_tip
AFTER UPDATE OF revision ON bills
WHEN NEW.revision <> OLD.revision
BEGIN
  UPDATE bill_tips SET bill_revision = NEW.revision WHERE bill_id = NEW.id;
END;

CREATE TRIGGER bill_portion_set_guard
BEFORE INSERT ON bill_portion_sets
WHEN NOT EXISTS (SELECT 1 FROM bills bill WHERE bill.id = NEW.bill_id AND bill.status = 'outstanding'
  AND bill.revision = NEW.base_bill_revision
  AND ((NEW.revision = 1 AND NEW.mode = 'single' AND bill.portion_revision = 1
      AND NOT EXISTS (SELECT 1 FROM bill_portion_sets existing WHERE existing.bill_id = bill.id))
    OR (NEW.revision = bill.portion_revision + 1 AND NEW.mode <> 'single'
      AND NOT EXISTS (SELECT 1 FROM bill_payments payment WHERE payment.bill_id = bill.id))))
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_portion_revision');
END;

CREATE TRIGGER bill_portion_set_immutable
BEFORE UPDATE ON bill_portion_sets
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_portion_set');
END;

CREATE TRIGGER bill_portion_insert_guard
BEFORE INSERT ON bill_portions
WHEN NOT EXISTS (SELECT 1 FROM bill_portion_sets set_row JOIN bills bill ON bill.id = set_row.bill_id
  WHERE set_row.id = NEW.portion_set_id AND set_row.base_bill_revision <= bill.revision
    AND NEW.amount_satang + COALESCE((SELECT SUM(portion.amount_satang) FROM bill_portions portion
      WHERE portion.portion_set_id = NEW.portion_set_id), 0) <= bill.total_satang)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_portion');
END;

CREATE TRIGGER bill_portion_line_guard
BEFORE INSERT ON bill_portion_lines
WHEN NOT EXISTS (SELECT 1 FROM bill_portions portion
  JOIN bill_portion_sets set_row ON set_row.id = portion.portion_set_id
  JOIN bill_lines line ON line.source_order_item_id = NEW.source_order_item_id AND line.bill_id = set_row.bill_id
  WHERE portion.id = NEW.portion_id AND NEW.amount_satang = line.unit_price_satang * NEW.quantity
    AND NEW.quantity + COALESCE((SELECT SUM(existing.quantity) FROM bill_portion_lines existing
      JOIN bill_portions existing_portion ON existing_portion.id = existing.portion_id
      WHERE existing.source_order_item_id = NEW.source_order_item_id
        AND existing_portion.portion_set_id = portion.portion_set_id), 0) <= line.quantity)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_portion_line');
END;

CREATE TRIGGER bill_portion_lines_immutable_update
BEFORE UPDATE ON bill_portion_lines
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_portion_line');
END;

CREATE TRIGGER bill_portion_lines_immutable_delete
BEFORE DELETE ON bill_portion_lines
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_portion_line');
END;

CREATE TRIGGER bill_tip_update_guard
BEFORE UPDATE OF amount_satang, revision ON bill_tips
WHEN NEW.revision <> OLD.revision + 1 OR NEW.bill_revision <> OLD.bill_revision + 1
  OR NOT EXISTS (SELECT 1 FROM bills bill WHERE bill.id = OLD.bill_id AND bill.status = 'outstanding'
    AND bill.revision = OLD.bill_revision AND NEW.bill_revision = bill.revision + 1
    AND NOT EXISTS (SELECT 1 FROM bill_payment_allocations allocation
      JOIN bill_payments payment ON payment.id = allocation.payment_id WHERE payment.bill_id = bill.id))
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_tip_revision');
END;

CREATE TRIGGER bill_tip_audit
AFTER UPDATE OF amount_satang ON bill_tips
WHEN NEW.amount_satang <> OLD.amount_satang
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  VALUES ('bill-tip-' || NEW.bill_id || '-' || NEW.revision, NEW.updated_by, 'billing.tip.changed', 'bill', NEW.bill_id,
    'billing', NEW.updated_at, json_object('fromSatang', OLD.amount_satang, 'toSatang', NEW.amount_satang));
END;

CREATE TRIGGER bill_tip_increment_bill_revision
AFTER UPDATE OF amount_satang ON bill_tips
WHEN NEW.amount_satang <> OLD.amount_satang
BEGIN
  UPDATE bills SET revision = revision + 1, updated_at = NEW.updated_at WHERE id = NEW.bill_id;
END;

CREATE TRIGGER bill_payment_insert_guard
BEFORE INSERT ON bill_payments
WHEN NOT EXISTS (SELECT 1 FROM bills bill WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1
  AND bill.status IN ('outstanding', 'partially_paid'))
BEGIN
  SELECT RAISE(ABORT, 'bill_not_payable');
END;

CREATE TRIGGER bill_payment_identity_guard
BEFORE UPDATE OF id, bill_id, method, idempotency_key, request_hash, transaction_reference,
  claimed_amount_satang, submitted_by, created_at ON bill_payments
WHEN NEW.id <> OLD.id OR NEW.bill_id <> OLD.bill_id OR NEW.method <> OLD.method
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.transaction_reference IS NOT OLD.transaction_reference
  OR NEW.claimed_amount_satang <> OLD.claimed_amount_satang OR NEW.submitted_by <> OLD.submitted_by
  OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_payment_claim');
END;

CREATE TRIGGER bill_payment_revision_guard
BEFORE UPDATE OF status, revision, received_amount_satang, change_satang, verified_by, verified_at, rejection_reason ON bill_payments
WHEN NEW.revision <> OLD.revision + 1 OR NOT (
  (OLD.status = 'pending' AND NEW.status = 'verified' AND NEW.received_amount_satang IS NOT NULL
    AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL AND NEW.rejection_reason IS NULL)
  OR (OLD.status = 'pending' AND NEW.status = 'rejected' AND NEW.received_amount_satang IS NULL
    AND NEW.verified_by IS NOT NULL AND NEW.verified_at IS NOT NULL AND NEW.rejection_reason IS NOT NULL))
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_payment_transition');
END;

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
    AND NEW.amount_satang + COALESCE((SELECT SUM(allocation.amount_satang)
      FROM bill_payment_allocations allocation JOIN bill_payments prior ON prior.id = allocation.payment_id
      WHERE allocation.portion_id = portion.id AND prior.status = 'verified'), 0) <= portion.amount_satang
    AND NEW.tip_satang + COALESCE((SELECT SUM(allocation.tip_satang)
      FROM bill_payment_allocations allocation JOIN bill_payments prior ON prior.id = allocation.payment_id
      WHERE prior.bill_id = bill.id AND prior.status = 'verified'), 0) <= tip.amount_satang
)
BEGIN
  SELECT RAISE(ABORT, 'bill_payment_allocation_exceeds_balance');
END;

CREATE TRIGGER bill_payment_allocation_update_guard
BEFORE UPDATE ON bill_payment_allocations
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_payment_allocation');
END;

CREATE TRIGGER bill_payment_allocation_delete_guard
BEFORE DELETE ON bill_payment_allocations
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_payment_allocation');
END;

CREATE TRIGGER bill_payment_allocation_update_bill
AFTER INSERT ON bill_payment_allocations
BEGIN
  UPDATE bills SET
    status = CASE
      WHEN (SELECT COALESCE(SUM(allocation.amount_satang), 0) FROM bill_payment_allocations allocation
        JOIN bill_payments payment ON payment.id = allocation.payment_id
        JOIN bill_portions portion ON portion.id = allocation.portion_id
        JOIN bill_portion_sets set_row ON set_row.id = portion.portion_set_id
        WHERE payment.bill_id = bills.id AND payment.status = 'verified' AND set_row.revision = bills.portion_revision) >= bills.total_satang
        AND (SELECT COALESCE(SUM(allocation.tip_satang), 0) FROM bill_payment_allocations allocation
          JOIN bill_payments payment ON payment.id = allocation.payment_id
          WHERE payment.bill_id = bills.id AND payment.status = 'verified') >=
          (SELECT amount_satang FROM bill_tips WHERE bill_id = bills.id) THEN 'settled'
      ELSE 'partially_paid' END,
    revision = revision + 1,
    updated_at = NEW.created_at
  WHERE id = (SELECT bill_id FROM bill_payments WHERE id = NEW.payment_id);

  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  SELECT 'payment-verified-' || payment.id, payment.verified_by, 'billing.payment.verified', 'payment', payment.id,
    'billing', NEW.created_at, json_object('amountSatang', NEW.amount_satang, 'tipSatang', NEW.tip_satang)
  FROM bill_payments payment WHERE payment.id = NEW.payment_id;
END;

CREATE TRIGGER bill_settled_tables_paid
AFTER UPDATE OF status ON bills
WHEN OLD.status <> 'settled' AND NEW.status = 'settled'
BEGIN
  UPDATE dining_tables SET operational_status = 'paid', revision = revision + 1, updated_at = NEW.updated_at
  WHERE id IN (SELECT allocation.table_id FROM table_allocations allocation
    JOIN dining_sessions session ON session.id = allocation.session_id
    WHERE allocation.session_id = NEW.session_id AND allocation.released_at IS NULL
      AND allocation.operation_id = session.last_operation_id)
    AND operational_status = 'paying';
END;

CREATE TRIGGER bill_payment_audit
AFTER UPDATE OF status ON bill_payments
WHEN OLD.status = 'pending' AND NEW.status = 'rejected'
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES ('payment-rejected-' || NEW.id, NEW.verified_by, 'billing.payment.rejected', 'payment', NEW.id,
      'billing', NEW.verified_at, json_object('reason', NEW.rejection_reason));
END;

CREATE TRIGGER bill_lines_immutable_update
BEFORE UPDATE ON bill_lines
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_line_snapshot');
END;

CREATE TRIGGER bill_lines_immutable_delete
BEFORE DELETE ON bill_lines
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_line_snapshot');
END;
