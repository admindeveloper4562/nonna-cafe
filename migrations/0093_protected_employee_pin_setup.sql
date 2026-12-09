ALTER TABLE employee_auth_credentials ADD COLUMN setup_token_hash TEXT
  CHECK (setup_token_hash IS NULL OR (length(setup_token_hash) = 64 AND setup_token_hash NOT GLOB '*[^a-f0-9]*'));
ALTER TABLE employee_auth_credentials ADD COLUMN setup_requested_at TEXT;
ALTER TABLE employee_auth_credentials ADD COLUMN setup_employee_revision INTEGER
  CHECK (setup_employee_revision IS NULL OR setup_employee_revision > 0);

CREATE UNIQUE INDEX employee_auth_setup_token_hash
  ON employee_auth_credentials (setup_token_hash) WHERE setup_token_hash IS NOT NULL;
