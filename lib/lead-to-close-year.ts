import {
  LeadToCloseDeal,
  LeadToCloseKpis,
  LeadToCloseMonth,
  LeadToCloseRep,
  LeadToCloseRepMonth,
} from "@/types";

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const DEFAULT_LABELS: LeadToCloseKpis["labels"] = {
  deals: "Deals",
  medianDays: "Median days",
  averageDays: "Average days",
  within30: "Closed within 30 days",
};

export function signedYear(deal: LeadToCloseDeal): number | null {
  if (deal.signedSort) return new Date(deal.signedSort).getUTCFullYear();
  const match = deal.signed.match(/\b(20\d{2})\b/);
  return match ? parseInt(match[1], 10) : null;
}

export function signedMonth(deal: LeadToCloseDeal): number | null {
  if (deal.signedSort) return new Date(deal.signedSort).getUTCMonth();
  const parsed = Date.parse(deal.signed);
  return Number.isNaN(parsed) ? null : new Date(parsed).getUTCMonth();
}

export function dealsForYear(deals: LeadToCloseDeal[], year: number): LeadToCloseDeal[] {
  return deals.filter((deal) => signedYear(deal) === year);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((s, n) => s + n, 0) / values.length;
}

function daysOf(deals: LeadToCloseDeal[]): number[] {
  return deals
    .map((d) => d.days)
    .filter((n): n is number => n !== null && Number.isFinite(n));
}

function activeDeals(deals: LeadToCloseDeal[]): LeadToCloseDeal[] {
  return deals.filter((d) => !d.cancelled);
}

export function kpisFromDeals(deals: LeadToCloseDeal[]): LeadToCloseKpis {
  const active = activeDeals(deals);
  const days = daysOf(active);
  const within = days.filter((n) => n <= 30).length;
  return {
    deals: active.length,
    medianDays: median(days),
    averageDays: average(days),
    within30Pct: days.length > 0 ? (within / days.length) * 100 : null,
    labels: { ...DEFAULT_LABELS },
  };
}

export function monthsFromDeals(deals: LeadToCloseDeal[]): LeadToCloseMonth[] {
  const active = activeDeals(deals);
  const buckets = new Map<number, LeadToCloseDeal[]>();
  for (const deal of active) {
    const month = signedMonth(deal);
    if (month === null) continue;
    const list = buckets.get(month) ?? [];
    list.push(deal);
    buckets.set(month, list);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([month, rows]) => {
      const days = daysOf(rows);
      return {
        month: MONTH_LABELS[month] ?? String(month),
        deals: rows.length,
        median: median(days),
        average: average(days),
        min: days.length ? Math.min(...days) : null,
        max: days.length ? Math.max(...days) : null,
      };
    });
}

function fastestSlowest(deals: LeadToCloseDeal[]): { fastest: string; slowest: string } {
  const withDays = deals.filter((d) => d.days !== null && Number.isFinite(d.days));
  if (withDays.length === 0) return { fastest: "", slowest: "" };
  const sorted = [...withDays].sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  const fast = sorted[0];
  const slow = sorted[sorted.length - 1];
  const label = (deal: LeadToCloseDeal) =>
    `${deal.customer} (${Math.round(deal.days ?? 0)}d)`;
  return { fastest: label(fast), slowest: label(slow) };
}

export function repsFromDeals(deals: LeadToCloseDeal[]): LeadToCloseRep[] {
  const active = activeDeals(deals);
  const byRep = new Map<string, LeadToCloseDeal[]>();
  for (const deal of active) {
    const rep = deal.rep || "Unassigned";
    const list = byRep.get(rep) ?? [];
    list.push(deal);
    byRep.set(rep, list);
  }

  return Array.from(byRep.entries())
    .map(([rep, rows]) => {
      const days = daysOf(rows);
      const within = days.filter((n) => n <= 30).length;
      const ends = fastestSlowest(rows);
      return {
        rep,
        deals: rows.length,
        median: median(days),
        average: average(days),
        within30Pct: days.length > 0 ? (within / days.length) * 100 : null,
        fastest: ends.fastest,
        slowest: ends.slowest,
      };
    })
    .sort((a, b) => a.rep.localeCompare(b.rep));
}

export function repMonthsFromDeals(deals: LeadToCloseDeal[]): {
  columns: string[];
  rows: LeadToCloseRepMonth[];
} {
  const months = monthsFromDeals(deals);
  const columns = months.map((m) => m.month);
  const monthIndex = new Map(columns.map((label, i) => [label, i]));
  const active = activeDeals(deals);
  const byRep = new Map<string, LeadToCloseDeal[]>();
  for (const deal of active) {
    const rep = deal.rep || "Unassigned";
    const list = byRep.get(rep) ?? [];
    list.push(deal);
    byRep.set(rep, list);
  }

  const rows: LeadToCloseRepMonth[] = Array.from(byRep.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([rep, repDeals]) => {
      const values: (number | null)[] = columns.map(() => null);
      const buckets = new Map<number, number[]>();
      for (const deal of repDeals) {
        const month = signedMonth(deal);
        if (month === null || deal.days === null) continue;
        const label = MONTH_LABELS[month];
        const idx = monthIndex.get(label);
        if (idx === undefined) continue;
        const list = buckets.get(idx) ?? [];
        list.push(deal.days);
        buckets.set(idx, list);
      }
      for (const [idx, dayList] of Array.from(buckets.entries())) {
        values[idx] = median(dayList);
      }
      return { rep, values };
    });

  return { columns, rows };
}
