DELETE FROM role_permissions WHERE role = 'staff'
  AND capability IN ('kitchen:read', 'kitchen:write', 'beverage:read', 'beverage:write', 'tables:clean');

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'fulfillment:read'), ('manager', 'fulfillment:write');

CREATE TABLE order_item_fulfillment (
  order_item_id TEXT PRIMARY KEY REFERENCES order_items(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  picked_up_quantity INTEGER NOT NULL DEFAULT 0 CHECK (picked_up_quantity >= 0),
  delivered_quantity INTEGER NOT NULL DEFAULT 0 CHECK (delivered_quantity >= 0 AND delivered_quantity <= picked_up_quantity),
  last_action TEXT CHECK (last_action IS NULL OR last_action IN ('pickup', 'deliver', 'report_issue')),
  updated_at TEXT NOT NULL
);

INSERT INTO order_item_fulfillment (order_item_id, updated_at)
SELECT id, created_at FROM order_items;

CREATE TABLE order_item_fulfillment_events (
  id TEXT PRIMARY KEY,
  order_item_id TEXT NOT NULL REFERENCES order_items(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  action TEXT NOT NULL CHECK (action IN ('pickup', 'deliver', 'report_issue')),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 0 AND 20),
  issue_code TEXT CHECK (issue_code IS NULL OR issue_code IN ('incorrect_item', 'damaged_item', 'other')),
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  UNIQUE (order_item_id, revision),
  CHECK ((action = 'report_issue' AND quantity = 0 AND issue_code IS NOT NULL)
      OR (action IN ('pickup', 'deliver') AND quantity > 0 AND issue_code IS NULL))
);

CREATE INDEX order_item_fulfillment_queue ON order_item_fulfillment_events (order_item_id, occurred_at DESC);

CREATE TRIGGER order_item_fulfillment_insert
AFTER INSERT ON order_items
BEGIN
  INSERT INTO order_item_fulfillment (order_item_id, updated_at) VALUES (NEW.id, NEW.created_at);
END;

CREATE TRIGGER order_item_fulfillment_revision_guard
BEFORE UPDATE ON order_item_fulfillment
WHEN NEW.order_item_id <> OLD.order_item_id OR NEW.revision <> OLD.revision + 1
  OR NOT (
    (NEW.last_action = 'pickup' AND NEW.picked_up_quantity > OLD.picked_up_quantity
      AND NEW.delivered_quantity = OLD.delivered_quantity
      AND NEW.picked_up_quantity <= (SELECT quantity FROM order_items WHERE id = OLD.order_item_id)
      AND EXISTS (SELECT 1 FROM order_items WHERE id = OLD.order_item_id AND status = 'ready'))
    OR (NEW.last_action = 'deliver' AND NEW.picked_up_quantity = OLD.picked_up_quantity
      AND NEW.delivered_quantity > OLD.delivered_quantity
      AND NEW.delivered_quantity <= NEW.picked_up_quantity
      AND EXISTS (SELECT 1 FROM order_items WHERE id = OLD.order_item_id AND status = 'ready'))
    OR (NEW.last_action = 'report_issue' AND NEW.picked_up_quantity = OLD.picked_up_quantity
      AND NEW.delivered_quantity = OLD.delivered_quantity
      AND EXISTS (SELECT 1 FROM order_items WHERE id = OLD.order_item_id AND status IN ('ready', 'delivered')))
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_fulfillment_transition');
END;

CREATE TRIGGER order_item_fulfillment_event_guard
BEFORE INSERT ON order_item_fulfillment_events
WHEN NOT EXISTS (
  SELECT 1 FROM order_item_fulfillment state
  WHERE state.order_item_id = NEW.order_item_id AND state.revision = NEW.revision
    AND state.last_action = NEW.action
)
BEGIN
  SELECT RAISE(ABORT, 'fulfillment_event_without_matching_state');
END;
