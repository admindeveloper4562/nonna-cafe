CREATE TABLE order_item_events (
  id TEXT PRIMARY KEY,
  order_item_id TEXT NOT NULL REFERENCES order_items(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reason TEXT CHECK (reason IS NULL OR length(reason) <= 300),
  request_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  UNIQUE (order_item_id, revision)
);

CREATE INDEX order_item_events_history ON order_item_events (order_item_id, occurred_at);

DROP TRIGGER order_item_revision_guard;
CREATE TRIGGER order_item_revision_guard
BEFORE UPDATE OF status, revision ON order_items
WHEN NEW.revision <> OLD.revision + 1 OR NOT (
  (OLD.status = 'submitted' AND NEW.status IN ('accepted', 'rejected', 'cancelled')) OR
  (OLD.status = 'accepted' AND NEW.status IN ('preparing', 'rejected', 'cancelled')) OR
  (OLD.status = 'preparing' AND NEW.status IN ('ready', 'cancelled')) OR
  (OLD.status = 'ready' AND NEW.status = 'delivered')
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_order_item_transition');
END;

DROP TRIGGER order_status_transition_guard;
CREATE TRIGGER order_status_transition_guard
BEFORE UPDATE OF status ON orders
WHEN NOT ((OLD.status = 'building' AND NEW.status = 'submitted' AND NEW.revision = 1
    AND EXISTS (SELECT 1 FROM order_items WHERE order_id = OLD.id)
    AND NEW.total_satang = (SELECT COALESCE(SUM(line_total_satang), -1) FROM order_items WHERE order_id = OLD.id))
  OR (OLD.status = 'submitted' AND NEW.status IN ('accepted', 'rejected', 'cancelled') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'accepted' AND NEW.status IN ('preparing', 'rejected', 'cancelled') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'preparing' AND NEW.status IN ('partially_ready', 'ready', 'cancelled') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'partially_ready' AND NEW.status IN ('ready', 'delivered') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'ready' AND NEW.status = 'delivered' AND NEW.revision = OLD.revision + 1))
BEGIN
  SELECT RAISE(ABORT, 'invalid_order_transition_or_total');
END;

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'kitchen:read'), ('manager', 'kitchen:write'),
  ('manager', 'beverage:read'), ('manager', 'beverage:write'),
  ('staff', 'kitchen:read'), ('staff', 'kitchen:write'),
  ('staff', 'beverage:read'), ('staff', 'beverage:write');
