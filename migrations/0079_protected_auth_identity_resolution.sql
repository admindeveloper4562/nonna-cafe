ALTER TABLE users ADD COLUMN is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic IN (0, 1));

CREATE TRIGGER user_synthetic_status_immutable
BEFORE UPDATE OF is_synthetic ON users
WHEN NEW.is_synthetic <> OLD.is_synthetic
BEGIN
  SELECT RAISE(ABORT, 'user_synthetic_status_immutable');
END;

CREATE TABLE protected_auth_identities (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  auth_method TEXT NOT NULL CHECK (auth_method IN ('email_password', 'employee_pin')),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic = 0),
  created_at TEXT NOT NULL,
  activated_at TEXT NOT NULL
);

CREATE TRIGGER protected_auth_identity_insert_guard
BEFORE INSERT ON protected_auth_identities
WHEN NOT EXISTS (
  SELECT 1 FROM users user
  WHERE user.id = NEW.user_id AND user.status = 'active' AND user.is_synthetic = 0
    AND ((NEW.auth_method = 'email_password' AND user.role IN ('owner', 'marketing')
      AND EXISTS (SELECT 1 FROM account_auth_credentials credential
        WHERE credential.user_id = user.id AND credential.password_hash IS NOT NULL
          AND credential.email_verified_at IS NOT NULL AND credential.verified_email_hash IS NOT NULL))
      OR (NEW.auth_method = 'employee_pin' AND user.role IN ('manager', 'staff')
        AND EXISTS (SELECT 1 FROM employee_records employee
          JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
          WHERE employee.user_id = user.id AND employee.employment_status NOT IN ('resigned', 'suspended')
            AND credential.activated_at IS NOT NULL AND credential.pin_hash IS NOT NULL
            AND ((user.role = 'manager' AND employee.classification = 'M')
              OR (user.role = 'staff' AND employee.classification IN ('R', 'C', 'S'))))))
    AND (user.role <> 'manager' OR EXISTS (SELECT 1 FROM account_auth_credentials recovery
      WHERE recovery.user_id = user.id AND recovery.email_verified_at IS NOT NULL
        AND recovery.verified_email_hash IS NOT NULL))
)
BEGIN
  SELECT RAISE(ABORT, 'protected_auth_identity_requires_verified_active_account');
END;

CREATE TRIGGER protected_auth_identity_immutable
BEFORE UPDATE ON protected_auth_identities
BEGIN
  SELECT RAISE(ABORT, 'protected_auth_identity_immutable');
END;
