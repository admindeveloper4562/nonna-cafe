import { Hono } from "hono";
import {
  DailyMetricImportResultSchema,
  DailyMetricApprovalInputSchema,
  DailyMetricListSchema,
  DailyMetricMutationSchema,
  DailyMetricPreviewSchema,
  DailyMetricRangeSchema,
  DailyMetricRevisionListSchema,
  DailyMetricWriteSchema,
  type DailyMetricValues,
} from "../../packages/contracts/src";
import { parseDailyMetricsCsv } from "../metrics/parse-daily-metrics-csv";
import { apiFailure, getActor, hasCapability, type RequestContext, type RequestEnvironment, validCsrf } from "./auth";

export const dailyMetricsApi = new Hono<RequestEnvironment>();
const csvLimit = 64 * 1024;

type MetricRow = DailyMetricValues & {
  businessDate: string; currentRevision: number; approvedRevision: number | null; approvalState: "pending" | "approved";
  entryMethod: "manual" | "csv_import"; sourceSha256: string | null; createdAt: string; approvedAt: string | null;
};

dailyMetricsApi.get("/admin/metrics/daily", async (context) => {
  context.header("Cache-Control", "no-store");
  const access = await requireAccess(context, "metrics:read");
  if (access instanceof Response) return access;
  const parsed = DailyMetricRangeSchema.safeParse({ from: context.req.query("from"), to: context.req.query("to") });
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid date range of up to 93 days.", 400);
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const rows = await db.prepare(`${metricSelect}
      WHERE metric.business_date >= ? AND metric.business_date <= ?
      ORDER BY metric.business_date DESC LIMIT 93`)
      .bind(parsed.data.from, parsed.data.to).all<MetricRow>();
    return context.json(DailyMetricListSchema.parse({ records: rows.results.map(toRecord) }));
  } catch {
    return unavailable(context);
  }
});

dailyMetricsApi.get("/admin/metrics/daily/:date/revisions", async (context) => {
  context.header("Cache-Control", "no-store");
  const access = await requireAccess(context, "metrics:read");
  if (access instanceof Response) return access;
  const date = context.req.param("date");
  if (!validDate(date)) return apiFailure(context, "INVALID_REQUEST", "Choose a valid Asia/Bangkok business date.", 400);
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const result = await db.prepare(`SELECT revision.revenue_satang AS revenueSatang, revision.guests,
      revision.transactions, revision.food_revenue_satang AS foodRevenueSatang,
      revision.beverage_revenue_satang AS beverageRevenueSatang, revision.ad_cost_satang AS adCostSatang,
      revision.operating_expense_satang AS operatingExpenseSatang, revision.value_basis AS valueBasis,
      revision.source_type AS sourceType, revision.source_reference AS sourceReference,
      revision.verification_state AS verificationState, revision.revision, revision.approval_state AS approvalState,
      revision.entry_method AS entryMethod, revision.source_sha256 AS sourceSha256,
      revision.created_at AS createdAt, revision.approved_at AS approvedAt
      FROM daily_metrics metric JOIN daily_metric_revisions revision ON revision.daily_metric_id = metric.id
      WHERE metric.business_date = ? ORDER BY revision.revision DESC LIMIT 50`).bind(date).all<Record<string, unknown>>();
    const revisions = result.results.map((row) => ({
      ...row,
      completeness: row.revenueSatang !== null && row.guests !== null && row.transactions !== null && row.adCostSatang !== null ? "complete" : "partial",
    }));
    return context.json(DailyMetricRevisionListSchema.parse({ businessDate: date, revisions }));
  } catch {
    return unavailable(context);
  }
});

dailyMetricsApi.put("/admin/metrics/daily/:date", async (context) => {
  context.header("Cache-Control", "no-store");
  const access = await requireAccess(context, "metrics:write", true);
  if (access instanceof Response) return access;
  const date = context.req.param("date");
  const input = DailyMetricWriteSchema.safeParse(await readJson(context, 16 * 1024));
  if (!validDate(date) || !input.success) return apiFailure(context, "INVALID_REQUEST", "ตรวจสอบวันที่และข้อมูลยอดประจำวันอีกครั้ง", 422, input.success ? undefined : fields(input.error.issues));
  if (!context.env.DB) return unavailable(context);
  const expected = input.data.expectedRevision;
  const next = expected + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const db = context.env.DB;
  try {
    const statements: D1PreparedStatement[] = [];
    if (expected === 0) statements.push(db.prepare(`INSERT INTO daily_metrics (id, business_date, current_revision, created_at, updated_at)
      VALUES (?, ?, 1, ?, ?)`).bind(id, date, now, now));
    statements.push(db.prepare(`INSERT INTO daily_metric_revisions (
      daily_metric_id, revision, revenue_satang, guests, transactions, food_revenue_satang,
      beverage_revenue_satang, ad_cost_satang, operating_expense_satang, value_basis, source_type,
      source_reference, verification_state, approval_state, entry_method, import_id, source_sha256,
      actor_id, created_at
    ) SELECT (SELECT id FROM daily_metrics WHERE business_date = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'manual', NULL, NULL, ?, ?
      WHERE EXISTS (SELECT 1 FROM daily_metrics WHERE business_date = ? AND current_revision = ?)`)
      .bind(date, next, ...valueBindings(input.data), access.user.id, now, date, expected === 0 ? next : expected));
    if (expected > 0) statements.push(db.prepare(`UPDATE daily_metrics SET current_revision = ?, updated_at = ?
      WHERE business_date = ? AND current_revision = ? AND EXISTS (
        SELECT 1 FROM daily_metric_revisions revision WHERE revision.daily_metric_id = daily_metrics.id AND revision.revision = ?
      )`).bind(next, now, date, expected, next));
    statements.push(db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'metrics.daily.saved', 'daily_metric', id, ?, ?, json_object('businessDate', ?, 'revision', ?)
      FROM daily_metrics WHERE business_date = ? AND current_revision = ?`)
      .bind(crypto.randomUUID(), access.user.id, context.get("requestId"), now, date, next, date, next));
    const results = await db.batch(statements);
    const updateIndex = expected === 0 ? -1 : 1;
    if (updateIndex >= 0 && results[updateIndex]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "ข้อมูลถูกแก้ไขแล้ว กรุณาโหลดระเบียนล่าสุดก่อนบันทึก", 409);
    const record = await readCurrent(db, date);
    if (!record) return unavailable(context);
    return context.json(DailyMetricMutationSchema.parse({ record }), 200);
  } catch {
    try {
      const existing = await db.prepare("SELECT id FROM daily_metrics WHERE business_date = ?").bind(date).first();
      return existing
        ? apiFailure(context, "CONFLICT", "วันที่นี้มีระเบียนแล้ว กรุณาโหลดระเบียนล่าสุดก่อนแก้ไข", 409)
        : unavailable(context);
    } catch { return unavailable(context); }
  }
});

dailyMetricsApi.post("/admin/metrics/daily/:date/approve", async (context) => {
  context.header("Cache-Control", "no-store");
  const access = await requireAccess(context, "metrics:write", true);
  if (access instanceof Response) return access;
  if (access.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only an owner can approve daily financial records.", 403);
  const date = context.req.param("date");
  const input = DailyMetricApprovalInputSchema.safeParse(await readJson(context, 2048));
  if (!validDate(date) || !input.success) return apiFailure(context, "INVALID_REQUEST", "The date or revision is invalid.", 422);
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const revision = input.data.expectedRevision;
  const now = new Date().toISOString();
  try {
    const result = await db.batch([
      db.prepare(`UPDATE daily_metric_revisions SET approval_state = 'approved', approved_by = ?, approved_at = ?
        WHERE daily_metric_id = (SELECT id FROM daily_metrics WHERE business_date = ? AND current_revision = ?)
          AND revision = ? AND approval_state = 'pending'`)
        .bind(access.user.id, now, date, revision, revision),
      db.prepare(`UPDATE daily_metrics SET approved_revision = ?, updated_at = ?
        WHERE business_date = ? AND current_revision = ? AND EXISTS (
          SELECT 1 FROM daily_metric_revisions revision WHERE revision.daily_metric_id = daily_metrics.id
            AND revision.revision = ? AND revision.approval_state = 'approved'
        ) AND approved_revision IS NOT ?`).bind(revision, now, date, revision, revision, revision),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'metrics.daily.approved', 'daily_metric', id, ?, ?, json_object('businessDate', ?, 'revision', ?)
        FROM daily_metrics WHERE business_date = ? AND approved_revision = ?`)
        .bind(crypto.randomUUID(), access.user.id, context.get("requestId"), now, date, revision, date, revision),
    ]);
    if (result[1]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Only the latest pending revision can be approved. Reload the record and review it again.", 409);
    const record = await readCurrent(db, date);
    if (!record) return unavailable(context);
    return context.json(DailyMetricMutationSchema.parse({ record }));
  } catch {
    return unavailable(context);
  }
});

dailyMetricsApi.post("/admin/metrics/import/preview", async (context) => {
  context.header("Cache-Control", "no-store");
  const access = await requireAccess(context, "metrics:write", true);
  if (access instanceof Response) return access;
  const body = await readJson(context, csvLimit + 2048);
  const csv = body && typeof body === "object" && typeof (body as { csv?: unknown }).csv === "string" ? (body as { csv: string }).csv : "";
  if (!csv || new TextEncoder().encode(csv).byteLength > csvLimit) return apiFailure(context, "PAYLOAD_TOO_LARGE", "CSV must contain between 1 and 100 rows and be at most 64 KiB.", 413);
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const parsed = parseDailyMetricsCsv(csv);
    const errors: Array<{ row: number; code: "invalid_row" | "duplicate_date" | "date_already_recorded" | "duplicate_import" }> = [...parsed.errors];
    const existing = await existingDates(db, parsed.rows.map((row) => row.businessDate));
    parsed.rows.forEach((row, index) => {
      if (existing.has(row.businessDate)) errors.push({ row: parsed.rowNumbers[index]!, code: "date_already_recorded" });
    });
    const hash = await sha256(csv);
    if (await db.prepare("SELECT 1 AS found FROM daily_metric_imports WHERE file_sha256 = ?").bind(hash).first()) {
      errors.push({ row: 1, code: "duplicate_import" });
    }
    return context.json(DailyMetricPreviewSchema.parse({ sha256: hash, valid: errors.length === 0 && parsed.rows.length > 0, rows: parsed.rows, errors }));
  } catch {
    return unavailable(context);
  }
});

dailyMetricsApi.post("/admin/metrics/import/commit", async (context) => {
  context.header("Cache-Control", "no-store");
  const access = await requireAccess(context, "metrics:write", true);
  if (access instanceof Response) return access;
  const body = await readJson(context, csvLimit + 4096);
  const csv = body && typeof body === "object" && typeof (body as { csv?: unknown }).csv === "string" ? (body as { csv: string }).csv : "";
  const suppliedHash = body && typeof body === "object" && typeof (body as { sha256?: unknown }).sha256 === "string" ? (body as { sha256: string }).sha256 : "";
  if (!csv || new TextEncoder().encode(csv).byteLength > csvLimit) return apiFailure(context, "PAYLOAD_TOO_LARGE", "CSV must contain between 1 and 100 rows and be at most 64 KiB.", 413);
  const hash = await sha256(csv);
  if (suppliedHash !== hash) return apiFailure(context, "CONFLICT", "The CSV changed after preview. Preview the file again before importing.", 409);
  const parsed = parseDailyMetricsCsv(csv);
  const db = context.env.DB;
  if (!db) return unavailable(context);
  let existing: Set<string>;
  let imported: { found: number } | null;
  try {
    existing = await existingDates(db, parsed.rows.map((row) => row.businessDate));
    imported = await db.prepare("SELECT 1 AS found FROM daily_metric_imports WHERE file_sha256 = ?").bind(hash).first<{ found: number }>();
  } catch { return unavailable(context); }
  if (parsed.errors.length || !parsed.rows.length || existing.size || imported) return apiFailure(context, "CONFLICT", "The import is no longer valid. Preview the file and resolve the reported rows.", 409);

  const importId = crypto.randomUUID();
  const now = new Date().toISOString();
  const statements = [db.prepare(`INSERT INTO daily_metric_imports (id, file_sha256, row_count, actor_id, request_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).bind(importId, hash, parsed.rows.length, access.user.id, context.get("requestId"), now)];
  for (const row of parsed.rows) {
    const metricId = crypto.randomUUID();
    statements.push(db.prepare(`INSERT INTO daily_metrics (id, business_date, current_revision, created_at, updated_at)
      VALUES (?, ?, 1, ?, ?)` ).bind(metricId, row.businessDate, now, now));
    statements.push(db.prepare(`INSERT INTO daily_metric_revisions (
      daily_metric_id, revision, revenue_satang, guests, transactions, food_revenue_satang,
      beverage_revenue_satang, ad_cost_satang, operating_expense_satang, value_basis, source_type,
      source_reference, verification_state, approval_state, entry_method, import_id, source_sha256,
      actor_id, created_at
    ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'csv_import', ?, ?, ?, ?)`)
      .bind(metricId, ...valueBindings(row), importId, hash, access.user.id, now));
    statements.push(db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      VALUES (?, ?, 'metrics.daily.imported', 'daily_metric', ?, ?, ?, json_object('businessDate', ?, 'revision', 1, 'importId', ?))`)
      .bind(crypto.randomUUID(), access.user.id, metricId, context.get("requestId"), now, row.businessDate, importId));
  }
  try {
    await db.batch(statements);
    return context.json(DailyMetricImportResultSchema.parse({ importId, rowCount: parsed.rows.length, sha256: hash }), 201);
  } catch {
    try {
      const [dateConflict, importConflict] = await Promise.all([
        existingDates(db, parsed.rows.map((row) => row.businessDate)),
        db.prepare("SELECT 1 AS found FROM daily_metric_imports WHERE file_sha256 = ?").bind(hash).first(),
      ]);
      return dateConflict.size || importConflict
        ? apiFailure(context, "CONFLICT", "A date or import was recorded while this file was being committed. Nothing from this import was saved.", 409)
        : unavailable(context);
    } catch { return unavailable(context); }
  }
});

const metricSelect = `SELECT metric.business_date AS businessDate, metric.current_revision AS currentRevision,
  metric.approved_revision AS approvedRevision, revision.revenue_satang AS revenueSatang,
  revision.guests, revision.transactions, revision.food_revenue_satang AS foodRevenueSatang,
  revision.beverage_revenue_satang AS beverageRevenueSatang, revision.ad_cost_satang AS adCostSatang,
  revision.operating_expense_satang AS operatingExpenseSatang, revision.value_basis AS valueBasis,
  revision.source_type AS sourceType, revision.source_reference AS sourceReference,
  revision.verification_state AS verificationState, revision.approval_state AS approvalState,
  revision.entry_method AS entryMethod, revision.source_sha256 AS sourceSha256,
  revision.created_at AS createdAt, revision.approved_at AS approvedAt
  FROM daily_metrics metric JOIN daily_metric_revisions revision
    ON revision.daily_metric_id = metric.id AND revision.revision = metric.current_revision`;

async function readCurrent(db: D1Database, date: string) {
  const row = await db.prepare(`${metricSelect} WHERE metric.business_date = ?`).bind(date).first<MetricRow>();
  return row ? toRecord(row) : null;
}

function toRecord(row: MetricRow) {
  return {
    ...row,
    completeness: row.revenueSatang !== null && row.guests !== null && row.transactions !== null && row.adCostSatang !== null ? "complete" as const : "partial" as const,
  };
}

function valueBindings(value: DailyMetricValues) {
  return [value.revenueSatang, value.guests, value.transactions, value.foodRevenueSatang, value.beverageRevenueSatang,
    value.adCostSatang, value.operatingExpenseSatang, value.valueBasis, value.sourceType, value.sourceReference, value.verificationState];
}

async function requireAccess(context: RequestContext, capability: string, csrf = false) {
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to manage daily business metrics.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot access daily business metrics.", 403);
  if (csrf && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

async function readJson(context: RequestContext, limit: number): Promise<unknown> {
  const length = Number(context.req.header("content-length"));
  if (Number.isFinite(length) && length > limit) return null;
  const stream = context.req.raw.body;
  if (!stream) return null;
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } catch { return null; }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown; }
  catch { return null; }
}

async function existingDates(db: D1Database, dates: string[]) {
  if (!dates.length) return new Set<string>();
  const placeholders = dates.map(() => "?").join(",");
  const result = await db.prepare(`SELECT business_date AS businessDate FROM daily_metrics WHERE business_date IN (${placeholders})`)
    .bind(...dates).all<{ businessDate: string }>();
  return new Set(result.results.map((row) => row.businessDate));
}

function fields(issues: Array<{ path: PropertyKey[]; message: string }>) {
  const result: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "record");
    (result[key] ??= []).push(issue.message);
  }
  return result;
}

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00.000Z`))
    && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
}

async function sha256(value: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function unavailable(context: RequestContext) {
  return apiFailure(context, "SERVICE_UNAVAILABLE", "Daily business metrics are temporarily unavailable.", 503);
}
