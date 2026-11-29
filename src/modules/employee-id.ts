import type { EmployeeClassification } from "../../packages/contracts/src";

export function formatEmployeeId(prefix: EmployeeClassification, sequence: number) {
  if (!Number.isSafeInteger(sequence) || sequence < 1) throw new RangeError("Employee sequence must be a positive safe integer.");
  return `${prefix}${String(sequence).padStart(3, "0")}`;
}
