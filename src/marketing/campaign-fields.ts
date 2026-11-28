export function bahtToSatang(value: string): number | null | undefined {
  const normalized = value.trim();
  if (!normalized) return null;
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(normalized)) return undefined;
  const [baht, satang = ""] = normalized.split(".");
  const total = Number(baht) * 100 + Number((satang + "00").slice(0, 2));
  return Number.isSafeInteger(total) ? total : undefined;
}

export function bangkokInputToUtc(value: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}:00+07:00`);
  return Number.isNaN(date.getTime()) || new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 16) !== value
    ? undefined
    : date.toISOString();
}

export function utcToBangkokInput(value: string): string {
  return new Date(Date.parse(value) + 7 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

export function defaultBangkokInput(daysFromToday: number, hour: number): string {
  const date = new Date(Date.now() + (7 + daysFromToday * 24) * 60 * 60 * 1000).toISOString().slice(0, 10);
  return `${date}T${String(hour).padStart(2, "0")}:00`;
}
