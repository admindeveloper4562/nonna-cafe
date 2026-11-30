CREATE TABLE preparation_station_controls (
  station TEXT NOT NULL CHECK (station IN ('food', 'beverage')),
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  is_paused INTEGER NOT NULL CHECK (is_paused IN (0, 1)),
  revision INTEGER NOT NULL CHECK (revision > 0),
  updated_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  last_request_id TEXT NOT NULL UNIQUE,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (station, is_synthetic)
);

CREATE TABLE preparation_item_availability (
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
  station TEXT NOT NULL CHECK (station IN ('food', 'beverage')),
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  is_sold_out INTEGER NOT NULL CHECK (is_sold_out IN (0, 1)),
  revision INTEGER NOT NULL CHECK (revision > 0),
  updated_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  last_request_id TEXT NOT NULL UNIQUE,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (menu_item_id, station, is_synthetic)
);

CREATE INDEX preparation_item_availability_station
  ON preparation_item_availability (station, is_synthetic, is_sold_out);

CREATE TRIGGER preparation_station_control_identity_guard
BEFORE UPDATE OF station, is_synthetic ON preparation_station_controls
WHEN NEW.station <> OLD.station OR NEW.is_synthetic <> OLD.is_synthetic
BEGIN
  SELECT RAISE(ABORT, 'immutable_preparation_station_control_identity');
END;

CREATE TRIGGER preparation_station_control_revision_guard
BEFORE UPDATE ON preparation_station_controls
WHEN NEW.revision <> OLD.revision + 1 OR NEW.last_request_id = OLD.last_request_id
BEGIN
  SELECT RAISE(ABORT, 'invalid_preparation_station_control_revision');
END;

CREATE TRIGGER preparation_item_availability_identity_guard
BEFORE UPDATE OF menu_item_id, station, is_synthetic ON preparation_item_availability
WHEN NEW.menu_item_id <> OLD.menu_item_id OR NEW.station <> OLD.station OR NEW.is_synthetic <> OLD.is_synthetic
BEGIN
  SELECT RAISE(ABORT, 'immutable_preparation_item_availability_identity');
END;

CREATE TRIGGER preparation_item_availability_revision_guard
BEFORE UPDATE ON preparation_item_availability
WHEN NEW.revision <> OLD.revision + 1 OR NEW.last_request_id = OLD.last_request_id
BEGIN
  SELECT RAISE(ABORT, 'invalid_preparation_item_availability_revision');
END;

CREATE TRIGGER order_item_station_controls_guard
BEFORE INSERT ON order_items
WHEN EXISTS (
  SELECT 1 FROM orders order_row
  WHERE order_row.id = NEW.order_id AND (
    EXISTS (
      SELECT 1 FROM preparation_station_controls control
      WHERE control.station = NEW.preparation_station
        AND control.is_synthetic = order_row.is_synthetic
        AND control.is_paused = 1
    )
    OR EXISTS (
      SELECT 1 FROM preparation_item_availability availability
      WHERE availability.menu_item_id = NEW.menu_item_id
        AND availability.station = NEW.preparation_station
        AND availability.is_synthetic = order_row.is_synthetic
        AND availability.is_sold_out = 1
    )
  )
)
BEGIN
  SELECT RAISE(ABORT, 'preparation_station_unavailable');
END;
