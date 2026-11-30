CREATE TABLE order_change_history (
  id TEXT PRIMARY KEY,
  source_order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  replacement_order_id TEXT REFERENCES orders(id) ON DELETE RESTRICT,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('customer_edit', 'customer_cancel', 'manager_correction')),
  result_status TEXT NOT NULL CHECK (result_status IN ('cancelled', 'corrected')),
  expected_revision INTEGER NOT NULL CHECK (expected_revision > 0),
  result_revision INTEGER NOT NULL CHECK (result_revision = expected_revision + 1),
  previous_total_satang INTEGER NOT NULL CHECK (previous_total_satang BETWEEN 0 AND 9007199254740991),
  result_total_satang INTEGER NOT NULL CHECK (result_total_satang BETWEEN 0 AND 9007199254740991),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  reason TEXT CHECK (reason IS NULL OR length(reason) BETWEEN 1 AND 300),
  actor_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (session_id, idempotency_key),
  CHECK (
    (action = 'customer_edit' AND result_status = 'cancelled' AND replacement_order_id IS NOT NULL AND actor_id IS NULL AND reason IS NULL)
    OR (action = 'customer_cancel' AND result_status = 'cancelled' AND replacement_order_id IS NULL AND result_total_satang = 0 AND actor_id IS NULL AND reason IS NULL)
    OR (action = 'manager_correction' AND result_status = 'corrected' AND replacement_order_id IS NOT NULL AND actor_id IS NOT NULL AND reason IS NOT NULL)
  )
);

CREATE INDEX order_change_history_source ON order_change_history (source_order_id, created_at);
CREATE INDEX order_change_history_replacement ON order_change_history (replacement_order_id) WHERE replacement_order_id IS NOT NULL;

CREATE TRIGGER order_change_history_insert_guard
BEFORE INSERT ON order_change_history
WHEN NEW.result_revision <> NEW.expected_revision + 1
  OR NOT EXISTS (
    SELECT 1 FROM orders source
    JOIN dining_sessions session ON session.id = source.session_id AND session.status = 'active'
    WHERE source.id = NEW.source_order_id AND source.session_id = NEW.session_id AND source.is_synthetic = 1
      AND source.revision = NEW.expected_revision AND source.status NOT IN ('cancelled', 'corrected', 'rejected')
      AND NOT EXISTS (SELECT 1 FROM bills WHERE session_id = source.session_id AND is_synthetic = 1)
      AND (
        (NEW.action IN ('customer_edit', 'customer_cancel') AND NEW.actor_id IS NULL
          AND source.status IN ('submitted', 'accepted')
          AND EXISTS (SELECT 1 FROM order_items item WHERE item.order_id = source.id AND item.status IN ('submitted', 'accepted'))
          AND NOT EXISTS (SELECT 1 FROM order_items item WHERE item.order_id = source.id AND item.status IN ('preparing', 'ready', 'delivered')))
        OR
        (NEW.action = 'manager_correction' AND NEW.actor_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM users actor WHERE actor.id = NEW.actor_id AND actor.role = 'manager')
          AND source.status IN ('submitted', 'accepted', 'preparing', 'partially_ready', 'ready', 'delivered')
          AND EXISTS (SELECT 1 FROM order_items item WHERE item.order_id = source.id AND item.status IN ('preparing', 'ready', 'delivered')))
      )
  )
  OR (NEW.action = 'customer_cancel' AND (NEW.replacement_order_id IS NOT NULL OR NEW.result_total_satang <> 0))
  OR (NEW.action <> 'customer_cancel' AND NOT EXISTS (
    SELECT 1 FROM orders replacement JOIN orders source ON source.id = NEW.source_order_id
    WHERE replacement.id = NEW.replacement_order_id AND replacement.session_id = NEW.session_id
      AND replacement.guest_device_session_id = source.guest_device_session_id
      AND replacement.locale = source.locale AND replacement.is_synthetic = 1
      AND replacement.status = 'submitted' AND replacement.revision = 1
      AND replacement.idempotency_key = NEW.idempotency_key
      AND replacement.total_satang = NEW.result_total_satang
  ))
BEGIN
  SELECT RAISE(ABORT, 'order_change_snapshot_conflict');
END;

CREATE TRIGGER order_change_history_immutable_update
BEFORE UPDATE ON order_change_history
BEGIN
  SELECT RAISE(ABORT, 'immutable_order_change_history');
END;

CREATE TRIGGER order_change_history_immutable_delete
BEFORE DELETE ON order_change_history
BEGIN
  SELECT RAISE(ABORT, 'immutable_order_change_history');
END;

DROP TRIGGER order_status_transition_guard;
CREATE TRIGGER order_status_transition_guard
BEFORE UPDATE OF status ON orders
WHEN NOT (
  (OLD.status = 'building' AND NEW.status = 'submitted' AND NEW.revision = 1
    AND EXISTS (SELECT 1 FROM order_items WHERE order_id = OLD.id)
    AND NEW.total_satang = (SELECT COALESCE(SUM(line_total_satang), -1) FROM order_items WHERE order_id = OLD.id))
  OR (OLD.status = 'submitted' AND NEW.status IN ('accepted', 'rejected') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'accepted' AND NEW.status = 'preparing' AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'preparing' AND NEW.status IN ('partially_ready', 'ready') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'partially_ready' AND NEW.status IN ('ready', 'delivered') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'ready' AND NEW.status = 'delivered' AND NEW.revision = OLD.revision + 1)
  OR (NEW.status = 'cancelled' AND OLD.status IN ('submitted', 'accepted') AND NEW.revision = OLD.revision + 1
    AND EXISTS (SELECT 1 FROM order_change_history change_row WHERE change_row.source_order_id = OLD.id
      AND change_row.result_revision = NEW.revision AND change_row.action IN ('customer_edit', 'customer_cancel')))
  OR (NEW.status = 'corrected' AND OLD.status IN ('submitted', 'accepted', 'preparing', 'partially_ready', 'ready', 'delivered')
    AND NEW.revision = OLD.revision + 1
    AND EXISTS (SELECT 1 FROM order_change_history change_row WHERE change_row.source_order_id = OLD.id
      AND change_row.result_revision = NEW.revision AND change_row.action = 'manager_correction'))
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_order_transition_or_total');
END;

DROP TRIGGER order_item_revision_guard;
CREATE TRIGGER order_item_revision_guard
BEFORE UPDATE OF status, revision ON order_items
WHEN NEW.revision <> OLD.revision + 1 OR NOT (
  (OLD.status = 'submitted' AND NEW.status IN ('accepted', 'rejected')) OR
  (OLD.status = 'accepted' AND NEW.status IN ('preparing', 'rejected')) OR
  (OLD.status = 'preparing' AND NEW.status = 'ready') OR
  (OLD.status = 'ready' AND NEW.status = 'delivered') OR
  (NEW.status = 'cancelled' AND OLD.status IN ('submitted', 'accepted')
    AND EXISTS (SELECT 1 FROM order_change_history change_row WHERE change_row.source_order_id = OLD.order_id
      AND change_row.action IN ('customer_edit', 'customer_cancel')))
  OR (NEW.status = 'corrected' AND OLD.status IN ('submitted', 'accepted', 'preparing', 'ready', 'delivered')
    AND EXISTS (SELECT 1 FROM order_change_history change_row WHERE change_row.source_order_id = OLD.order_id
      AND change_row.action = 'manager_correction'))
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_order_item_transition');
END;
