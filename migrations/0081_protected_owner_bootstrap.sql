CREATE TABLE protected_owner_bootstrap (
  singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  email_hash TEXT NOT NULL CHECK (length(email_hash) = 64 AND email_hash NOT GLOB '*[^a-f0-9]*'),
  requested_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TRIGGER protected_owner_bootstrap_insert_guard
BEFORE INSERT ON protected_owner_bootstrap
WHEN NEW.singleton_id <> 1 OR NEW.completed_at IS NOT NULL OR NOT EXISTS (
  SELECT 1 FROM users user
  JOIN account_auth_credentials credential ON credential.user_id = user.id
  WHERE user.id = NEW.user_id AND user.role = 'owner' AND user.status = 'active'
    AND user.auth_provider = 'development' AND user.is_synthetic = 0
    AND credential.password_hash IS NULL AND credential.password_salt IS NULL
    AND credential.email_verified_at IS NULL AND credential.verified_email_hash IS NULL
    AND NOT EXISTS (SELECT 1 FROM protected_auth_identities identity
      WHERE identity.user_id = user.id AND identity.auth_method = 'email_password')
    AND NOT EXISTS (SELECT 1 FROM protected_auth_identities identity
      JOIN users existing ON existing.id = identity.user_id
      WHERE existing.role = 'owner' AND identity.auth_method = 'email_password'
        AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL)
)
BEGIN
  SELECT RAISE(ABORT, 'protected_owner_bootstrap_scope');
END;

CREATE TRIGGER protected_owner_bootstrap_update_guard
BEFORE UPDATE ON protected_owner_bootstrap
WHEN NEW.singleton_id <> OLD.singleton_id OR NEW.user_id <> OLD.user_id
  OR NEW.email_hash <> OLD.email_hash OR NEW.requested_at <> OLD.requested_at
  OR OLD.completed_at IS NOT NULL OR NEW.completed_at IS NULL
  OR NOT EXISTS (SELECT 1 FROM users user
    JOIN account_auth_credentials credential ON credential.user_id = user.id
    JOIN protected_auth_identities identity ON identity.user_id = user.id
    WHERE user.id = NEW.user_id AND user.role = 'owner' AND user.is_synthetic = 0
      AND identity.auth_method = 'email_password' AND identity.is_synthetic = 0
      AND identity.activated_at IS NOT NULL AND credential.password_hash IS NOT NULL
      AND credential.email_verified_at = NEW.completed_at
      AND credential.verified_email_hash = NEW.email_hash)
BEGIN
  SELECT RAISE(ABORT, 'protected_owner_bootstrap_immutable');
END;

CREATE TRIGGER protected_owner_bootstrap_delete_guard
BEFORE DELETE ON protected_owner_bootstrap
BEGIN
  SELECT RAISE(ABORT, 'protected_owner_bootstrap_immutable');
END;

DROP TRIGGER auth_email_token_insert_guard;
CREATE TRIGGER auth_email_token_insert_guard
BEFORE INSERT ON auth_email_tokens
WHEN NOT EXISTS (
  SELECT 1 FROM users user
  WHERE user.id = NEW.user_id AND user.status = 'active' AND user.auth_provider = 'development'
    AND user.is_synthetic = NEW.is_synthetic
    AND ((NEW.purpose IN ('account_email_verification', 'account_password_recovery')
        AND user.role IN ('owner', 'marketing')
        AND (NEW.is_synthetic = 1 OR EXISTS (
          SELECT 1 FROM account_auth_credentials credential
          WHERE credential.user_id = user.id AND credential.password_hash IS NOT NULL
        ) OR (NEW.purpose = 'account_email_verification' AND user.role = 'owner' AND EXISTS (
          SELECT 1 FROM protected_owner_bootstrap bootstrap
          WHERE bootstrap.user_id = user.id AND bootstrap.email_hash = NEW.email_hash
            AND bootstrap.completed_at IS NULL
        ))))
      OR (NEW.purpose IN ('manager_email_verification', 'manager_pin_recovery')
        AND user.role = 'manager'
        AND EXISTS (SELECT 1 FROM employee_records employee
          WHERE employee.id = NEW.employee_record_id AND employee.user_id = user.id
            AND employee.classification = 'M'
            AND employee.employment_status NOT IN ('resigned', 'suspended'))))
)
BEGIN
  SELECT RAISE(ABORT, 'development_auth_email_token_scope');
END;
