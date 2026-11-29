CREATE TABLE daily_metric_imports (
  id TEXT PRIMARY KEY,
  file_sha256 TEXT NOT NULL UNIQUE CHECK (length(file_sha256) = 64),
  row_count INTEGER NOT NULL CHECK (row_count BETWEEN 1 AND 100),
  actor_id TEXT NOT NULL REFERENCES users(id),
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE daily_metrics (
  id TEXT PRIMARY KEY,
  business_date TEXT NOT NULL UNIQUE CHECK (
    length(business_date) = 10 AND date(business_date) = business_date
  ),
  current_revision INTEGER NOT NULL CHECK (current_revision > 0),
  approved_revision INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE daily_metric_revisions (
  daily_metric_id TEXT NOT NULL REFERENCES daily_metrics(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  revenue_satang INTEGER CHECK (revenue_satang IS NULL OR revenue_satang >= 0),
  guests INTEGER CHECK (guests IS NULL OR guests >= 0),
  transactions INTEGER CHECK (transactions IS NULL OR transactions >= 0),
  food_revenue_satang INTEGER CHECK (food_revenue_satang IS NULL OR food_revenue_satang >= 0),
  beverage_revenue_satang INTEGER CHECK (beverage_revenue_satang IS NULL OR beverage_revenue_satang >= 0),
  ad_cost_satang INTEGER CHECK (ad_cost_satang IS NULL OR ad_cost_satang >= 0),
  operating_expense_satang INTEGER CHECK (operating_expense_satang IS NULL OR operating_expense_satang >= 0),
  value_basis TEXT NOT NULL CHECK (value_basis IN ('actual', 'estimated', 'projected', 'synthetic')),
  source_type TEXT NOT NULL CHECK (source_type IN ('pos', 'accounting', 'bank', 'manual', 'other')),
  source_reference TEXT NOT NULL CHECK (length(trim(source_reference)) BETWEEN 1 AND 300),
  verification_state TEXT NOT NULL CHECK (verification_state IN ('unverified', 'verified', 'estimated')),
  approval_state TEXT NOT NULL DEFAULT 'pending' CHECK (approval_state IN ('pending', 'approved')),
  entry_method TEXT NOT NULL CHECK (entry_method IN ('manual', 'csv_import')),
  import_id TEXT REFERENCES daily_metric_imports(id) ON DELETE RESTRICT,
  source_sha256 TEXT CHECK (source_sha256 IS NULL OR length(source_sha256) = 64),
  actor_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  PRIMARY KEY (daily_metric_id, revision),
  CHECK ((value_basis = 'estimated' AND verification_state = 'estimated') OR value_basis <> 'estimated'),
  CHECK (value_basis <> 'synthetic' OR verification_state <> 'verified'),
  CHECK (
    (approval_state = 'approved' AND approved_by IS NOT NULL AND approved_at IS NOT NULL)
    OR (approval_state = 'pending' AND approved_by IS NULL AND approved_at IS NULL)
  ),
  CHECK (
    (entry_method = 'csv_import' AND import_id IS NOT NULL AND source_sha256 IS NOT NULL)
    OR (entry_method = 'manual' AND import_id IS NULL AND source_sha256 IS NULL)
  )
);

CREATE INDEX daily_metric_revisions_created ON daily_metric_revisions (created_at DESC);
CREATE INDEX daily_metric_revisions_basis ON daily_metric_revisions (value_basis, verification_state, approval_state);

CREATE TRIGGER daily_metrics_current_revision_guard
BEFORE UPDATE OF current_revision ON daily_metrics
WHEN NEW.current_revision > 0 AND NOT EXISTS (
  SELECT 1 FROM daily_metric_revisions revision
  WHERE revision.daily_metric_id = NEW.id AND revision.revision = NEW.current_revision
)
BEGIN
  SELECT RAISE(ABORT, 'daily metric current revision does not exist');
END;

CREATE TRIGGER daily_metrics_approved_revision_guard
BEFORE UPDATE OF approved_revision ON daily_metrics
WHEN NEW.approved_revision IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM daily_metric_revisions revision
  WHERE revision.daily_metric_id = NEW.id AND revision.revision = NEW.approved_revision
    AND revision.approval_state = 'approved'
)
BEGIN
  SELECT RAISE(ABORT, 'daily metric approved revision is not approved');
END;

CREATE TRIGGER daily_metric_revision_snapshot_immutable
BEFORE UPDATE OF revenue_satang, guests, transactions, food_revenue_satang, beverage_revenue_satang,
  ad_cost_satang, operating_expense_satang, value_basis, source_type, source_reference,
  verification_state, entry_method, import_id, source_sha256, actor_id, created_at
ON daily_metric_revisions
BEGIN
  SELECT RAISE(ABORT, 'daily metric revision content is immutable');
END;
