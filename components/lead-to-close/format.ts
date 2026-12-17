/** Display helpers for the Lead to Close page. Empty values use a hyphen, never an em dash. */

export function formatDays(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "-";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** "14 days", "1 day", or "9.5 d". Blank stays a hyphen. */
export function formatDaysLabeled(value: number | null, unit: "days" | "d"): string {
  const n = formatDays(value);
  if (n === "-") return n;
  if (unit === "d") return `${n} d`;
  return `${n} ${n === "1" ? "day" : "days"}`;
}

export function formatCount(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "-";
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}

/** 80 -> "80%". 79.8 -> "79.8%". */
export function formatPct(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "-";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

export function daysTone(value: number | null): string {
  if (value === null) return "text-text-muted";
  if (value <= 14) return "text-green-700";
  if (value <= 30) return "text-text-primary";
  return "text-brand";
}
