ALTER TABLE privacy_data_inventory RENAME TO privacy_data_inventory_before_rms;

CREATE TABLE privacy_data_inventory (
  id TEXT PRIMARY KEY,
  record_type TEXT NOT NULL UNIQUE CHECK (record_type IN ('reservation', 'feedback', 'staff', 'payment_evidence')),
  source_table TEXT NOT NULL,
  purpose TEXT NOT NULL,
  contains_personal_data INTEGER NOT NULL CHECK (contains_personal_data IN (0, 1)),
  access_class TEXT NOT NULL CHECK (access_class IN (
    'reservation_roles', 'feedback_roles', 'employee_owner_manager', 'reception_upload_owner_manager_review'
  )),
  retention_class TEXT NOT NULL CHECK (retention_class IN ('approved_policy_required', 'manual_owner_disposition'))
);

INSERT INTO privacy_data_inventory (id, record_type, source_table, purpose, contains_personal_data, access_class, retention_class)
SELECT id, record_type, source_table, purpose, contains_personal_data,
  CASE record_type
    WHEN 'reservation' THEN 'reservation_roles'
    WHEN 'feedback' THEN 'feedback_roles'
    ELSE 'employee_owner_manager'
  END,
  'approved_policy_required'
FROM privacy_data_inventory_before_rms;

INSERT INTO privacy_data_inventory
  (id, record_type, source_table, purpose, contains_personal_data, access_class, retention_class)
VALUES
  ('payment_evidence', 'payment_evidence', 'bill_payment_evidence, payment_evidence_legal_holds',
    'Privately review synthetic transfer-slip evidence and resolve payment disputes; uploaded evidence alone is not proof of funds',
    1, 'reception_upload_owner_manager_review', 'manual_owner_disposition');

DROP TABLE privacy_data_inventory_before_rms;
