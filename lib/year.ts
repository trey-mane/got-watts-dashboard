import { SourceRow } from "@/types";

export type DashboardYear = 2026 | 2027;
export type Period = "mtd" | "last" | "m2" | "m3" | "m6" | "ytd";

export const DASHBOARD_YEARS: DashboardYear[] = [2027, 2026];
export const DEFAULT_YEAR: DashboardYear = 2027;
export const YEAR_STORAGE_KEY = "gw_dashboard_year";

export const PERIOD_LABELS: Record<Period, string> = {
  mtd: "MTD",
  last: "Last month",
  m2: "Last 2 months",
  m3: "Last 3 months",
  m6: "Last 6 months",
  ytd: "YTD",
};

const MONTH_MAP: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

export function isDashboardYear(value: unknown): value is DashboardYear {
  return value === 2026 || value === 2027;
}

export function parsePeriodDate(period: string): Date | null {
  const m = period.match(/([a-z]{3})[a-z]*[\s,'\-]+(\d{2,4})/i);
  if (!m) return null;
  const month = MONTH_MAP[m[1].toLowerCase()];
  if (month === undefined) return null;
  let year = parseInt(m[2], 10);
  if (year < 100) year += 2000;
  return new Date(year, month, 1);
}

export function getYearFromPeriod(period: string): number | null {
  const full = period.match(/\b(20\d{2})\b/);
  if (full) return parseInt(full[1], 10);
  const short = period.match(/'(\d{2})\b/);
  if (short) return 2000 + parseInt(short[1], 10);
  const parsed = parsePeriodDate(period);
  return parsed ? parsed.getFullYear() : null;
}

export interface YearAnchor {
  year: number;
  /** 0-11 month used as "now" for this selected year. */
  month: number;
  monthsElapsed: number;
  isComplete: boolean;
  isFuture: boolean;
}

/**
 * Anchor period math to the selected year.
 * Completed past years use December. A future year before it starts uses January.
 */
export function getYearAnchor(selectedYear: number, now = new Date()): YearAnchor {
  const nowYear = now.getFullYear();
  const nowMonth = now.getMonth();

  if (selectedYear < nowYear) {
    return {
      year: selectedYear,
      month: 11,
      monthsElapsed: 12,
      isComplete: true,
      isFuture: false,
    };
  }

  if (selectedYear > nowYear) {
    return {
      year: selectedYear,
      month: 0,
      monthsElapsed: 1,
      isComplete: false,
      isFuture: true,
    };
  }

  return {
    year: selectedYear,
    month: nowMonth,
    monthsElapsed: nowMonth + 1,
    isComplete: false,
    isFuture: false,
  };
}

export function defaultPeriodForYear(selectedYear: number, now = new Date()): Period {
  return getYearAnchor(selectedYear, now).isComplete ? "ytd" : "mtd";
}

export function periodMonthIndexes(period: Period, year: number, now = new Date()): number[] {
  const { month: mo } = getYearAnchor(year, now);
  if (period === "mtd") return [mo];
  if (period === "last") return mo > 0 ? [mo - 1] : [];
  const span = period === "m2" ? 2 : period === "m3" ? 3 : period === "m6" ? 6 : mo + 1;
  const start = period === "ytd" ? 0 : Math.max(0, mo - span + 1);
  const months: number[] = [];
  for (let m = start; m <= mo; m++) months.push(m);
  return months;
}

export function periodMonths(period: Period, year: number, now = new Date()): number {
  return Math.max(1, periodMonthIndexes(period, year, now).length);
}

function inYearMonth(d: Date, year: number, month: number): boolean {
  return d.getFullYear() === year && d.getMonth() === month;
}

export function filterByPeriod(
  rows: SourceRow[],
  period: Period,
  year: number,
  now = new Date()
): SourceRow[] {
  const months = new Set(periodMonthIndexes(period, year, now));
  return rows.filter((r) => {
    const d = parsePeriodDate(r.period);
    if (!d) return false;
    return d.getFullYear() === year && months.has(d.getMonth());
  });
}

export function filterPriorPeriod(
  rows: SourceRow[],
  period: Period,
  year: number,
  now = new Date()
): SourceRow[] {
  const { month: mo } = getYearAnchor(year, now);

  return rows.filter((r) => {
    const d = parsePeriodDate(r.period);
    if (!d) return false;
    const y = d.getFullYear();
    const m = d.getMonth();

    if (period === "ytd") {
      return y === year - 1 && m <= mo;
    }

    const current = periodMonthIndexes(period, year, now);
    if (current.length === 0) return false;
    const span = current.length;
    const currentStart = current[0];

    // Walk backward `span` months from the month before the current window.
    for (let i = 1; i <= span; i++) {
      const raw = currentStart - i;
      const priorYear = raw >= 0 ? year : year - 1;
      const priorMonth = raw >= 0 ? raw : raw + 12;
      if (inYearMonth(d, priorYear, priorMonth)) return true;
    }
    return false;
  });
}

export function filterRowsByYear(rows: SourceRow[], year: number): SourceRow[] {
  return rows.filter((r) => getYearFromPeriod(r.period) === year);
}

export function yearHasActivity(rows: SourceRow[]): boolean {
  return rows.some(
    (r) => r.leads > 0 || r.contractValue > 0 || r.grossSales > 0 || r.adSpend > 0
  );
}

export function safeRatio(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return 0;
  }
  const value = numerator / denominator;
  return Number.isFinite(value) ? value : 0;
}

export function safePct(numerator: number, denominator: number): number {
  return safeRatio(numerator, denominator) * 100;
}
