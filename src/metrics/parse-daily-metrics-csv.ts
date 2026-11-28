import { DailyMetricCsvRowSchema, type DailyMetricCsvRow } from "../../packages/contracts/src";

const columns = ["business_date", "revenue_satang", "guests", "transactions", "food_revenue_satang", "beverage_revenue_satang", "ad_cost_satang", "operating_expense_satang", "value_basis", "source_type", "source_reference", "verification_state"];
const numericFields = new Set(["revenue_satang", "guests", "transactions", "food_revenue_satang", "beverage_revenue_satang", "ad_cost_satang", "operating_expense_satang"]);
type CsvError = { row: number; code: "invalid_row" | "duplicate_date" };

export function parseDailyMetricsCsv(input: string): { rows: DailyMetricCsvRow[]; rowNumbers: number[]; errors: CsvError[] } {
  const cells = parseRows(input);
  if (!cells || cells.length < 2 || cells.length > 101 || cells[0]?.join(",") !== columns.join(",")) {
    return { rows: [], rowNumbers: [], errors: [{ row: 1, code: "invalid_row" }] };
  }
  const rows: DailyMetricCsvRow[] = [];
  const rowNumbers: number[] = [];
  const errors: CsvError[] = [];
  const dates = new Set<string>();
  for (let index = 1; index < cells.length; index++) {
    const row = cells[index]!;
    const rowNumber = index + 1;
    if (row.length !== columns.length) { errors.push({ row: rowNumber, code: "invalid_row" }); continue; }
    const raw = Object.fromEntries(columns.map((column, field) => [column, row[field]!.trim()]));
    const candidate: Record<string, unknown> = { businessDate: raw.business_date };
    for (const field of numericFields) {
      const value = raw[field]!;
      candidate[toCamel(field)] = value === "" ? null : /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : Number.NaN;
    }
    candidate.valueBasis = raw.value_basis;
    candidate.sourceType = raw.source_type;
    candidate.sourceReference = raw.source_reference;
    candidate.verificationState = raw.verification_state;
    const parsed = DailyMetricCsvRowSchema.safeParse(candidate);
    if (!parsed.success) { errors.push({ row: rowNumber, code: "invalid_row" }); continue; }
    if (dates.has(parsed.data.businessDate)) { errors.push({ row: rowNumber, code: "duplicate_date" }); continue; }
    dates.add(parsed.data.businessDate);
    rows.push(parsed.data);
    rowNumbers.push(rowNumber);
  }
  return { rows, rowNumbers, errors };
}

function parseRows(input: string): string[][] | null {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let quoteClosed = false;
  for (let index = 0; index < input.length; index++) {
    const character = input[index]!;
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') { cell += '"'; index++; }
      else if (character === '"') quoted = false;
      else cell += character;
    } else if (quoteClosed && character !== "," && character !== "\n" && character !== "\r") return null;
    else if (character === '"') {
      if (cell) return null;
      quoted = true;
    } else if (character === ",") { row.push(cell); cell = ""; quoteClosed = false; }
    else if (character === "\n" || character === "\r") {
      if (character === "\r" && input[index + 1] === "\n") index++;
      row.push(cell); cell = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = []; quoteClosed = false;
    } else cell += character;
    if (!quoted && character === '"' && input[index - 1] !== '"') quoteClosed = true;
  }
  if (quoted) return null;
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

function toCamel(value: string) {
  return value.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}
