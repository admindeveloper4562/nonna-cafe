ALTER TABLE menu_item_revisions ADD COLUMN preparation_station TEXT
  CHECK (preparation_station IS NULL OR preparation_station IN ('food', 'beverage'));

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE RESTRICT,
  guest_device_session_id TEXT NOT NULL REFERENCES guest_device_sessions(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  status TEXT NOT NULL CHECK (status IN ('building', 'submitted', 'accepted', 'preparing', 'partially_ready', 'ready', 'delivered', 'rejected', 'cancelled', 'corrected')),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  total_satang INTEGER NOT NULL CHECK (total_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en')),
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  created_at TEXT NOT NULL,
  UNIQUE (session_id, idempotency_key)
);

CREATE INDEX orders_session_time ON orders (session_id, created_at, status);
CREATE INDEX orders_queue ON orders (status, created_at) WHERE status IN ('submitted', 'accepted', 'preparing', 'partially_ready');

CREATE TABLE order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
  menu_revision INTEGER NOT NULL,
  item_name_snapshot TEXT NOT NULL CHECK (length(item_name_snapshot) BETWEEN 1 AND 160),
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en')),
  preparation_station TEXT NOT NULL CHECK (preparation_station IN ('food', 'beverage')),
  unit_price_satang INTEGER NOT NULL CHECK (unit_price_satang >= 0),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  line_total_satang INTEGER NOT NULL CHECK (line_total_satang = unit_price_satang * quantity),
  special_instructions TEXT NOT NULL DEFAULT '' CHECK (length(special_instructions) <= 300),
  takeaway INTEGER NOT NULL DEFAULT 0 CHECK (takeaway IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'accepted', 'preparing', 'ready', 'delivered', 'rejected', 'cancelled', 'corrected')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  created_at TEXT NOT NULL,
  FOREIGN KEY (menu_item_id, menu_revision) REFERENCES menu_item_revisions(item_id, revision) ON DELETE RESTRICT
);

CREATE INDEX order_items_order ON order_items (order_id, created_at);
CREATE INDEX order_items_station_queue ON order_items (preparation_station, status, created_at);

CREATE TRIGGER order_insert_guard
BEFORE INSERT ON orders
WHEN NEW.status <> 'building' OR NEW.revision <> 0 OR NOT EXISTS (
  SELECT 1 FROM dining_sessions session
  JOIN guest_device_sessions guest ON guest.session_id = session.id
  WHERE session.id = NEW.session_id AND session.status = 'active' AND session.is_synthetic = NEW.is_synthetic
    AND guest.id = NEW.guest_device_session_id AND guest.revoked_at IS NULL AND guest.is_synthetic = NEW.is_synthetic
    AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id AND table_row.operational_status = 'occupied')
    AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id AND table_row.operational_status <> 'occupied')
)
BEGIN
  SELECT RAISE(ABORT, 'order_session_not_available');
END;

CREATE TRIGGER order_item_insert_guard
BEFORE INSERT ON order_items
WHEN NOT EXISTS (
  SELECT 1 FROM orders order_row
  JOIN menu_items item ON item.id = NEW.menu_item_id AND item.published_revision = NEW.menu_revision
    AND item.archived_at IS NULL
  JOIN menu_item_revisions revision ON revision.item_id = item.id AND revision.revision = NEW.menu_revision
    AND revision.state = 'published' AND revision.available = 1 AND revision.sold_out = 0
    AND revision.price_satang = NEW.unit_price_satang AND revision.preparation_station = NEW.preparation_station
  JOIN menu_categories category ON category.id = revision.category_id AND category.active = 1
    AND category.state = 'published' AND category.published_revision IS NOT NULL AND category.archived_at IS NULL
  JOIN menu_translations translation ON translation.item_id = item.id AND translation.revision = NEW.menu_revision
    AND translation.locale = NEW.locale AND translation.name = NEW.item_name_snapshot AND translation.state = 'published'
  WHERE order_row.id = NEW.order_id AND order_row.status = 'building' AND order_row.is_synthetic = NEW.is_synthetic
)
BEGIN
  SELECT RAISE(ABORT, 'menu_item_not_available_for_order');
END;

CREATE TRIGGER order_status_transition_guard
BEFORE UPDATE OF status ON orders
WHEN NOT ((OLD.status = 'building' AND NEW.status = 'submitted' AND NEW.revision = 1
    AND EXISTS (SELECT 1 FROM order_items WHERE order_id = OLD.id)
    AND NEW.total_satang = (SELECT COALESCE(SUM(line_total_satang), -1) FROM order_items WHERE order_id = OLD.id))
  OR (OLD.status = 'submitted' AND NEW.status IN ('accepted', 'rejected', 'cancelled') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'accepted' AND NEW.status IN ('preparing', 'cancelled') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'preparing' AND NEW.status IN ('partially_ready', 'ready', 'cancelled') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'partially_ready' AND NEW.status IN ('ready', 'delivered') AND NEW.revision = OLD.revision + 1)
  OR (OLD.status = 'ready' AND NEW.status = 'delivered' AND NEW.revision = OLD.revision + 1))
BEGIN
  SELECT RAISE(ABORT, 'invalid_order_transition_or_total');
END;

CREATE TRIGGER order_identity_guard
BEFORE UPDATE OF id, session_id, guest_device_session_id, idempotency_key, request_hash, total_satang, currency, locale, is_synthetic, created_at ON orders
WHEN NEW.id <> OLD.id OR NEW.session_id <> OLD.session_id OR NEW.guest_device_session_id <> OLD.guest_device_session_id
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.total_satang <> OLD.total_satang OR NEW.currency <> OLD.currency OR NEW.locale <> OLD.locale
  OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_order_identity');
END;

CREATE TRIGGER order_item_identity_guard
BEFORE UPDATE OF id, order_id, menu_item_id, menu_revision, item_name_snapshot, locale, preparation_station,
  unit_price_satang, quantity, line_total_satang, special_instructions, takeaway, is_synthetic, created_at ON order_items
WHEN NEW.id <> OLD.id OR NEW.order_id <> OLD.order_id OR NEW.menu_item_id <> OLD.menu_item_id
  OR NEW.menu_revision <> OLD.menu_revision OR NEW.item_name_snapshot <> OLD.item_name_snapshot
  OR NEW.locale <> OLD.locale OR NEW.preparation_station <> OLD.preparation_station
  OR NEW.unit_price_satang <> OLD.unit_price_satang OR NEW.quantity <> OLD.quantity
  OR NEW.line_total_satang <> OLD.line_total_satang OR NEW.special_instructions <> OLD.special_instructions
  OR NEW.takeaway <> OLD.takeaway OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_order_item_snapshot');
END;

CREATE TRIGGER order_item_revision_guard
BEFORE UPDATE OF status, revision ON order_items
WHEN NEW.revision <> OLD.revision + 1 OR NOT (
  (OLD.status = 'submitted' AND NEW.status IN ('accepted', 'rejected', 'cancelled')) OR
  (OLD.status = 'accepted' AND NEW.status IN ('preparing', 'cancelled')) OR
  (OLD.status = 'preparing' AND NEW.status IN ('ready', 'cancelled')) OR
  (OLD.status = 'ready' AND NEW.status = 'delivered')
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_order_item_transition');
END;
