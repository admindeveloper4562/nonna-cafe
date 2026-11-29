UPDATE employee_id_sequences SET next_number = MAX(next_number, 2) WHERE prefix = 'S';

INSERT OR IGNORE INTO employee_records
  (id, supervisor_user_id, employee_id, classification, full_name, nickname, email, phone, position,
   employment_started_on, internal_notes, employment_status, revision, created_at, updated_at)
VALUES
  ('synthetic-employee-carrier', 'dev-manager', 'S001', 'S', 'Synthetic Food Carrier', NULL,
   'synthetic.carrier@nonna.test', NULL, 'Food carrier', '2026-01-01', NULL, 'active', 1,
   '2026-11-29T00:00:00Z', '2026-11-29T00:00:00Z');

INSERT OR IGNORE INTO employee_id_history (id, employee_record_id, display_id, classification, assigned_at)
VALUES ('synthetic-employee-carrier-id-1', 'synthetic-employee-carrier', 'S001', 'S', '2026-11-29T00:00:00Z');
