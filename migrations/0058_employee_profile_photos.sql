CREATE TABLE employee_profile_photos (
  id TEXT PRIMARY KEY,
  employee_record_id TEXT NOT NULL REFERENCES employee_records(id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE CHECK (object_key GLOB 'private/employee-media/v1/*'),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_size INTEGER NOT NULL CHECK (byte_size BETWEEN 1 AND 5242880),
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64 AND sha256 NOT GLOB '*[^a-f0-9]*'),
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  uploaded_at TEXT NOT NULL,
  replaced_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  replaced_at TEXT,
  is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic IN (0, 1)),
  CHECK ((replaced_by IS NULL AND replaced_at IS NULL) OR (replaced_by IS NOT NULL AND replaced_at >= uploaded_at))
);

CREATE UNIQUE INDEX employee_profile_photo_current
  ON employee_profile_photos (employee_record_id) WHERE replaced_at IS NULL;
CREATE INDEX employee_profile_photo_history
  ON employee_profile_photos (employee_record_id, uploaded_at DESC);

CREATE TRIGGER employee_profile_photo_update_guard
BEFORE UPDATE ON employee_profile_photos
WHEN NEW.id <> OLD.id OR NEW.employee_record_id <> OLD.employee_record_id OR NEW.object_key <> OLD.object_key
  OR NEW.content_type <> OLD.content_type OR NEW.byte_size <> OLD.byte_size OR NEW.sha256 <> OLD.sha256
  OR NEW.uploaded_by <> OLD.uploaded_by OR NEW.uploaded_at <> OLD.uploaded_at OR NEW.is_synthetic <> OLD.is_synthetic
  OR NOT (NEW.replaced_by IS OLD.replaced_by AND NEW.replaced_at IS OLD.replaced_at
    OR OLD.replaced_by IS NULL AND OLD.replaced_at IS NULL AND NEW.replaced_by IS NOT NULL AND NEW.replaced_at >= OLD.uploaded_at)
BEGIN
  SELECT RAISE(ABORT, 'invalid_employee_profile_photo_update');
END;

CREATE TRIGGER employee_profile_photo_insert_guard
BEFORE INSERT ON employee_profile_photos
WHEN NOT EXISTS (SELECT 1 FROM employee_records WHERE id = NEW.employee_record_id)
BEGIN
  SELECT RAISE(ABORT, 'employee_profile_photo_requires_employee');
END;

UPDATE privacy_data_inventory
SET source_table = 'users, employee_records, employee_profile_photos',
    purpose = 'Authenticate and authorize staff access and manage private employee profile photographs'
WHERE record_type = 'staff';
