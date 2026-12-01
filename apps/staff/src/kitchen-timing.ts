export function elapsedPreparationSeconds(startedAt: string, nowMs: number): number | null {
  const startedAtMs = Date.parse(startedAt);
  if (!Number.isFinite(startedAtMs) || !Number.isFinite(nowMs)) return null;
  return Math.max(0, Math.floor((nowMs - startedAtMs) / 1_000));
}

export function formatPreparationElapsed(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const totalMinutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  if (totalMinutes >= 60) {
    const hours = Math.floor(totalMinutes / 60);
    return `${hours}:${String(totalMinutes % 60).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  }
  return `${String(totalMinutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}
