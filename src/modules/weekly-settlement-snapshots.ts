import { PreparedWeeklySettlementReportSchema, type PreparedWeeklySettlementReport } from "../../packages/contracts/src";
import { buildWeeklySettlementReport } from "./admin-reports";
import { isolatedSyntheticOperationAuthorized, type RuntimeEnvironment } from "../runtime/environment-policy";

export const weeklySettlementCron = "15 17 * * 0";
const bangkokOffsetMs = 7 * 60 * 60 * 1000;
const dayMs = 24 * 60 * 60 * 1000;

type ScheduledReportEvent = { scheduledTime: number; cron: string };
type ScheduledReportEnvironment = RuntimeEnvironment & { DB?: D1Database };
type SnapshotRow = {
  weekStartDate: string;
  weekEndDate: string;
  preparedAt: string;
  scheduledTime: string;
  cronExpression: string;
  reportJson: string;
};

export function previousBangkokWeek(scheduledTime: number) {
  if (!Number.isSafeInteger(scheduledTime) || scheduledTime < 0) throw new RangeError("invalid_scheduled_time");
  const ict = new Date(scheduledTime + bangkokOffsetMs);
  const mondayOffset = (ict.getUTCDay() + 6) % 7;
  const currentWeekMonday = Date.UTC(ict.getUTCFullYear(), ict.getUTCMonth(), ict.getUTCDate() - mondayOffset);
  const start = currentWeekMonday - 7 * dayMs;
  return {
    weekStartDate: new Date(start).toISOString().slice(0, 10),
    weekEndDate: new Date(start + 6 * dayMs).toISOString().slice(0, 10),
  };
}

export async function prepareWeeklySettlementSnapshot(
  db: D1Database,
  event: ScheduledReportEvent,
  preparedAt = new Date().toISOString(),
): Promise<PreparedWeeklySettlementReport> {
  if (event.cron !== weeklySettlementCron) throw new Error("unexpected_weekly_report_schedule");
  const { weekStartDate, weekEndDate } = previousBangkokWeek(event.scheduledTime);
  const select = () => db.prepare(`SELECT week_start_date AS weekStartDate, week_end_date AS weekEndDate,
    prepared_at AS preparedAt, scheduled_time AS scheduledTime, cron_expression AS cronExpression,
    report_json AS reportJson FROM weekly_settlement_report_snapshots WHERE week_start_date = ?`)
    .bind(weekStartDate).first<SnapshotRow>();

  const existing = await select();
  if (existing) return parseSnapshot(existing);

  const snapshot = PreparedWeeklySettlementReportSchema.parse({
    weekStartDate,
    weekEndDate,
    preparedAt,
    scheduledTime: new Date(event.scheduledTime).toISOString(),
    cronExpression: event.cron,
    report: await buildWeeklySettlementReport(db, weekStartDate, weekEndDate, preparedAt),
  });
  await db.prepare(`INSERT INTO weekly_settlement_report_snapshots
    (week_start_date, week_end_date, prepared_at, scheduled_time, cron_expression, report_json)
    SELECT ?, ?, ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM weekly_settlement_report_snapshots WHERE week_start_date = ?)`)
    .bind(weekStartDate, weekEndDate, preparedAt, snapshot.scheduledTime, event.cron,
      JSON.stringify(snapshot.report), weekStartDate)
    .run();

  const persisted = await select();
  if (!persisted) throw new Error("weekly_settlement_snapshot_not_persisted");
  return parseSnapshot(persisted);
}

export async function handleWeeklySettlementScheduled(
  event: ScheduledReportEvent,
  environment: ScheduledReportEnvironment,
) {
  if (event.cron !== weeklySettlementCron) return;
  // This job prepares a synthetic snapshot only. It runs only in disposable synthetic test scope.
  if (!isolatedSyntheticOperationAuthorized(environment)) return;
  if (!environment.DB) throw new Error("weekly_settlement_database_unavailable");
  try {
    await prepareWeeklySettlementSnapshot(environment.DB, event);
  } catch {
    throw new Error("weekly_settlement_report_snapshot_failed");
  }
}

function parseSnapshot(row: SnapshotRow) {
  return PreparedWeeklySettlementReportSchema.parse({
    weekStartDate: row.weekStartDate,
    weekEndDate: row.weekEndDate,
    preparedAt: row.preparedAt,
    scheduledTime: row.scheduledTime,
    cronExpression: row.cronExpression,
    report: JSON.parse(row.reportJson) as unknown,
  });
}
