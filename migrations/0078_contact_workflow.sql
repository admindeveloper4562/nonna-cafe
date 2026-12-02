CREATE TABLE contact_inquiries (
  id TEXT PRIMARY KEY,
  public_reference TEXT NOT NULL UNIQUE,
  idempotency_key_hash TEXT NOT NULL UNIQUE CHECK (length(idempotency_key_hash) = 64),
  payload_hash TEXT NOT NULL CHECK (length(payload_hash) = 64),
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en')),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  email TEXT NOT NULL CHECK (length(trim(email)) BETWEEN 3 AND 254),
  topic TEXT NOT NULL CHECK (topic IN ('general', 'reservation', 'event', 'media', 'privacy', 'other')),
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 3000),
  privacy_revision INTEGER NOT NULL CHECK (privacy_revision > 0),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved', 'spam', 'disposed')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  legal_hold INTEGER NOT NULL DEFAULT 0 CHECK (legal_hold IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT,
  retention_eligible_at TEXT,
  disposed_at TEXT,
  disposed_by TEXT REFERENCES users(id),
  disposition_action TEXT CHECK (disposition_action IS NULL OR disposition_action = 'anonymized'),
  CHECK ((status IN ('resolved', 'disposed') AND resolved_at IS NOT NULL AND retention_eligible_at IS NOT NULL)
    OR (status NOT IN ('resolved', 'disposed') AND resolved_at IS NULL AND retention_eligible_at IS NULL)),
  CHECK ((status = 'disposed' AND disposed_at IS NOT NULL AND disposed_by IS NOT NULL AND disposition_action = 'anonymized'
      AND name = 'Disposed' AND email = 'disposed@example.invalid' AND topic = 'other'
      AND message = '[Content removed under retention policy.]')
    OR (status <> 'disposed' AND disposed_at IS NULL AND disposed_by IS NULL AND disposition_action IS NULL))
);

CREATE INDEX contact_inquiries_inbox ON contact_inquiries (status, created_at DESC);
CREATE INDEX contact_inquiries_retention ON contact_inquiries (retention_eligible_at) WHERE status = 'resolved' AND legal_hold = 0;

CREATE TABLE contact_rate_limits (
  identifier_hash TEXT PRIMARY KEY CHECK (length(identifier_hash) = 64),
  window_started_at TEXT NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0)
);

CREATE TRIGGER contact_inquiry_revision_guard
BEFORE UPDATE ON contact_inquiries
WHEN NEW.revision <> OLD.revision + CASE
  WHEN NEW.status <> OLD.status OR NEW.legal_hold <> OLD.legal_hold OR NEW.disposed_at IS NOT OLD.disposed_at THEN 1 ELSE 0 END
BEGIN
  SELECT RAISE(ABORT, 'invalid_contact_inquiry_revision');
END;

CREATE TRIGGER contact_inquiry_submission_immutable
BEFORE UPDATE OF public_reference, idempotency_key_hash, payload_hash, locale, name, email, topic, message, privacy_revision, is_synthetic, created_at
ON contact_inquiries
WHEN NOT (OLD.is_synthetic = 1 AND OLD.status = 'resolved' AND NEW.status = 'disposed'
  AND OLD.legal_hold = 0 AND NEW.legal_hold = 0 AND NEW.name = 'Disposed'
  AND NEW.email = 'disposed@example.invalid' AND NEW.topic = 'other'
  AND NEW.message = '[Content removed under retention policy.]'
  AND NEW.payload_hash = '0000000000000000000000000000000000000000000000000000000000000000'
  AND OLD.retention_eligible_at IS NOT NULL AND OLD.retention_eligible_at <= NEW.disposed_at)
BEGIN
  SELECT RAISE(ABORT, 'contact_submission_is_immutable');
END;

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'contacts:read'), ('manager', 'contacts:manage');
