import { LeadToCloseDeal } from "@/types";
import { monthIndex } from "@/lib/lead-to-close";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type ViewDeal = LeadToCloseDeal & { month: number };

export function asViewDeals(deals: LeadToCloseDeal[]): ViewDeal[] {
  return deals.map((deal) => ({ ...deal, month: monthIndex(deal.leadMonth) }));
}

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  const n = sorted.length;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

export function average(xs: number[]): number {
  if (!xs.length) return 0;
  return xs.reduce((sum, value) => sum + value, 0) / xs.length;
}

export function daysOf(deals: ViewDeal[]): number[] {
  return deals.flatMap((deal) => (deal.days === null ? [] : [deal.days]));
}

export function oneDecimal(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1);
}

export function trimDecimal(value: number): string {
  return oneDecimal(value).replace(/\.0$/, "");
}

export function firstName(rep: string): string {
  return rep.trim().split(/\s+/)[0] || rep;
}

export function shortDate(value: string): string {
  const trimmed = value.replace(/,?\s*\d{4}$/, "").trim();
  return trimmed || "-";
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export type MonthRow = {
  month: number;
  n: number;
  median: number;
  avg: number;
  min: number;
  max: number;
};

export function monthRowsFor(deals: ViewDeal[], sort: string): MonthRow[] {
  const rows: MonthRow[] = [];
  for (let month = 0; month < 12; month++) {
    const xs = daysOf(deals.filter((deal) => deal.month === month));
    if (!xs.length) continue;
    rows.push({
      month,
      n: xs.length,
      median: median(xs),
      avg: Math.round(average(xs) * 10) / 10,
      min: Math.min(...xs),
      max: Math.max(...xs),
    });
  }
  const rank: Record<string, (row: MonthRow) => number | string> = {
    "Month, Jan to Dec": (row) => row.month,
    "Most deals": (row) => -row.n,
    "Median, low to high": (row) => row.median,
    "Median, high to low": (row) => -row.median,
    "Average, low to high": (row) => row.avg,
    "Average, high to low": (row) => -row.avg,
  };
  const key = rank[sort] ?? rank["Month, Jan to Dec"];
  return rows.sort((a, b) => {
    const left = key(a);
    const right = key(b);
    if (typeof left === "string" || typeof right === "string") return String(left).localeCompare(String(right));
    return left - right;
  });
}

export type ChartPoint = {
  month: string;
  median: number | null;
  average: number | null;
  deals: number;
};

export function chartPoints(deals: ViewDeal[]): ChartPoint[] {
  return MONTHS.map((month, index) => {
    const xs = daysOf(deals.filter((deal) => deal.month === index));
    if (!xs.length) return { month, median: null, average: null, deals: 0 };
    return {
      month,
      median: median(xs),
      average: Math.round(average(xs) * 10) / 10,
      deals: xs.length,
    };
  });
}

export type RepStat = {
  rep: string;
  n: number;
  median: number;
  avg: number;
  within: number;
  fastest: string;
  fastDays: number;
  slowest: string;
  slowDays: number;
};

export function repStatsFor(deals: ViewDeal[], reps: string[], sort: string): RepStat[] {
  const rows: RepStat[] = [];
  for (const rep of reps) {
    const mine = deals.filter((deal) => deal.rep === rep && deal.days !== null);
    if (!mine.length) continue;
    const xs = mine.map((deal) => deal.days as number);
    const fast = [...mine].sort((a, b) => (a.days as number) - (b.days as number))[0];
    const slow = [...mine].sort((a, b) => (b.days as number) - (a.days as number))[0];
    rows.push({
      rep,
      n: mine.length,
      median: median(xs),
      avg: Math.round(average(xs) * 10) / 10,
      within: Math.round((100 * xs.filter((value) => value <= 30).length) / xs.length),
      fastest: fast.customer,
      fastDays: fast.days as number,
      slowest: slow.customer,
      slowDays: slow.days as number,
    });
  }
  const rank: Record<string, (row: RepStat) => number | string> = {
    "Most deals": (row) => -row.n,
    "Median, fastest first": (row) => row.median,
    "Median, slowest first": (row) => -row.median,
    "Average, fastest first": (row) => row.avg,
    "Average, slowest first": (row) => -row.avg,
    "% within 30 days": (row) => -row.within,
    "Rep name": (row) => row.rep,
  };
  const key = rank[sort] ?? rank["Most deals"];
  return rows.sort((a, b) => {
    const left = key(a);
    const right = key(b);
    if (typeof left === "string" && typeof right === "string") return left.localeCompare(right);
    return Number(left) - Number(right);
  });
}

export function repsByVolume(deals: ViewDeal[]): string[] {
  const counts = new Map<string, number>();
  for (const deal of deals) {
    if (!deal.rep) continue;
    counts.set(deal.rep, (counts.get(deal.rep) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([rep]) => rep);
}

export function gridValue(xs: number[], metric: "Median" | "Average" | "Deals"): string {
  if (!xs.length) return "";
  if (metric === "Deals") return String(xs.length);
  if (metric === "Median") return trimDecimal(median(xs));
  return oneDecimal(average(xs));
}
