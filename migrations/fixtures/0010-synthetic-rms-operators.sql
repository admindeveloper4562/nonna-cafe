UPDATE employee_id_sequences SET next_number = MAX(next_number, 2) WHERE prefix IN ('R', 'C');
UPDATE employee_records SET user_id = 'dev-carrier'
WHERE id = 'synthetic-employee-carrier' AND user_id IS NULL;

INSERT OR IGNORE INTO employee_records
  (id, user_id, supervisor_user_id, employee_id, classification, full_name, nickname, email, phone, position,
   employment_started_on, internal_notes, employment_status, revision, created_at, updated_at)
VALUES
  ('synthetic-employee-receptionist', 'dev-staff', 'dev-manager', 'R001', 'R', 'Synthetic Receptionist', NULL,
   'staff@nonna.test', NULL, 'Receptionist', '2026-01-01', NULL, 'active', 1,
   '2026-11-29T00:00:00Z', '2026-11-29T00:00:00Z'),
  ('synthetic-employee-cook', 'dev-cook', 'dev-manager', 'C001', 'C', 'Synthetic Cook', NULL,
   'cook@nonna.test', NULL, 'Cook', '2026-01-01', NULL, 'active', 1,
   '2026-11-29T00:00:00Z', '2026-11-29T00:00:00Z');

INSERT OR IGNORE INTO employee_id_history (id, employee_record_id, display_id, classification, assigned_at)
VALUES
  ('synthetic-employee-receptionist-id-1', 'synthetic-employee-receptionist', 'R001', 'R', '2026-11-29T00:00:00Z'),
  ('synthetic-employee-cook-id-1', 'synthetic-employee-cook', 'C001', 'C', '2026-11-29T00:00:00Z');
