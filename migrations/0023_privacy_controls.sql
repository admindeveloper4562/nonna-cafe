ALTER TABLE reservation_requests ADD COLUMN status_token_revoked_at TEXT;
ALTER TABLE reservation_requests ADD COLUMN privacy_revision INTEGER NOT NULL DEFAULT 1 CHECK (privacy_revision > 0);

CREATE TABLE retention_policies (
  id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL CHECK (record_type IN ('reservation', 'feedback', 'staff')),
  purpose TEXT NOT NULL CHECK (length(trim(purpose)) BETWEEN 1 AND 240),
  retention_days INTEGER CHECK (retention_days IS NULL OR retention_days BETWEEN 1 AND 36500),
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'active', 'retired')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((state = 'active' AND approved_by IS NOT NULL AND approved_at IS NOT NULL) OR state <> 'active')
);

CREATE UNIQUE INDEX retention_policy_one_active_per_type
  ON retention_policies (record_type, is_synthetic) WHERE state = 'active';

CREATE TABLE privacy_data_inventory (
  id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL UNIQUE CHECK (record_type IN ('reservation', 'feedback', 'staff')),
  source_table TEXT NOT NULL,
  purpose TEXT NOT NULL,
  contains_personal_data INTEGER NOT NULL CHECK (contains_personal_data IN (0, 1))
);

INSERT INTO privacy_data_inventory (id, record_type, source_table, purpose, contains_personal_data) VALUES
  ('reservation_contact', 'reservation', 'reservation_requests', 'Handle reservation requests and service delivery', 1),
  ('customer_feedback', 'feedback', 'customer_feedback', 'Review and respond to submitted feedback', 1),
  ('staff_identity', 'staff', 'users', 'Authenticate and authorize staff access', 1);

CREATE TABLE privacy_requests (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  request_type TEXT NOT NULL CHECK (request_type IN ('access', 'correction', 'delete', 'anonymize', 'offboard', 'revoke_token')),
  record_type TEXT NOT NULL CHECK (record_type IN ('reservation', 'feedback', 'staff')),
  target_id TEXT,
  target_hash TEXT NOT NULL CHECK (length(target_hash) = 64),
  target_revision INTEGER NOT NULL CHECK (target_revision > 0),
  correction_json TEXT CHECK (correction_json IS NULL OR json_valid(correction_json)),
  identity_status TEXT NOT NULL DEFAULT 'pending' CHECK (identity_status IN ('pending', 'verified', 'rejected')),
  verification_method TEXT CHECK (verification_method IS NULL OR verification_method IN ('in_person', 'existing_channel', 'authorized_representative')),
  verified_by TEXT REFERENCES users(id),
  verified_at TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'completed', 'denied')),
  decision_code TEXT CHECK (decision_code IS NULL OR decision_code IN ('approved', 'declined', 'legal_hold', 'policy_unavailable', 'already_processed')),
  assigned_to TEXT REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT,
  CHECK ((request_type = 'offboard' AND record_type = 'staff') OR
    (record_type = 'staff' AND request_type NOT IN ('delete', 'anonymize')) OR
    (request_type <> 'offboard' AND record_type <> 'staff')),
  CHECK ((request_type = 'revoke_token' AND record_type = 'reservation') OR request_type <> 'revoke_token'),
  CHECK ((request_type = 'correction' AND (correction_json IS NOT NULL OR status IN ('completed', 'denied'))) OR request_type <> 'correction')
);

CREATE INDEX privacy_requests_queue ON privacy_requests (status, created_at DESC);
CREATE INDEX privacy_requests_target ON privacy_requests (record_type, target_hash, created_at DESC);
CREATE UNIQUE INDEX privacy_request_one_open_per_target ON privacy_requests (record_type, target_hash)
  WHERE status IN ('open', 'approved');

CREATE TABLE privacy_legal_holds (
  id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL CHECK (record_type IN ('reservation', 'feedback', 'staff')),
  record_id TEXT NOT NULL,
  reason_code TEXT NOT NULL CHECK (reason_code IN ('legal_review', 'dispute', 'regulatory_request', 'other')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  lifted_by TEXT REFERENCES users(id),
  lifted_at TEXT,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  CHECK ((active = 0 AND lifted_by IS NOT NULL AND lifted_at IS NOT NULL) OR active = 1)
);

CREATE INDEX privacy_legal_holds_lookup ON privacy_legal_holds (record_type, record_id, active);
CREATE UNIQUE INDEX privacy_one_active_hold ON privacy_legal_holds (record_type, record_id, is_synthetic) WHERE active = 1;

CREATE TABLE privacy_retention_exceptions (
  id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL CHECK (record_type IN ('reservation', 'feedback', 'staff')),
  record_id TEXT NOT NULL,
  reason_code TEXT NOT NULL CHECK (reason_code IN ('legal_review', 'dispute', 'operational_need', 'other')),
  expires_at TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  approved_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1))
);

CREATE INDEX privacy_retention_exceptions_lookup ON privacy_retention_exceptions (record_type, record_id, active, expires_at);

CREATE TABLE privacy_tombstones (
  id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL CHECK (record_type IN ('reservation', 'feedback', 'staff')),
  target_hash TEXT NOT NULL CHECK (length(target_hash) = 64),
  operation TEXT NOT NULL CHECK (operation IN ('delete', 'anonymize', 'offboard')),
  request_id TEXT NOT NULL UNIQUE REFERENCES privacy_requests(id),
  completed_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  UNIQUE (record_type, target_hash)
);

CREATE INDEX privacy_tombstones_type_time ON privacy_tombstones (record_type, completed_at DESC);

CREATE TABLE privacy_token_revocations (
  id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL CHECK (record_type = 'reservation'),
  target_hash TEXT NOT NULL CHECK (length(target_hash) = 64),
  request_id TEXT NOT NULL UNIQUE REFERENCES privacy_requests(id),
  revoked_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  UNIQUE (record_type, target_hash)
);
