import {
  LeadToCloseData,
  LeadToCloseDeal,
  LeadToCloseKpis,
  LeadToCloseMonth,
  LeadToCloseRep,
  LeadToCloseRepMonth,
} from "@/types";

/**
 * Parse the "⏱ Lead to Close" tab.
 *
 * Layout (current sheet, but located by header text so a shifted row still works):
 * - Headline KPIs: a row of labels (deals, median, average, within 30) and the next row of values
 * - By month: header with Month / Deals / Median / Average / Min / Max, then month rows
 * - By rep: header with Rep / Deals / Median / Average / Within 30 / Fastest / Slowest
 * - Rep-by-month: header with Rep then month names
 * - Notes: the row labeled Notes, then the lines under it until the deal list
 * - Deal list: header row containing Customer, then data rows until the first empty row
 *
 * Cells may be blank, and numbers may arrive as strings ("14", "80%", "0.80").
 * Column order is taken from the header row, with the documented A-I order as a fallback.
 */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const DEFAULT_LABELS: LeadToCloseKpis["labels"] = {
  deals: "Deals",
  medianDays: "Median days",
  averageDays: "Average days",
  within30: "Closed within 30 days",
};

export function emptyLeadToClose(): LeadToCloseData {
  return {
    subtitle: "",
    kpis: {
      deals: null,
      medianDays: null,
      averageDays: null,
      within30Pct: null,
      labels: { ...DEFAULT_LABELS },
    },
    months: [],
    reps: [],
    repMonthColumns: [],
    repMonths: [],
    notes: [],
    deals: [],
  };
}

/** Calendar order for labels like "Jan", "January", "Jan 2026". Unknown labels sort last. */
export function monthIndex(label: string): number {
  const key = label.trim().slice(0, 3).toLowerCase();
  const idx = MONTHS.indexOf(key);
  return idx === -1 ? 99 : idx;
}

function stripCopy(value: string): string {
  return value
    .replace(/\u2014/g, " - ")
    .replace(/\u2013/g, "-")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function normalizeRows(values: unknown[][]): string[][] {
  return values.map((row) => {
    if (!Array.isArray(row)) return [];
    return row.map((cell) => {
      if (cell === null || cell === undefined) return "";
      return String(cell).trim();
    });
  });
}

function isEmptyRow(row: string[] | undefined): boolean {
  if (!row || row.length === 0) return true;
  return row.every((cell) => cell.trim() === "");
}

function cell(row: string[] | undefined, index: number): string {
  if (!row || index < 0) return "";
  return row[index]?.trim() ?? "";
}

function colIndex(headers: string[], patterns: RegExp[], fallback: number): number {
  const idx = headers.findIndex((header) => header && patterns.some((pattern) => pattern.test(header)));
  return idx >= 0 ? idx : fallback;
}

function parseLooseNumber(val: string): number | null {
  const cleaned = val.replace(/[$,]/g, "").trim();
  if (!cleaned || /^[-–—]+$/.test(cleaned) || cleaned.startsWith("#")) return null;
  const n = parseFloat(cleaned.replace(/[^0-9.+-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** Percent on a 0-100 scale. "80%" -> 80. A bare fraction "0.8" -> 80. */
function parsePercentValue(val: string): number | null {
  const cleaned = val.replace(/,/g, "").trim();
  if (!cleaned || /^[-–—]+$/.test(cleaned) || cleaned.startsWith("#")) return null;
  const hasPct = cleaned.includes("%");
  const n = parseFloat(cleaned.replace(/%/g, ""));
  if (!Number.isFinite(n)) return null;
  if (!hasPct && n > 0 && n < 1) return n * 100;
  return n;
}

function isKpiHeader(row: string[]): boolean {
  const has = (pattern: RegExp) => row.some((c) => pattern.test(c));
  return has(/^deals$/i) && has(/median/i) && has(/average/i) && !has(/^month$/i) && !has(/^rep$/i);
}

function isMonthHeader(row: string[]): boolean {
  return /^month$/i.test(row[0] ?? "") && row.some((c) => /median/i.test(c));
}

function isRepHeader(row: string[]): boolean {
  return /^rep$/i.test(row[0] ?? "") && row.some((c) => /fastest|slowest|within/i.test(c));
}

function isRepMonthHeader(row: string[]): boolean {
  return /^rep$/i.test(row[0] ?? "") && row.slice(1).some((c) => /^jan/i.test(c));
}

function isDealHeader(row: string[]): boolean {
  return /customer/i.test(row[0] ?? "") && row.some((c) => /coperniq|signed|source/i.test(c));
}

function isTitleRow(row: string[]): boolean {
  const text = row[0] ?? "";
  if (/^(by |notes$|deal list|median days)/i.test(text)) return true;
  return row.filter(Boolean).length === 1 && text.length > 28;
}

function formatSheetDate(raw: string): { display: string; sort: number } {
  const trimmed = raw.trim();
  if (!trimmed) return { display: "", sort: 0 };

  const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const sort = Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return { display: formatUtc(sort), sort };
  }

  if (/^\d{5}(\.\d+)?$/.test(trimmed)) {
    const sort = Date.UTC(1899, 11, 30) + Math.round(Number(trimmed)) * 86400000;
    return { display: formatUtc(sort), sort };
  }

  const slash = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slash) {
    let year = Number(slash[3]);
    if (year < 100) year += 2000;
    const sort = Date.UTC(year, Number(slash[1]) - 1, Number(slash[2]));
    return { display: formatUtc(sort), sort };
  }

  const parsed = Date.parse(trimmed);
  return { display: stripCopy(trimmed), sort: Number.isNaN(parsed) ? 0 : parsed };
}

function formatUtc(sort: number): string {
  return new Date(sort).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function findSubtitle(rows: string[][]): string {
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const text = rows[i].filter(Boolean).join(" ");
    if (text.length > 80 && !isKpiHeader(rows[i])) return stripCopy(text);
  }
  return "";
}

function readKpis(rows: string[][]): LeadToCloseKpis {
  const headerIdx = rows.findIndex(isKpiHeader);
  if (headerIdx < 0) {
    return {
      deals: null,
      medianDays: null,
      averageDays: null,
      within30Pct: null,
      labels: { ...DEFAULT_LABELS },
    };
  }

  const headers = rows[headerIdx];
  const values = rows[headerIdx + 1] ?? [];
  const dealsCol = colIndex(headers, [/^deals$/i], 0);
  const medianCol = colIndex(headers, [/median/i], 1);
  const averageCol = colIndex(headers, [/average/i], 2);
  const withinCol = colIndex(headers, [/within|30/i], 3);

  return {
    deals: parseLooseNumber(cell(values, dealsCol)),
    medianDays: parseLooseNumber(cell(values, medianCol)),
    averageDays: parseLooseNumber(cell(values, averageCol)),
    within30Pct: parsePercentValue(cell(values, withinCol)),
    labels: {
      deals: stripCopy(cell(headers, dealsCol)) || DEFAULT_LABELS.deals,
      medianDays: stripCopy(cell(headers, medianCol)) || DEFAULT_LABELS.medianDays,
      averageDays: stripCopy(cell(headers, averageCol)) || DEFAULT_LABELS.averageDays,
      within30: stripCopy(cell(headers, withinCol)) || DEFAULT_LABELS.within30,
    },
  };
}

function readMonths(rows: string[][]): LeadToCloseMonth[] {
  const headerIdx = rows.findIndex(isMonthHeader);
  if (headerIdx < 0) return [];
  const headers = rows[headerIdx];
  const dealsCol = colIndex(headers, [/^deals$/i], 1);
  const medianCol = colIndex(headers, [/^median/i], 2);
  const averageCol = colIndex(headers, [/^average/i], 3);
  const minCol = colIndex(headers, [/^min$/i], 4);
  const maxCol = colIndex(headers, [/^max$/i], 5);

  const months: LeadToCloseMonth[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    if (isEmptyRow(row) || isTitleRow(row) || isRepHeader(row) || isDealHeader(row)) break;
    const label = cell(row, 0);
    if (monthIndex(label) === 99) break;
    months.push({
      month: stripCopy(label),
      deals: parseLooseNumber(cell(row, dealsCol)) ?? 0,
      median: parseLooseNumber(cell(row, medianCol)),
      average: parseLooseNumber(cell(row, averageCol)),
      min: parseLooseNumber(cell(row, minCol)),
      max: parseLooseNumber(cell(row, maxCol)),
    });
  }
  return months;
}

function readReps(rows: string[][]): LeadToCloseRep[] {
  const headerIdx = rows.findIndex(isRepHeader);
  if (headerIdx < 0) return [];
  const headers = rows[headerIdx];
  const dealsCol = colIndex(headers, [/^deals$/i], 1);
  const medianCol = colIndex(headers, [/^median/i], 2);
  const averageCol = colIndex(headers, [/^average/i], 3);
  const withinCol = colIndex(headers, [/within|30/i], 4);
  const fastestCol = colIndex(headers, [/fast/i], 5);
  const slowestCol = colIndex(headers, [/slow/i], 6);

  const reps: LeadToCloseRep[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    if (isEmptyRow(row) || isTitleRow(row) || isRepMonthHeader(row) || isDealHeader(row) || isMonthHeader(row)) {
      break;
    }
    const rep = cell(row, 0);
    if (!rep || /^all$|^total$/i.test(rep)) break;
    reps.push({
      rep: stripCopy(rep),
      deals: parseLooseNumber(cell(row, dealsCol)) ?? 0,
      median: parseLooseNumber(cell(row, medianCol)),
      average: parseLooseNumber(cell(row, averageCol)),
      within30Pct: parsePercentValue(cell(row, withinCol)),
      fastest: stripCopy(cell(row, fastestCol)),
      slowest: stripCopy(cell(row, slowestCol)),
    });
  }
  return reps;
}

function readRepMonths(rows: string[][]): { columns: string[]; rows: LeadToCloseRepMonth[] } {
  const headerIdx = rows.findIndex(isRepMonthHeader);
  if (headerIdx < 0) return { columns: [], rows: [] };
  const headers = rows[headerIdx];
  let lastCol = 0;
  for (let c = 1; c < headers.length; c++) {
    if (headers[c]) lastCol = c;
  }
  // Keep interior blank headers so data columns stay aligned with the sheet.
  const columns = headers.slice(1, lastCol + 1).map((header) => stripCopy(header));

  const table: LeadToCloseRepMonth[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    if (isEmptyRow(row) || isTitleRow(row) || isDealHeader(row) || isRepHeader(row)) break;
    const rep = cell(row, 0);
    if (!rep || /^all$|^total$/i.test(rep)) break;
    const values = columns.map((_, col) => {
      const raw = cell(row, col + 1);
      if (!raw) return null;
      return parseLooseNumber(raw);
    });
    table.push({ rep: stripCopy(rep), values });
  }
  return { columns, rows: table };
}

function readNotes(rows: string[][]): string[] {
  const notesIdx = rows.findIndex(
    (row) => /^notes$/i.test(row[0] ?? "") && row.slice(1).every((c) => !c)
  );
  if (notesIdx < 0) return [];

  const notes: string[] = [];
  for (let i = notesIdx + 1; i < rows.length && notes.length < 8; i++) {
    const row = rows[i] ?? [];
    if (isEmptyRow(row)) break;
    const text = row.filter(Boolean).join(" ");
    if (/^deal list/i.test(text) || isDealHeader(row)) break;
    notes.push(stripCopy(text));
  }
  return notes;
}

function readDeals(rows: string[][]): LeadToCloseDeal[] {
  const headerIdx = rows.findIndex(isDealHeader);
  if (headerIdx < 0) return [];
  const headers = rows[headerIdx];
  const customerCol = colIndex(headers, [/customer/i], 0);
  const coperniqCol = colIndex(headers, [/coperniq|#/], 1);
  const repCol = colIndex(headers, [/rep/i], 2);
  const sourceCol = colIndex(headers, [/source/i], 3);
  const createdCol = colIndex(headers, [/created/i], 4);
  const signedCol = colIndex(headers, [/signed/i], 5);
  const daysCol = colIndex(headers, [/^days\b/i], 6);
  const monthCol = colIndex(headers, [/month/i], 7);
  const statusCol = colIndex(headers, [/status|cancel/i], 8);

  const deals: LeadToCloseDeal[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    // Stop at the first empty row. New deals are appended under the header,
    // so a blank row is the end of the list rather than a hard-coded last row.
    if (isEmptyRow(row)) break;

    const customer = stripCopy(cell(row, customerCol));
    if (!customer) continue;

    const created = formatSheetDate(cell(row, createdCol));
    const signed = formatSheetDate(cell(row, signedCol));
    const coperniq = cell(row, coperniqCol);
    const statusRaw = cell(row, statusCol);
    const cancelled = /cancel/i.test(statusRaw) || /^(yes|y|true)$/i.test(statusRaw);
    const status = cancelled
      ? /cancel/i.test(statusRaw)
        ? stripCopy(statusRaw)
        : "Cancelled"
      : stripCopy(statusRaw);

    deals.push({
      customer,
      coperniq,
      coperniqSort: parseLooseNumber(coperniq),
      rep: stripCopy(cell(row, repCol)),
      source: stripCopy(cell(row, sourceCol)),
      leadCreated: created.display,
      leadCreatedSort: created.sort,
      signed: signed.display,
      signedSort: signed.sort,
      days: parseLooseNumber(cell(row, daysCol)),
      leadMonth: stripCopy(cell(row, monthCol)),
      cancelled,
      status,
    });
  }
  return deals;
}

export function parseLeadToCloseRows(values: unknown[][]): LeadToCloseData {
  const rows = normalizeRows(values);
  if (rows.length === 0) return emptyLeadToClose();

  const repMonths = readRepMonths(rows);
  return {
    subtitle: findSubtitle(rows),
    kpis: readKpis(rows),
    months: readMonths(rows),
    reps: readReps(rows),
    repMonthColumns: repMonths.columns,
    repMonths: repMonths.rows,
    notes: readNotes(rows),
    deals: readDeals(rows),
  };
}
