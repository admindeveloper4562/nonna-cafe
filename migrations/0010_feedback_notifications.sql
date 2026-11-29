CREATE TABLE customer_feedback (
  id TEXT PRIMARY KEY,
  public_reference TEXT NOT NULL UNIQUE,
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en')),
  overall_rating INTEGER NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  food_rating INTEGER CHECK (food_rating IS NULL OR food_rating BETWEEN 1 AND 5),
  service_rating INTEGER CHECK (service_rating IS NULL OR service_rating BETWEEN 1 AND 5),
  atmosphere_rating INTEGER CHECK (atmosphere_rating IS NULL OR atmosphere_rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR length(comment) <= 1000),
  notice_version TEXT NOT NULL,
  moderation_state TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_state IN ('pending', 'reviewed', 'spam', 'archived')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX customer_feedback_queue
  ON customer_feedback (moderation_state, created_at DESC);

CREATE TABLE feedback_idempotency (
  idempotency_key_hash TEXT PRIMARY KEY CHECK (length(idempotency_key_hash) = 64),
  payload_hash TEXT NOT NULL CHECK (length(payload_hash) = 64),
  feedback_id TEXT NOT NULL UNIQUE REFERENCES customer_feedback(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX feedback_idempotency_expiry ON feedback_idempotency (expires_at);

CREATE TABLE feedback_rate_limits (
  identifier_hash TEXT PRIMARY KEY CHECK (length(identifier_hash) = 64),
  window_started_at TEXT NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0)
);

ALTER TABLE notification_outbox ADD COLUMN lease_until TEXT;

CREATE TABLE notification_attempts (
  id TEXT PRIMARY KEY,
  outbox_id TEXT NOT NULL REFERENCES notification_outbox(id) ON DELETE RESTRICT,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  state TEXT NOT NULL CHECK (state IN ('sending', 'retry', 'delivered', 'failed')),
  error_code TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  UNIQUE (outbox_id, attempt_number)
);

CREATE INDEX notification_attempts_history ON notification_attempts (outbox_id, attempt_number DESC);

CREATE TABLE notification_provider_events (
  id TEXT PRIMARY KEY,
  outbox_id TEXT NOT NULL REFERENCES notification_outbox(id) ON DELETE RESTRICT,
  event_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL CHECK (event_type IN ('accepted', 'delivered', 'failed', 'retry_scheduled')),
  occurred_at TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(details_json))
);

CREATE INDEX notification_provider_events_outbox ON notification_provider_events (outbox_id, occurred_at);

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'feedback:read'), ('manager', 'feedback:moderate'), ('manager', 'feedback:export'),
  ('manager', 'feedback:aggregate'), ('manager', 'notifications:write'), ('marketing', 'feedback:aggregate');

DELETE FROM role_permissions WHERE role = 'staff' AND capability = 'feedback:read';
