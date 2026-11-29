ALTER TABLE users ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0);

CREATE TRIGGER user_account_revision_guard
BEFORE UPDATE OF email, display_name, role, status, auth_provider, provider_subject ON users
WHEN NEW.revision <> OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_user_revision');
END;
