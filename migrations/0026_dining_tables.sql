ALTER TABLE zones ADD COLUMN prefix TEXT;

WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS sequence_number FROM zones
)
UPDATE zones SET prefix = 'Z' || printf('%03d', (SELECT sequence_number FROM numbered WHERE numbered.id = zones.id));

CREATE UNIQUE INDEX zones_prefix_unique ON zones (prefix) WHERE prefix IS NOT NULL;

CREATE TRIGGER zones_prefix_insert_guard
BEFORE INSERT ON zones
WHEN NEW.prefix IS NULL OR length(NEW.prefix) NOT BETWEEN 1 AND 8 OR NEW.prefix GLOB '*[^A-Z0-9]*'
BEGIN
  SELECT RAISE(ABORT, 'invalid_zone_prefix');
END;

CREATE TRIGGER zones_prefix_update_guard
BEFORE UPDATE OF prefix ON zones
WHEN NEW.prefix IS NULL OR length(NEW.prefix) NOT BETWEEN 1 AND 8 OR NEW.prefix GLOB '*[^A-Z0-9]*'
  OR (NEW.prefix <> OLD.prefix AND EXISTS (SELECT 1 FROM dining_tables WHERE zone_id = OLD.id))
BEGIN
  SELECT RAISE(ABORT, 'invalid_zone_prefix');
END;

CREATE TRIGGER zones_configuration_revision_guard
BEFORE UPDATE OF name_th, name_en, capacity, active, prefix ON zones
WHEN NEW.revision <> OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_zone_revision');
END;

CREATE TABLE dining_tables (
  id TEXT PRIMARY KEY,
  zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE RESTRICT,
  table_number INTEGER NOT NULL CHECK (table_number BETWEEN 1 AND 9999),
  display_id TEXT NOT NULL UNIQUE,
  capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 30),
  layout_x INTEGER NOT NULL DEFAULT 50 CHECK (layout_x BETWEEN 0 AND 100),
  layout_y INTEGER NOT NULL DEFAULT 50 CHECK (layout_y BETWEEN 0 AND 100),
  qr_locator TEXT NOT NULL UNIQUE,
  operational_status TEXT NOT NULL DEFAULT 'available'
    CHECK (operational_status IN ('available', 'reserved', 'occupied', 'paying', 'paid', 'needs_cleaning', 'cleaning', 'unavailable')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (zone_id, table_number)
);

CREATE INDEX dining_tables_zone_status ON dining_tables (zone_id, operational_status, table_number);

CREATE TRIGGER dining_table_identity_guard
BEFORE UPDATE OF id, zone_id, table_number, display_id, qr_locator ON dining_tables
WHEN NEW.id <> OLD.id OR NEW.zone_id <> OLD.zone_id OR NEW.table_number <> OLD.table_number
  OR NEW.display_id <> OLD.display_id OR NEW.qr_locator <> OLD.qr_locator
BEGIN
  SELECT RAISE(ABORT, 'immutable_table_identity');
END;

CREATE TRIGGER dining_table_revision_guard
BEFORE UPDATE OF capacity, layout_x, layout_y, operational_status ON dining_tables
WHEN NEW.revision <> OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_table_revision');
END;

CREATE TABLE table_compatibility (
  id TEXT PRIMARY KEY,
  first_table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE RESTRICT,
  second_table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE RESTRICT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  created_by TEXT REFERENCES users(id),
  updated_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (first_table_id < second_table_id),
  UNIQUE (first_table_id, second_table_id)
);

CREATE INDEX table_compatibility_active ON table_compatibility (active, first_table_id, second_table_id);

CREATE TRIGGER table_compatibility_same_zone_guard
BEFORE INSERT ON table_compatibility
WHEN NOT EXISTS (
  SELECT 1 FROM dining_tables first_table
  JOIN dining_tables second_table ON second_table.id = NEW.second_table_id
  WHERE first_table.id = NEW.first_table_id AND first_table.zone_id = second_table.zone_id
    AND first_table.operational_status = 'available' AND second_table.operational_status = 'available'
)
BEGIN
  SELECT RAISE(ABORT, 'incompatible_table_pair');
END;

CREATE TRIGGER table_compatibility_update_guard
BEFORE UPDATE OF active ON table_compatibility
WHEN NEW.revision <> OLD.revision + 1 OR NOT EXISTS (
  SELECT 1 FROM dining_tables first_table
  JOIN dining_tables second_table ON second_table.id = NEW.second_table_id
  WHERE first_table.id = NEW.first_table_id AND first_table.zone_id = second_table.zone_id
    AND first_table.operational_status = 'available' AND second_table.operational_status = 'available'
)
BEGIN
  SELECT RAISE(ABORT, 'incompatible_table_pair');
END;

INSERT INTO role_permissions (role, capability) VALUES
  ('manager', 'zones:read'), ('manager', 'zones:write');
