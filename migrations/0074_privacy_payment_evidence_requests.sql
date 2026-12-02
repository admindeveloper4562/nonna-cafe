CREATE TABLE privacy_requests_0074 (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  request_type TEXT NOT NULL CHECK (request_type IN ('access', 'correction', 'delete', 'anonymize', 'offboard', 'revoke_token')),
  record_type TEXT NOT NULL CHECK (record_type IN ('reservation', 'feedback', 'staff', 'payment_evidence')),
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
  CHECK ((request_type = 'correction' AND (correction_json IS NOT NULL OR status IN ('completed', 'denied'))) OR request_type <> 'correction'),
  CHECK (record_type <> 'payment_evidence' OR request_type = 'access')
);

INSERT INTO privacy_requests_0074 SELECT * FROM privacy_requests;

CREATE TABLE privacy_tombstones_0074 (
  id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL CHECK (record_type IN ('reservation', 'feedback', 'staff')),
  target_hash TEXT NOT NULL CHECK (length(target_hash) = 64),
  operation TEXT NOT NULL CHECK (operation IN ('delete', 'anonymize', 'offboard')),
  request_id TEXT NOT NULL UNIQUE REFERENCES privacy_requests_0074(id),
  completed_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  UNIQUE (record_type, target_hash)
);
INSERT INTO privacy_tombstones_0074 SELECT * FROM privacy_tombstones;

CREATE TABLE privacy_token_revocations_0074 (
  id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL CHECK (record_type = 'reservation'),
  target_hash TEXT NOT NULL CHECK (length(target_hash) = 64),
  request_id TEXT NOT NULL UNIQUE REFERENCES privacy_requests_0074(id),
  revoked_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  UNIQUE (record_type, target_hash)
);
INSERT INTO privacy_token_revocations_0074 SELECT * FROM privacy_token_revocations;

DROP TABLE privacy_token_revocations;
DROP TABLE privacy_tombstones;
DROP TABLE privacy_requests;

ALTER TABLE privacy_requests_0074 RENAME TO privacy_requests;
ALTER TABLE privacy_tombstones_0074 RENAME TO privacy_tombstones;
ALTER TABLE privacy_token_revocations_0074 RENAME TO privacy_token_revocations;

CREATE INDEX privacy_requests_queue ON privacy_requests (status, created_at DESC);
CREATE INDEX privacy_requests_target ON privacy_requests (record_type, target_hash, created_at DESC);
CREATE UNIQUE INDEX privacy_request_one_open_per_target ON privacy_requests (record_type, target_hash)
  WHERE status IN ('open', 'approved');
CREATE INDEX privacy_tombstones_type_time ON privacy_tombstones (record_type, completed_at DESC);
