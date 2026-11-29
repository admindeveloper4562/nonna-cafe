CREATE TABLE employee_id_sequences (
  prefix TEXT PRIMARY KEY CHECK (prefix IN ('S', 'R', 'C', 'M', 'O')),
  next_number INTEGER NOT NULL CHECK (next_number > 0)
);

INSERT INTO employee_id_sequences (prefix, next_number) VALUES
  ('S', 1), ('R', 1), ('C', 1), ('M', 1), ('O', 1);

CREATE TABLE employee_records (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE REFERENCES users(id),
  supervisor_user_id TEXT REFERENCES users(id),
  employee_id TEXT NOT NULL UNIQUE,
  classification TEXT NOT NULL CHECK (classification IN ('S', 'R', 'C', 'M', 'O')),
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 160),
  nickname TEXT CHECK (nickname IS NULL OR length(trim(nickname)) <= 80),
  email TEXT NOT NULL UNIQUE,
  phone TEXT CHECK (phone IS NULL OR length(trim(phone)) <= 40),
  position TEXT NOT NULL CHECK (length(trim(position)) BETWEEN 1 AND 120),
  employment_started_on TEXT CHECK (employment_started_on IS NULL OR date(employment_started_on) IS NOT NULL),
  internal_notes TEXT CHECK (internal_notes IS NULL OR length(internal_notes) <= 1000),
  employment_status TEXT NOT NULL DEFAULT 'active'
    CHECK (employment_status IN ('active', 'sick_leave', 'vacation_leave', 'resigned', 'suspended')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (substr(employee_id, 1, 1) = classification AND length(employee_id) >= 4
    AND substr(employee_id, 2) NOT GLOB '*[^0-9]*')
);

CREATE INDEX employee_records_supervisor_status ON employee_records (supervisor_user_id, employment_status, full_name);
CREATE INDEX employee_records_classification_status ON employee_records (classification, employment_status, full_name);

CREATE TABLE employee_id_history (
  id TEXT PRIMARY KEY,
  employee_record_id TEXT NOT NULL REFERENCES employee_records(id),
  display_id TEXT NOT NULL UNIQUE,
  classification TEXT NOT NULL CHECK (classification IN ('S', 'R', 'C', 'M', 'O')),
  assigned_at TEXT NOT NULL,
  retired_at TEXT,
  retired_reason TEXT CHECK (retired_reason IS NULL OR length(retired_reason) <= 240),
  CHECK ((retired_at IS NULL AND retired_reason IS NULL) OR retired_at IS NOT NULL)
);

CREATE UNIQUE INDEX employee_id_history_current ON employee_id_history (employee_record_id) WHERE retired_at IS NULL;
CREATE INDEX employee_id_history_employee_time ON employee_id_history (employee_record_id, assigned_at DESC);

INSERT INTO role_permissions (role, capability) VALUES
  ('manager', 'employees:read'), ('manager', 'employees:write');

UPDATE privacy_data_inventory
SET source_table = 'users, employee_records',
    purpose = 'Manage employee roster and authenticate authorized staff access'
WHERE record_type = 'staff';
