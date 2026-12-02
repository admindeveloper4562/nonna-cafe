CREATE TABLE weekly_settlement_report_snapshots (
  week_start_date TEXT PRIMARY KEY
    CHECK (date(week_start_date) IS NOT NULL AND strftime('%Y-%m-%d', week_start_date) = week_start_date)
    CHECK (strftime('%w', week_start_date) = '1'),
  week_end_date TEXT NOT NULL
    CHECK (week_end_date = date(week_start_date, '+6 days')),
  prepared_at TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  cron_expression TEXT NOT NULL CHECK (cron_expression = '15 17 * * 0'),
  report_json TEXT NOT NULL CHECK (
    json_valid(report_json)
    AND json_extract(report_json, '$.type') IS 'settlement'
    AND json_extract(report_json, '$.basis') IS 'synthetic'
    AND json_extract(report_json, '$.reportVersion') IS '0.1.0'
    AND json_extract(report_json, '$.period.from') IS week_start_date
    AND json_extract(report_json, '$.period.to') IS week_end_date
    AND json_extract(report_json, '$.period.granularity') IS 'weekly'
    AND json_extract(report_json, '$.period.timeZone') IS 'Asia/Bangkok'
    AND json_extract(report_json, '$.generatedAt') IS prepared_at
  )
);

CREATE TRIGGER weekly_settlement_report_snapshot_immutable_update
BEFORE UPDATE ON weekly_settlement_report_snapshots
BEGIN
  SELECT RAISE(ABORT, 'immutable_weekly_settlement_report_snapshot');
END;

CREATE TRIGGER weekly_settlement_report_snapshot_immutable_insert
BEFORE INSERT ON weekly_settlement_report_snapshots
WHEN EXISTS (
  SELECT 1 FROM weekly_settlement_report_snapshots
  WHERE week_start_date = NEW.week_start_date
)
BEGIN
  SELECT RAISE(ABORT, 'immutable_weekly_settlement_report_snapshot');
END;

CREATE TRIGGER weekly_settlement_report_snapshot_immutable_delete
BEFORE DELETE ON weekly_settlement_report_snapshots
BEGIN
  SELECT RAISE(ABORT, 'immutable_weekly_settlement_report_snapshot');
END;
