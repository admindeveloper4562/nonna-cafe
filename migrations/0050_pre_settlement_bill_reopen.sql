CREATE TABLE bill_reopen_requests (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE RESTRICT,
  bill_revision INTEGER NOT NULL CHECK (bill_revision > 0),
  session_revision INTEGER NOT NULL CHECK (session_revision > 0),
  closed_bill_revision INTEGER CHECK (closed_bill_revision IS NULL OR closed_bill_revision > bill_revision),
  status TEXT NOT NULL CHECK (status IN ('opening', 'open', 'closed')),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  closed_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  opened_at TEXT,
  closed_at TEXT,
  UNIQUE (session_id, idempotency_key),
  CHECK ((status = 'opening' AND opened_at IS NULL AND closed_at IS NULL AND closed_bill_revision IS NULL AND closed_by IS NULL)
      OR (status = 'open' AND opened_at IS NOT NULL AND closed_at IS NULL AND closed_bill_revision IS NULL AND closed_by IS NULL)
      OR (status = 'closed' AND opened_at IS NOT NULL AND closed_at IS NOT NULL
        AND closed_bill_revision IS NOT NULL AND closed_by IS NOT NULL))
);

CREATE UNIQUE INDEX bill_reopen_one_open ON bill_reopen_requests (bill_id) WHERE status IN ('opening', 'open');
CREATE INDEX bill_reopen_session_history ON bill_reopen_requests (session_id, created_at DESC);

CREATE TABLE bill_reopen_tables (
  reopen_id TEXT NOT NULL REFERENCES bill_reopen_requests(id) ON DELETE RESTRICT,
  table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE RESTRICT,
  table_revision_before INTEGER NOT NULL CHECK (table_revision_before > 0),
  PRIMARY KEY (reopen_id, table_id)
);

CREATE TABLE bill_amendments (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  reopen_id TEXT NOT NULL UNIQUE REFERENCES bill_reopen_requests(id) ON DELETE RESTRICT,
  bill_revision_before INTEGER NOT NULL CHECK (bill_revision_before > 0),
  bill_revision_after INTEGER NOT NULL CHECK (bill_revision_after = bill_revision_before + 1),
  portion_revision_before INTEGER NOT NULL CHECK (portion_revision_before > 0),
  portion_revision_after INTEGER NOT NULL CHECK (portion_revision_after = portion_revision_before + 1),
  subtotal_before_satang INTEGER NOT NULL CHECK (subtotal_before_satang BETWEEN 0 AND 9007199254740991),
  subtotal_after_satang INTEGER NOT NULL CHECK (subtotal_after_satang BETWEEN 0 AND 9007199254740991),
  total_before_satang INTEGER NOT NULL CHECK (total_before_satang BETWEEN 0 AND 9007199254740991),
  total_after_satang INTEGER NOT NULL CHECK (total_after_satang BETWEEN 0 AND 9007199254740991),
  line_count_before INTEGER NOT NULL CHECK (line_count_before BETWEEN 0 AND 200),
  item_count INTEGER NOT NULL CHECK (item_count BETWEEN 0 AND 200),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (bill_id, idempotency_key),
  UNIQUE (bill_id, bill_revision_after),
  CHECK (subtotal_after_satang = total_after_satang)
);

CREATE INDEX bill_amendments_bill_time ON bill_amendments (bill_id, created_at DESC);

CREATE TRIGGER bill_reopen_request_insert_guard
BEFORE INSERT ON bill_reopen_requests
WHEN NEW.status <> 'opening' OR NOT EXISTS (
  SELECT 1 FROM bills bill
  JOIN dining_sessions session ON session.id = bill.session_id
  WHERE bill.id = NEW.bill_id AND bill.session_id = NEW.session_id
    AND bill.is_synthetic = 1 AND session.is_synthetic = 1 AND session.status = 'active'
    AND session.revision = NEW.session_revision
    AND bill.status = 'outstanding' AND bill.revision = NEW.bill_revision
    AND bill.discount_satang = 0 AND bill.subtotal_satang = bill.total_satang
    AND NOT EXISTS (SELECT 1 FROM bill_payments payment WHERE payment.bill_id = bill.id)
    AND NOT EXISTS (SELECT 1 FROM bill_adjustments adjustment WHERE adjustment.bill_id = bill.id)
    AND NOT EXISTS (SELECT 1 FROM bill_refunds refund WHERE refund.bill_id = bill.id)
    AND NOT EXISTS (SELECT 1 FROM bill_reopen_requests prior WHERE prior.bill_id = bill.id AND prior.status IN ('opening', 'open'))
    AND EXISTS (SELECT 1 FROM table_allocations allocation
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id)
    AND NOT EXISTS (SELECT 1 FROM table_allocations allocation
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id <> session.last_operation_id)
    AND NOT EXISTS (SELECT 1 FROM table_allocations allocation
      JOIN dining_tables table_row ON table_row.id = allocation.table_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id AND table_row.operational_status <> 'paying')
    AND (SELECT COUNT(*) FROM bill_lines line WHERE line.bill_id = bill.id) <= 200
    AND (SELECT COALESCE(SUM(line.total_satang), 0) FROM bill_lines line WHERE line.bill_id = bill.id) = bill.total_satang
    AND NOT EXISTS (SELECT 1 FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
      LEFT JOIN bill_lines line ON line.source_order_item_id = item.id
      WHERE order_row.session_id = session.id AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
        AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected')
        AND item.status NOT IN ('rejected', 'cancelled', 'corrected') AND line.source_order_item_id IS NULL)
    AND NOT EXISTS (SELECT 1 FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
      WHERE order_row.session_id = session.id AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
        AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected') AND item.status = 'submitted')
)
BEGIN
  SELECT RAISE(ABORT, 'bill_not_reopenable');
END;

CREATE TRIGGER bill_reopen_request_immutable_guard
BEFORE UPDATE OF id, bill_id, session_id, bill_revision, session_revision, idempotency_key, request_hash,
  actor_id, request_id, created_at ON bill_reopen_requests
WHEN NEW.id <> OLD.id OR NEW.bill_id <> OLD.bill_id OR NEW.session_id <> OLD.session_id
  OR NEW.bill_revision <> OLD.bill_revision OR NEW.session_revision <> OLD.session_revision
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.actor_id <> OLD.actor_id OR NEW.request_id <> OLD.request_id OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_reopen_request');
END;

CREATE TRIGGER bill_reopen_request_transition_guard
BEFORE UPDATE OF status, opened_at, closed_at, closed_bill_revision, closed_by ON bill_reopen_requests
WHEN NOT (
  OLD.status = 'opening' AND NEW.status = 'open' AND NEW.opened_at IS NOT NULL
    AND NEW.closed_at IS NULL AND NEW.closed_bill_revision IS NULL
    AND EXISTS (SELECT 1 FROM dining_sessions session WHERE session.id = OLD.session_id
      AND session.status = 'active' AND session.revision = OLD.session_revision + 1)
    AND EXISTS (SELECT 1 FROM bills bill WHERE bill.id = OLD.bill_id
      AND bill.status = 'outstanding' AND bill.revision = OLD.bill_revision)
    AND (SELECT COUNT(*) FROM bill_reopen_tables mapping WHERE mapping.reopen_id = OLD.id) BETWEEN 1 AND 10
    AND (SELECT COUNT(*) FROM bill_reopen_tables mapping WHERE mapping.reopen_id = OLD.id) =
      (SELECT COUNT(*) FROM table_allocations allocation JOIN dining_sessions session ON session.id = allocation.session_id
        WHERE allocation.session_id = OLD.session_id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id)
    AND NOT EXISTS (SELECT 1 FROM bill_reopen_tables mapping
      JOIN table_allocations allocation ON allocation.table_id = mapping.table_id AND allocation.session_id = OLD.session_id
      JOIN dining_sessions session ON session.id = allocation.session_id
      JOIN dining_tables table_row ON table_row.id = mapping.table_id
      WHERE mapping.reopen_id = OLD.id AND (allocation.released_at IS NOT NULL
        OR allocation.operation_id <> session.last_operation_id OR table_row.operational_status <> 'occupied'
        OR table_row.revision <> mapping.table_revision_before + 1))
  OR
  OLD.status = 'open' AND NEW.status = 'closed' AND NEW.opened_at IS OLD.opened_at
    AND NEW.closed_at IS NOT NULL AND NEW.closed_by IS NOT NULL AND NEW.closed_bill_revision = OLD.bill_revision + 1
    AND EXISTS (SELECT 1 FROM dining_sessions session WHERE session.id = OLD.session_id
      AND session.status = 'active' AND session.revision = OLD.session_revision + 2)
    AND EXISTS (SELECT 1 FROM bills bill JOIN bill_amendments amendment ON amendment.bill_id = bill.id
      WHERE bill.id = OLD.bill_id AND bill.status = 'outstanding'
        AND amendment.reopen_id = OLD.id AND amendment.bill_revision_after = NEW.closed_bill_revision
        AND bill.revision = amendment.bill_revision_after AND bill.total_satang = amendment.total_after_satang
        AND amendment.actor_id = NEW.closed_by)
    AND (SELECT COUNT(*) FROM bill_reopen_tables mapping WHERE mapping.reopen_id = OLD.id) BETWEEN 1 AND 10
    AND (SELECT COUNT(*) FROM bill_reopen_tables mapping WHERE mapping.reopen_id = OLD.id) =
      (SELECT COUNT(*) FROM table_allocations allocation JOIN dining_sessions session ON session.id = allocation.session_id
        WHERE allocation.session_id = OLD.session_id AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id)
    AND NOT EXISTS (SELECT 1 FROM bill_reopen_tables mapping
      JOIN table_allocations allocation ON allocation.table_id = mapping.table_id AND allocation.session_id = OLD.session_id
      JOIN dining_sessions session ON session.id = allocation.session_id
      JOIN dining_tables table_row ON table_row.id = mapping.table_id
      WHERE mapping.reopen_id = OLD.id AND (allocation.released_at IS NOT NULL
        OR allocation.operation_id <> session.last_operation_id OR table_row.operational_status <> 'paying'
        OR table_row.revision <> mapping.table_revision_before + 2))
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_reopen_transition');
END;

CREATE TRIGGER bill_reopen_request_audit
AFTER UPDATE OF status ON bill_reopen_requests
WHEN NEW.status IN ('open', 'closed')
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  VALUES ('bill-reopen-' || NEW.id || '-' || NEW.status, COALESCE(NEW.closed_by, NEW.actor_id),
    CASE NEW.status WHEN 'open' THEN 'billing.bill.reopened_for_order' ELSE 'billing.bill.reclosed' END,
    'bill', NEW.bill_id, NEW.request_id, COALESCE(NEW.closed_at, NEW.opened_at),
    json_object('sessionId', NEW.session_id, 'status', NEW.status, 'billRevision',
      CASE NEW.status WHEN 'closed' THEN NEW.closed_bill_revision ELSE NEW.bill_revision END,
      'sessionRevision', NEW.session_revision + CASE NEW.status WHEN 'closed' THEN 2 ELSE 1 END,
      'openedBy', NEW.actor_id, 'closedBy', NEW.closed_by));
END;

CREATE TRIGGER bill_reopen_request_immutable_delete
BEFORE DELETE ON bill_reopen_requests
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_reopen_request');
END;

CREATE TRIGGER bill_reopen_table_insert_guard
BEFORE INSERT ON bill_reopen_tables
WHEN NOT EXISTS (SELECT 1 FROM bill_reopen_requests request
  JOIN dining_sessions session ON session.id = request.session_id
  JOIN table_allocations allocation ON allocation.session_id = session.id AND allocation.table_id = NEW.table_id
  JOIN dining_tables table_row ON table_row.id = allocation.table_id
  WHERE request.id = NEW.reopen_id AND request.status = 'opening'
    AND allocation.released_at IS NULL AND allocation.operation_id = session.last_operation_id
    AND table_row.operational_status = 'paying' AND table_row.revision = NEW.table_revision_before)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_reopen_table');
END;

CREATE TRIGGER bill_reopen_table_immutable_update
BEFORE UPDATE ON bill_reopen_tables
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_reopen_table');
END;

CREATE TRIGGER bill_reopen_table_immutable_delete
BEFORE DELETE ON bill_reopen_tables
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_reopen_table');
END;

CREATE TRIGGER dining_session_reopen_revision_guard
BEFORE UPDATE OF revision ON dining_sessions
WHEN NEW.revision = OLD.revision + 1 AND NEW.status = OLD.status AND NEW.party_size = OLD.party_size
  AND NEW.last_operation_id = OLD.last_operation_id AND NEW.closed_by IS OLD.closed_by AND NEW.closed_at IS OLD.closed_at
  AND NOT (
    EXISTS (SELECT 1 FROM bill_reopen_requests request WHERE request.session_id = OLD.id
      AND request.status = 'opening' AND request.session_revision = OLD.revision)
    OR EXISTS (SELECT 1 FROM bill_reopen_requests request JOIN bill_amendments amendment ON amendment.reopen_id = request.id
      WHERE request.session_id = OLD.id AND request.status = 'open'
        AND request.session_revision + 1 = OLD.revision AND amendment.bill_id = request.bill_id)
  )
BEGIN
  SELECT RAISE(ABORT, 'dining_session_revision_requires_operation');
END;

CREATE TRIGGER dining_session_reopen_guard
BEFORE UPDATE OF revision ON dining_sessions
WHEN NEW.revision = OLD.revision + 1 AND NEW.status = OLD.status AND NEW.party_size = OLD.party_size
  AND NEW.last_operation_id = OLD.last_operation_id AND NEW.closed_by IS OLD.closed_by AND NEW.closed_at IS OLD.closed_at
  AND (
    EXISTS (SELECT 1 FROM bill_reopen_requests request WHERE request.session_id = OLD.id
      AND request.status = 'opening' AND request.session_revision = OLD.revision)
    OR EXISTS (SELECT 1 FROM bill_reopen_requests request JOIN bill_amendments amendment ON amendment.reopen_id = request.id
      WHERE request.session_id = OLD.id AND request.status = 'open'
        AND request.session_revision + 1 = OLD.revision AND amendment.bill_id = request.bill_id)
  )
  AND NOT (
    EXISTS (SELECT 1 FROM bill_reopen_requests request WHERE request.session_id = OLD.id
      AND request.status = 'opening' AND request.session_revision = OLD.revision
      AND (SELECT COUNT(*) FROM bill_reopen_tables mapping WHERE mapping.reopen_id = request.id) BETWEEN 1 AND 10
      AND (SELECT COUNT(*) FROM bill_reopen_tables mapping WHERE mapping.reopen_id = request.id) =
        (SELECT COUNT(*) FROM table_allocations allocation WHERE allocation.session_id = OLD.id AND allocation.released_at IS NULL)
      AND NOT EXISTS (SELECT 1 FROM bill_reopen_tables mapping JOIN dining_tables table_row ON table_row.id = mapping.table_id
        WHERE mapping.reopen_id = request.id AND (table_row.operational_status <> 'occupied'
          OR table_row.revision <> mapping.table_revision_before + 1)))
    OR EXISTS (SELECT 1 FROM bill_reopen_requests request
      JOIN bill_amendments amendment ON amendment.reopen_id = request.id
      WHERE request.session_id = OLD.id AND request.status = 'open' AND request.session_revision + 1 = OLD.revision
        AND (SELECT COUNT(*) FROM bill_reopen_tables mapping WHERE mapping.reopen_id = request.id) BETWEEN 1 AND 10
        AND (SELECT COUNT(*) FROM bill_reopen_tables mapping WHERE mapping.reopen_id = request.id) =
          (SELECT COUNT(*) FROM table_allocations allocation WHERE allocation.session_id = OLD.id AND allocation.released_at IS NULL)
        AND NOT EXISTS (SELECT 1 FROM bill_reopen_tables mapping JOIN dining_tables table_row ON table_row.id = mapping.table_id
          WHERE mapping.reopen_id = request.id AND (table_row.operational_status <> 'paying'
            OR table_row.revision <> mapping.table_revision_before + 2)))
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_dining_session_reopen_revision');
END;

CREATE TRIGGER dining_session_reopen_operation_guard
BEFORE UPDATE OF status, party_size, closed_by, closed_at, last_operation_id ON dining_sessions
WHEN EXISTS (SELECT 1 FROM bill_reopen_requests request WHERE request.session_id = OLD.id AND request.status = 'open')
BEGIN
  SELECT RAISE(ABORT, 'bill_reopen_session_operations_locked');
END;

CREATE TRIGGER dining_table_reopen_guard
BEFORE UPDATE OF operational_status ON dining_tables
WHEN (OLD.operational_status = 'paying' AND NEW.operational_status = 'occupied'
      AND (NEW.revision <> OLD.revision + 1 OR NOT EXISTS (
        SELECT 1 FROM bill_reopen_tables mapping JOIN bill_reopen_requests request ON request.id = mapping.reopen_id
        WHERE mapping.table_id = OLD.id AND request.status = 'opening' AND mapping.table_revision_before = OLD.revision)))
  OR (OLD.operational_status = 'occupied' AND NEW.operational_status = 'paying'
      AND EXISTS (SELECT 1 FROM bill_reopen_tables mapping JOIN bill_reopen_requests request ON request.id = mapping.reopen_id
        WHERE mapping.table_id = OLD.id AND request.status = 'open')
      AND (NEW.revision <> OLD.revision + 1 OR NOT EXISTS (
        SELECT 1 FROM bill_reopen_tables mapping JOIN bill_reopen_requests request ON request.id = mapping.reopen_id
        JOIN bill_amendments amendment ON amendment.reopen_id = request.id
        WHERE mapping.table_id = OLD.id AND request.status = 'open'
          AND mapping.table_revision_before + 1 = OLD.revision AND amendment.bill_id = request.bill_id)))
BEGIN
  SELECT RAISE(ABORT, 'table_transition_requires_bill_reopen');
END;

CREATE TRIGGER bill_reopen_table_state_audit
AFTER UPDATE OF operational_status ON dining_tables
WHEN (OLD.operational_status = 'paying' AND NEW.operational_status = 'occupied')
  OR (OLD.operational_status = 'occupied' AND NEW.operational_status = 'paying')
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  SELECT 'bill-reopen-table-' || request.id || '-' || NEW.id || '-' || request.status,
    COALESCE(amendment.actor_id, request.actor_id),
    CASE WHEN NEW.operational_status = 'occupied' THEN 'billing.table.reopened_for_order' ELSE 'billing.table.reclosed' END,
    'dining_table', NEW.id, COALESCE(amendment.request_id, request.request_id), NEW.updated_at,
    json_object('billId', request.bill_id, 'sessionId', request.session_id, 'from', OLD.operational_status,
      'to', NEW.operational_status, 'revision', NEW.revision)
  FROM bill_reopen_tables mapping JOIN bill_reopen_requests request ON request.id = mapping.reopen_id
  LEFT JOIN bill_amendments amendment ON amendment.reopen_id = request.id
  WHERE mapping.table_id = NEW.id AND request.status IN ('opening', 'open')
  ORDER BY CASE WHEN request.status = 'open' THEN 0 ELSE 1 END LIMIT 1;
END;

CREATE TRIGGER bill_amendment_insert_guard
BEFORE INSERT ON bill_amendments
WHEN NOT EXISTS (
  SELECT 1 FROM bills bill
  JOIN bill_reopen_requests request ON request.bill_id = bill.id AND request.id = NEW.reopen_id
  JOIN dining_sessions session ON session.id = request.session_id AND session.id = bill.session_id
  WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1 AND bill.status = 'outstanding'
    AND request.status = 'open' AND bill.revision = NEW.bill_revision_before
    AND bill.portion_revision = NEW.portion_revision_before
    AND request.bill_revision = bill.revision AND request.session_revision + 1 = session.revision
    AND bill.subtotal_satang = NEW.subtotal_before_satang AND bill.total_satang = NEW.total_before_satang
    AND bill.discount_satang = 0 AND bill.subtotal_satang = bill.total_satang
    AND NEW.bill_revision_after = bill.revision + 1 AND NEW.portion_revision_after = bill.portion_revision + 1
    AND NEW.subtotal_after_satang = bill.subtotal_satang + COALESCE((
      SELECT SUM(item.line_total_satang) FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
      LEFT JOIN bill_lines line ON line.source_order_item_id = item.id
      WHERE order_row.session_id = session.id AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
        AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected')
        AND item.status IN ('accepted', 'preparing', 'ready', 'delivered') AND line.source_order_item_id IS NULL
    ), 0)
    AND NEW.item_count = (SELECT COUNT(*) FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
      LEFT JOIN bill_lines line ON line.source_order_item_id = item.id
      WHERE order_row.session_id = session.id AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
        AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected')
        AND item.status IN ('accepted', 'preparing', 'ready', 'delivered') AND line.source_order_item_id IS NULL)
    AND NEW.line_count_before = (SELECT COUNT(*) FROM bill_lines line WHERE line.bill_id = bill.id)
    AND NEW.line_count_before + NEW.item_count <= 200
    AND NEW.total_after_satang = NEW.subtotal_after_satang
    AND NOT EXISTS (SELECT 1 FROM bill_payments payment WHERE payment.bill_id = bill.id)
    AND NOT EXISTS (SELECT 1 FROM bill_adjustments adjustment WHERE adjustment.bill_id = bill.id)
    AND NOT EXISTS (SELECT 1 FROM bill_refunds refund WHERE refund.bill_id = bill.id)
    AND NOT EXISTS (SELECT 1 FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
      WHERE order_row.session_id = session.id AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
        AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected') AND item.status = 'submitted')
    AND (SELECT COUNT(*) FROM bill_reopen_tables mapping WHERE mapping.reopen_id = request.id) =
      (SELECT COUNT(*) FROM table_allocations allocation WHERE allocation.session_id = session.id AND allocation.released_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM bill_reopen_tables mapping JOIN table_allocations allocation
        ON allocation.session_id = session.id AND allocation.table_id = mapping.table_id
      JOIN dining_tables table_row ON table_row.id = mapping.table_id
      WHERE mapping.reopen_id = request.id AND (allocation.released_at IS NOT NULL
        OR table_row.operational_status <> 'occupied' OR table_row.revision <> mapping.table_revision_before + 1))
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_amendment');
END;

CREATE TRIGGER bill_amendment_immutable_update
BEFORE UPDATE ON bill_amendments
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_amendment');
END;

CREATE TRIGGER bill_amendment_immutable_delete
BEFORE DELETE ON bill_amendments
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_amendment');
END;

CREATE TRIGGER bill_amendment_audit
AFTER INSERT ON bill_amendments
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  VALUES ('bill-amendment-' || NEW.id, NEW.actor_id, 'billing.bill.amended', 'bill', NEW.bill_id,
    NEW.request_id, NEW.created_at,
    json_object('amendmentId', NEW.id, 'reopenId', NEW.reopen_id, 'lineCount', NEW.item_count,
      'subtotalBeforeSatang', NEW.subtotal_before_satang, 'subtotalAfterSatang', NEW.subtotal_after_satang,
      'billRevisionBefore', NEW.bill_revision_before, 'billRevisionAfter', NEW.bill_revision_after));
END;

CREATE TRIGGER bill_amendment_line_insert_guard
BEFORE INSERT ON bill_lines
WHEN EXISTS (SELECT 1 FROM bill_reopen_requests request
  WHERE request.bill_id = NEW.bill_id AND request.status = 'open')
AND NOT EXISTS (
  SELECT 1 FROM bill_amendments amendment
  JOIN bill_reopen_requests request ON request.id = amendment.reopen_id AND request.status = 'open'
  JOIN bills bill ON bill.id = amendment.bill_id
  JOIN dining_sessions session ON session.id = bill.session_id
  JOIN orders order_row ON order_row.session_id = session.id
  JOIN order_items item ON item.order_id = order_row.id AND item.id = NEW.source_order_item_id
  WHERE amendment.bill_id = NEW.bill_id AND amendment.bill_revision_after = bill.revision + 1
    AND amendment.reopen_id = request.id AND item.is_synthetic = 1 AND order_row.is_synthetic = 1
    AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected')
    AND item.status IN ('accepted', 'preparing', 'ready', 'delivered')
    AND NOT EXISTS (SELECT 1 FROM bill_lines existing WHERE existing.source_order_item_id = item.id)
    AND NEW.item_name_snapshot = item.item_name_snapshot AND NEW.locale = item.locale
    AND NEW.preparation_station = item.preparation_station AND NEW.quantity = item.quantity
    AND NEW.unit_price_satang = item.unit_price_satang AND NEW.total_satang = item.line_total_satang
    AND NEW.special_instructions = item.special_instructions AND NEW.takeaway = item.takeaway
    AND NEW.source_status = item.status AND NEW.created_at = amendment.created_at
)
BEGIN
  SELECT RAISE(ABORT, 'bill_line_requires_approved_amendment');
END;

CREATE TRIGGER bill_portion_set_reopen_guard
BEFORE INSERT ON bill_portion_sets
WHEN EXISTS (SELECT 1 FROM bill_reopen_requests request WHERE request.bill_id = NEW.bill_id AND request.status = 'open')
  AND NOT EXISTS (SELECT 1 FROM bill_amendments amendment
    WHERE amendment.bill_id = NEW.bill_id AND amendment.portion_revision_after = NEW.revision
      AND amendment.bill_revision_before = NEW.base_bill_revision AND NEW.mode = 'custom')
BEGIN
  SELECT RAISE(ABORT, 'bill_reopen_blocks_portion_changes');
END;

DROP TRIGGER bill_portion_insert_guard;
CREATE TRIGGER bill_portion_insert_guard
BEFORE INSERT ON bill_portions
WHEN NOT EXISTS (SELECT 1 FROM bill_portion_sets set_row JOIN bills bill ON bill.id = set_row.bill_id
  WHERE set_row.id = NEW.portion_set_id AND set_row.base_bill_revision <= bill.revision
    AND NEW.amount_satang + COALESCE((SELECT SUM(portion.amount_satang) FROM bill_portions portion
      WHERE portion.portion_set_id = NEW.portion_set_id), 0) <= bill.total_satang)
  AND NOT EXISTS (SELECT 1 FROM bill_portion_sets set_row JOIN bill_amendments amendment
      ON amendment.bill_id = set_row.bill_id AND amendment.portion_revision_after = set_row.revision
    WHERE set_row.id = NEW.portion_set_id AND set_row.base_bill_revision = amendment.bill_revision_before
      AND NEW.amount_satang + COALESCE((SELECT SUM(portion.amount_satang) FROM bill_portions portion
        WHERE portion.portion_set_id = NEW.portion_set_id), 0) <= amendment.total_after_satang)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_portion');
END;

DROP TRIGGER bill_identity_guard;
CREATE TRIGGER bill_identity_guard
BEFORE UPDATE OF id, session_id, bill_reference, subtotal_satang, discount_satang, total_satang, currency,
  is_synthetic, idempotency_key, request_hash, requested_by, request_id, requested_at, created_at ON bills
WHEN NEW.id <> OLD.id OR NEW.session_id <> OLD.session_id OR NEW.bill_reference <> OLD.bill_reference
  OR NEW.currency <> OLD.currency OR NEW.is_synthetic <> OLD.is_synthetic
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.requested_by <> OLD.requested_by OR NEW.request_id <> OLD.request_id
  OR NEW.requested_at <> OLD.requested_at OR NEW.created_at <> OLD.created_at
  OR ((NEW.subtotal_satang <> OLD.subtotal_satang OR NEW.discount_satang <> OLD.discount_satang OR NEW.total_satang <> OLD.total_satang)
    AND NOT (
      EXISTS (SELECT 1 FROM bill_adjustments adjustment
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
        WHERE amendment.bill_id = OLD.id AND amendment.bill_revision_before = OLD.revision
          AND amendment.bill_revision_after = NEW.revision
          AND amendment.portion_revision_before = OLD.portion_revision
          AND amendment.portion_revision_after = NEW.portion_revision
          AND amendment.subtotal_before_satang = OLD.subtotal_satang
          AND amendment.subtotal_after_satang = NEW.subtotal_satang
          AND amendment.total_before_satang = OLD.total_satang
          AND amendment.total_after_satang = NEW.total_satang
          AND NEW.discount_satang = OLD.discount_satang AND NEW.discount_satang = 0
          AND amendment.reopen_id IN (SELECT id FROM bill_reopen_requests WHERE status = 'open')
          AND (SELECT COUNT(*) FROM bill_lines line WHERE line.bill_id = OLD.id) = amendment.line_count_before + amendment.item_count
          AND (SELECT COALESCE(SUM(line.total_satang), 0) FROM bill_lines line WHERE line.bill_id = OLD.id) = NEW.subtotal_satang
          AND NOT EXISTS (SELECT 1 FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
            LEFT JOIN bill_lines line ON line.source_order_item_id = item.id
            WHERE order_row.session_id = OLD.session_id AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
              AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected')
              AND item.status IN ('accepted', 'preparing', 'ready', 'delivered') AND line.source_order_item_id IS NULL))
    ))
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_snapshot');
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

CREATE TRIGGER bill_adjustment_reopen_guard
BEFORE INSERT ON bill_adjustments
WHEN EXISTS (SELECT 1 FROM bill_reopen_requests request WHERE request.bill_id = NEW.bill_id AND request.status = 'open')
BEGIN
  SELECT RAISE(ABORT, 'bill_reopen_blocks_adjustment');
END;

CREATE TRIGGER bill_tip_reopen_guard
BEFORE UPDATE OF amount_satang, revision ON bill_tips
WHEN EXISTS (SELECT 1 FROM bill_reopen_requests request WHERE request.bill_id = OLD.bill_id AND request.status = 'open')
BEGIN
  SELECT RAISE(ABORT, 'bill_reopen_blocks_tip_changes');
END;

DROP TRIGGER bill_payment_insert_guard;
CREATE TRIGGER bill_payment_insert_guard
BEFORE INSERT ON bill_payments
WHEN NOT EXISTS (SELECT 1 FROM bills bill WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1
  AND bill.status IN ('outstanding', 'partially_paid'))
  OR EXISTS (SELECT 1 FROM bill_reopen_requests request WHERE request.bill_id = NEW.bill_id AND request.status = 'open')
BEGIN
  SELECT RAISE(ABORT, 'bill_not_payable');
END;

CREATE TRIGGER bill_reopen_payment_allocation_guard
BEFORE INSERT ON bill_payment_allocations
WHEN EXISTS (SELECT 1 FROM bill_reopen_requests request
  JOIN bill_payments payment ON payment.bill_id = request.bill_id
  WHERE payment.id = NEW.payment_id AND request.status IN ('opening', 'open'))
BEGIN
  SELECT RAISE(ABORT, 'bill_reopen_blocks_payment_allocation');
END;
