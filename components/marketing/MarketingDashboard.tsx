"use client";

import { useState, useMemo, useEffect } from "react";
import { SourceRow, Source } from "@/types";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/utils";
import { useYear } from "@/components/year/YearProvider";
import {
  PERIOD_LABELS,
  Period,
  defaultPeriodForYear,
  filterByPeriod,
  filterPriorPeriod,
  filterRowsByYear,
  getYearAnchor,
  parsePeriodDate,
  periodMonthIndexes,
  periodMonths,
  safePct,
  safeRatio,
} from "@/lib/year";
import {
  GOAL_KEYS_2026,
  GOALS_2026,
  TARGETS_2027,
  formatLtgp,
  fullYearPlan,
  ltgpForYear,
  ltgpFromRevenue,
  organicPlan,
  planForMonths,
  startedMonthIndexes,
  yieldForLtgp,
} from "@/lib/targets-2027";

// ─── Constants ────────────────────────────────────────────────────────────────

const LOG_MAX = Math.log(41);
const PAID_SOURCES = new Set<Source>(["Meta_Ads", "Google_Ads", "Yelp"]);

type SortKey = "label" | "leads" | "contracts" | "closeRate" | "value" | "cpl" | "cac" | "ratio";

const SOURCE_CONFIG: Partial<Record<string, { label: string; color: string }>> = {
  Google_Ads:      { label: "Google Ads", color: "#4285F4" },
  Meta_Ads:        { label: "Meta Ads",   color: "#1877F2" },
  "ManyChat_(IG)": { label: "ManyChat",   color: "#E1306C" },
  Yelp:            { label: "Yelp",       color: "#D32323" },
  Referrals:       { label: "Referrals",  color: "#34d399" },
  Self_Gen:        { label: "Self-Gen",   color: "#f59e0b" },
  Website:         { label: "Website",    color: "#8b5cf6" },
  Other:           { label: "Other",      color: "#6b7280" },
  NA:              { label: "N/A",        color: "#9b9b9b" },
};

const CHANNEL_KEYS: { key: Source; label: string; color: string }[] = [
  { key: "Meta_Ads",   label: "Meta",   color: "#1877F2" },
  { key: "Google_Ads", label: "Google", color: "#4285F4" },
  { key: "Yelp",       label: "Yelp",   color: "#D32323" },
];

// ─── Formatting helpers ───────────────────────────────────────────────────────

function gaugePos(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return "0%";
  return Math.min(95, (Math.log(ratio + 1) / LOG_MAX) * 100).toFixed(1) + "%";
}

function formatRatio(r: number): string {
  if (!Number.isFinite(r) || r <= 0) return "-";
  return (r >= 10 ? Math.round(r) : r.toFixed(1)) + ":1";
}

function fmtCompact(n: number): string {
  if (!Number.isFinite(n) || n === 0) return "$0";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    const digits = Math.abs(millions * 10 - Math.round(millions * 10)) > 0.05 ? 2 : 1;
    return sign + "$" + millions.toFixed(digits) + "M";
  }
  if (abs >= 1_000)     return sign + "$" + (abs / 1_000).toFixed(1) + "K";
  return sign + "$" + abs.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function displayMoney(n: number): string {
  return n > 0 ? fmtCompact(n) : "-";
}

function displaySignedMoney(n: number): string {
  if (!Number.isFinite(n) || n === 0) return "$0";
  return fmtCompact(n);
}

function formatContracts(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? formatNumber(rounded) : rounded.toFixed(1);
}

function displayCount(n: number): string {
  return n > 0 ? formatNumber(n) : "-";
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function DeltaBadge({ curr, prev, invert = false }: { curr: number; prev: number; invert?: boolean }) {
  if (prev === 0 || curr === 0) return null;
  const pct = ((curr - prev) / prev) * 100;
  if (!Number.isFinite(pct)) return null;
  const up = pct >= 0;
  const good = invert ? !up : up;
  return (
    <span className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded-full font-sans leading-tight ${
      good ? "bg-green-100 text-green-700" : "bg-red-100 text-red-600"
    }`}>
      {up ? "↑" : "↓"} {Math.abs(pct).toFixed(1)}%
    </span>
  );
}

function Stat({ label, value, sub, accent }: {
  label: string; value: string; sub?: string; accent?: boolean;
}) {
  return (
    <div className="bg-surface-card border border-surface-border rounded-2xl px-4 py-4">
      <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-2">{label}</p>
      <p className={`text-2xl font-bold font-sans tabular-nums leading-none ${accent ? "text-brand" : "text-text-primary"}`}>
        {value}
      </p>
      {sub && <p className="text-text-muted text-[11px] font-sans mt-1.5">{sub}</p>}
    </div>
  );
}

// ─── Goal helpers ─────────────────────────────────────────────────────────────

function useGoal(key: string, def: number): [number, (v: number) => void] {
  const [val, setVal] = useState(def);
  useEffect(() => {
    try {
      const s = localStorage.getItem(key);
      setVal(s ? parseFloat(s) || def : def);
    } catch {
      setVal(def);
    }
  }, [key, def]);
  function update(v: number) { setVal(v); try { localStorage.setItem(key, v.toString()); } catch {} }
  return [val, update];
}

function progColor(pct: number) {
  if (!Number.isFinite(pct)) return "bg-surface-muted";
  return pct >= 100 ? "bg-green-500" : pct >= 70 ? "bg-brand" : pct >= 40 ? "bg-yellow-500" : "bg-red-400";
}

function GoalTrack({
  trackLabel, color, months,
  revenueGoal, onChangeRevenue,
  leadsPerMonth, contractsPerMonth,
  currLeads, currContracts, currValue,
  closeRatePct, avgDeal,
  editable = true,
  periodTargets,
  headlineMode = "month",
}: {
  trackLabel: string; color: string; months: number;
  revenueGoal: number; onChangeRevenue?: (v: number) => void;
  leadsPerMonth: number; contractsPerMonth: number;
  currLeads: number; currContracts: number; currValue: number;
  closeRatePct: number; avgDeal: number;
  editable?: boolean;
  periodTargets?: { leads: number; contracts: number; revenue: number };
  headlineMode?: "month" | "period";
}) {
  const [editing, setEditing] = useState(false);
  const [inputVal, setInputVal] = useState("");

  function saveGoal(raw: string) {
    const cleaned = raw.replace(/[$,\s]/g, "");
    const v = cleaned.endsWith("M") || cleaned.endsWith("m")
      ? parseFloat(cleaned) * 1_000_000
      : cleaned.endsWith("K") || cleaned.endsWith("k")
      ? parseFloat(cleaned) * 1_000
      : parseFloat(cleaned);
    if (!isNaN(v) && v > 0) onChangeRevenue?.(v);
    setEditing(false);
  }

  const pLeads     = periodTargets ? periodTargets.leads     : leadsPerMonth     * months;
  const pContracts = periodTargets ? periodTargets.contracts : contractsPerMonth * months;
  const pRevenue   = periodTargets ? periodTargets.revenue   : revenueGoal       * months;
  const headlineValue = headlineMode === "period" ? pRevenue : revenueGoal;

  const rows = [
    { label: "Leads",     curr: currLeads,     target: pLeads     },
    { label: "Contracts", curr: currContracts, target: pContracts },
    { label: "Revenue",   curr: currValue,     target: pRevenue, isMoney: true },
  ];

  return (
    <div className="bg-surface-card border border-surface-border rounded-2xl p-5 flex flex-col">
      <div className="flex items-center gap-2 mb-2">
        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: color }} />
        <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">{trackLabel}</p>
      </div>

      {editing && editable ? (
        <form onSubmit={(e) => { e.preventDefault(); saveGoal(inputVal); }} className="flex gap-2 mb-2">
          <input
            autoFocus
            className="flex-1 min-w-0 bg-surface-muted border border-brand rounded-lg px-3 py-1.5 text-xl font-bold text-text-primary font-sans outline-none tabular-nums"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onBlur={() => saveGoal(inputVal)}
            placeholder="e.g. 1000000 or 1M"
          />
          <button type="submit" className="px-3 py-1.5 bg-brand text-white rounded-lg text-xs font-sans flex-shrink-0">Save</button>
        </form>
      ) : editable ? (
        <button
          onClick={() => { setInputVal(revenueGoal.toString()); setEditing(true); }}
          className="group flex items-baseline gap-1.5 mb-2 text-left"
        >
          <span className="text-3xl font-bold text-text-primary tabular-nums font-sans">{fmtCompact(revenueGoal)}</span>
          <span className="text-text-muted text-sm font-sans">/mo</span>
          <svg className="opacity-0 group-hover:opacity-40 transition-opacity ml-1 flex-shrink-0" width="10" height="10" viewBox="0 0 12 12" fill="none">
            <path d="M8.5 1.5l2 2-7 7H1.5v-2l7-7z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
        </button>
      ) : (
        <div className="flex items-baseline gap-1.5 mb-2">
          <span className="text-3xl font-bold text-text-primary tabular-nums font-sans">{fmtCompact(headlineValue)}</span>
          <span className="text-text-muted text-sm font-sans">{headlineMode === "period" ? "period target" : "/mo"}</span>
        </div>
      )}

      {(periodTargets ? pLeads > 0 : leadsPerMonth > 0) && (
        <div className="flex items-center gap-1 text-[11px] font-sans text-text-muted mb-4 flex-wrap leading-relaxed">
          <span className="font-semibold text-text-secondary tabular-nums">{Math.ceil(periodTargets ? pLeads : leadsPerMonth).toLocaleString()} leads</span>
          <span>→</span>
          <span className="font-semibold text-text-secondary tabular-nums">{formatContracts(periodTargets ? pContracts : contractsPerMonth)} contracts</span>
          <span>→</span>
          <span className="font-semibold text-brand tabular-nums">{fmtCompact(periodTargets ? pRevenue : revenueGoal)}</span>
          <span className="text-text-muted text-[10px] ml-0.5">
            ({formatPercent(closeRatePct)} close · {avgDeal > 0 ? fmtCompact(avgDeal) : "-"} avg deal)
          </span>
        </div>
      )}

      <div className="border-t border-surface-border pt-4 flex flex-col gap-3 mt-auto">
        {months > 1 && (
          <p className="text-[10px] text-text-muted font-sans -mt-1 mb-1">Progress · target × {months} months</p>
        )}
        {rows.map(({ label, curr, target, isMoney }) => {
          const pct = target > 0 ? Math.min(100, (curr / target) * 100) : 0;
          const safe = Number.isFinite(pct) ? pct : 0;
          return (
            <div key={label}>
              <div className="flex items-baseline justify-between mb-1">
                <span className="text-[10px] uppercase tracking-widest text-text-muted font-sans">{label}</span>
                <span className="text-[11px] font-sans text-text-secondary tabular-nums">
                  {isMoney ? fmtCompact(curr) : formatNumber(Math.round(curr))}
                  <span className="text-text-muted"> / {isMoney ? fmtCompact(target) : formatNumber(Math.round(target || 0))}</span>
                  <span className={`ml-1.5 text-[10px] font-medium ${safe >= 70 ? "text-green-600" : "text-text-muted"}`}>{safe.toFixed(0)}%</span>
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-surface-muted overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-700 ${progColor(safe)}`} style={{ width: `${safe}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChannelCard({
  label, color, rows, ltgp, agencyFees = 0, yieldRate, targetRatio = 3, useTotalCac = false,
}: {
  label: string; color: string; rows: SourceRow[]; ltgp: number;
  agencyFees?: number; yieldRate?: number; targetRatio?: number; useTotalCac?: boolean;
}) {
  const leads     = rows.reduce((s, r) => s + r.leads, 0);
  const contracts = rows.reduce((s, r) => s + r.closed, 0);
  const spend     = rows.reduce((s, r) => s + r.adSpend, 0);
  const value     = rows.reduce((s, r) => s + r.contractValue, 0);
  const closeRate = safePct(contracts, leads);
  const cpl       = spend > 0 ? safeRatio(spend, leads) : 0;
  const adCac     = spend > 0 ? safeRatio(spend, contracts) : 0;
  const totalCac  = spend + agencyFees;
  const cac       = useTotalCac
    ? (contracts > 0 && totalCac > 0 ? totalCac / contracts : 0)
    : adCac;
  const channelLtgp = useTotalCac && yieldRate !== undefined
    ? ltgpFromRevenue(value, yieldRate)
    : ltgp * contracts;
  const ratio     = cac > 0 && channelLtgp > 0 ? channelLtgp / (useTotalCac ? totalCac : cac * contracts) : (cac > 0 ? ltgp / cac : 0);
  const marker = Math.max(1.1, targetRatio);

  const row = (lbl: string, val: string, bright = false) => (
    <div className="flex items-baseline justify-between py-1.5 border-b border-surface-border/50 last:border-0">
      <span className="text-text-muted text-[11px] font-sans">{lbl}</span>
      <span className={`text-[12px] font-medium font-sans tabular-nums ${bright ? "text-brand" : "text-text-secondary"}`}>{val}</span>
    </div>
  );

  return (
    <div className="bg-surface-card border border-surface-border rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: color }} />
        <p className="text-text-primary text-sm font-medium font-sans">{label}</p>
      </div>
      {row("Leads",            leads     > 0 ? formatNumber(leads)                 : "-")}
      {row("Contracts signed", contracts > 0 ? formatNumber(contracts)             : "-")}
      {row("Close rate",       closeRate > 0 ? formatPercent(closeRate)            : "-")}
      {row("Ad spend",         spend     > 0 ? fmtCompact(spend)                  : "-")}
      {row("CPL",              cpl       > 0 ? formatCurrency(Math.round(cpl))    : "-")}
      {row("CAC",              cac       > 0 ? formatCurrency(Math.round(cac))    : "-")}
      {useTotalCac && row("Ad-only CAC", adCac > 0 ? formatCurrency(Math.round(adCac)) : "-")}
      {row("LTGP : CAC",       ratio     > 0 ? formatRatio(ratio)                 : "-", true)}

      <div className="mt-3 pt-3 border-t border-surface-border/50">
        {ratio > 0 ? (
          <>
            <div className="relative h-[3px] flex rounded-full overflow-visible mb-2">
              <div className="h-[3px] rounded-l-full bg-red-500"  style={{ width: "18.6%" }} />
              <div className="h-[3px] bg-yellow-500"              style={{ width: "18.7%" }} />
              <div className="h-[3px] rounded-r-full flex-1 bg-green-500" />
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border-2 border-surface-card transition-all duration-500"
                style={{ left: gaugePos(ratio), background: "#EA6B2A" }}
              />
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted text-[9px] font-sans">1:1</span>
              <span className="text-text-muted text-[9px] font-sans">{marker >= 10 ? Math.round(marker) : marker.toFixed(1)}:1</span>
              <span className="text-text-muted text-[9px] font-sans">takes off</span>
            </div>
          </>
        ) : (
          <div className="h-[3px] rounded-full bg-surface-border/40" />
        )}
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface Props {
  allData: Record<string, SourceRow[]>;
}

type SortDir = "asc" | "desc";

export function MarketingDashboard({ allData }: Props) {
  const { year } = useYear();
  const is2027 = year === 2027;
  const ltgp = ltgpForYear(year);
  const ltgpLabel = formatLtgp(year);

  const [period, setPeriod]   = useState<Period>(() => defaultPeriodForYear(year));
  const [sortKey, setSortKey] = useState<SortKey>("value");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  useEffect(() => {
    setPeriod(defaultPeriodForYear(year));
  }, [year]);

  const [goalPaidRev, setGoalPaidRev] = useGoal(
    GOAL_KEYS_2026.paidRev,
    GOALS_2026.paidRevenuePerMonth
  );
  const [goalOrgRev, setGoalOrgRev] = useGoal(
    GOAL_KEYS_2026.orgRev,
    GOALS_2026.organicRevenuePerMonth
  );
  const [goalAnnual, setGoalAnnual] = useGoal(
    GOAL_KEYS_2026.annual,
    GOALS_2026.annualRevenue
  );

  const yearData = useMemo<Record<string, SourceRow[]>>(() => {
    const out: Record<string, SourceRow[]> = {};
    for (const [k, rows] of Object.entries(allData)) out[k] = filterRowsByYear(rows, year);
    return out;
  }, [allData, year]);

  const filtered = useMemo<Record<string, SourceRow[]>>(() => {
    const out: Record<string, SourceRow[]> = {};
    for (const [k, rows] of Object.entries(yearData)) out[k] = filterByPeriod(rows, period, year);
    return out;
  }, [yearData, period, year]);

  const priorFiltered = useMemo<Record<string, SourceRow[]>>(() => {
    const out: Record<string, SourceRow[]> = {};
    for (const [k, rows] of Object.entries(allData)) out[k] = filterPriorPeriod(rows, period, year);
    return out;
  }, [allData, period, year]);

  const months = periodMonths(period, year);
  const anchor = getYearAnchor(year);
  const selectedMonthIndexes = periodMonthIndexes(period, year);

  const allRows  = useMemo(() => Object.values(filtered).flat(), [filtered]);
  const priorRows = useMemo(() => Object.values(priorFiltered).flat(), [priorFiltered]);
  const paidRows      = useMemo(() => CHANNEL_KEYS.flatMap((ch) => filtered[ch.key]      ?? []), [filtered]);
  const priorPaidRows = useMemo(() => CHANNEL_KEYS.flatMap((ch) => priorFiltered[ch.key] ?? []), [priorFiltered]);
  const organicRows   = useMemo(
    () => Object.entries(filtered).filter(([k]) => !PAID_SOURCES.has(k as Source)).flatMap(([, r]) => r),
    [filtered]
  );

  const baseline = useMemo(() => {
    const paid: SourceRow[] = [], org: SourceRow[] = [];
    for (const [k, rows] of Object.entries(allData)) {
      const ytd = rows.filter((r) => {
        const d = parsePeriodDate(r.period);
        return d && d.getFullYear() === year && d.getMonth() <= anchor.month;
      });
      (PAID_SOURCES.has(k as Source) ? paid : org).push(...ytd);
    }
    const pContracts = paid.reduce((s, r) => s + r.closed, 0);
    const pLeads     = paid.reduce((s, r) => s + r.leads, 0);
    const pValue     = paid.reduce((s, r) => s + r.contractValue, 0);
    const oContracts = org.reduce((s, r) => s + r.closed, 0);
    const oLeads     = org.reduce((s, r) => s + r.leads, 0);
    const oValue     = org.reduce((s, r) => s + r.contractValue, 0);
    const allContracts = pContracts + oContracts;
    const allValue     = pValue + oValue;
    return {
      paidCloseRate:  safeRatio(pContracts, pLeads),
      orgCloseRate:   safeRatio(oContracts, oLeads),
      paidAvgDeal:    safeRatio(pValue, pContracts),
      orgAvgDeal:     safeRatio(oValue, oContracts),
      blendedAvgDeal: safeRatio(allValue, allContracts),
      ytdValue: allValue,
      ytdContracts: allContracts,
      ytdReferralContracts: (allData.Referrals ?? [])
        .filter((r) => {
          const d = parsePeriodDate(r.period);
          return d && d.getFullYear() === year && d.getMonth() <= anchor.month;
        })
        .reduce((s, r) => s + r.closed, 0),
      moElapsed: anchor.monthsElapsed,
    };
  }, [allData, year, anchor.month, anchor.monthsElapsed]);

  const organic2026CloseRate = useMemo(() => {
    let leads = 0, closed = 0;
    for (const [k, rows] of Object.entries(allData)) {
      if (PAID_SOURCES.has(k as Source)) continue;
      for (const r of rows) {
        const d = parsePeriodDate(r.period);
        if (d && d.getFullYear() === 2026) {
          leads += r.leads;
          closed += r.closed;
        }
      }
    }
    return safeRatio(closed, leads);
  }, [allData]);

  const totalLeads         = allRows.reduce((s, r) => s + r.leads, 0);
  const totalContracts     = allRows.reduce((s, r) => s + r.closed, 0);
  const closeRate          = safePct(totalContracts, totalLeads);
  const totalContractValue = allRows.reduce((s, r) => s + r.contractValue, 0);
  const paidAdSpend        = paidRows.reduce((s, r) => s + r.adSpend, 0);
  const paidLeads          = paidRows.reduce((s, r) => s + r.leads, 0);
  const paidContracts      = paidRows.reduce((s, r) => s + r.closed, 0);
  const cpl                = paidAdSpend > 0 ? safeRatio(paidAdSpend, paidLeads) : 0;
  const cac                = paidAdSpend > 0 ? safeRatio(paidAdSpend, paidContracts) : 0;
  const cacLtgpRatio       = cac > 0 ? ltgp / cac : 0;

  const paidValue = paidRows.reduce((s, r) => s + r.contractValue, 0);
  const orgLeads  = organicRows.reduce((s, r) => s + r.leads, 0);
  const orgContracts = organicRows.reduce((s, r) => s + r.closed, 0);
  const orgValue     = organicRows.reduce((s, r) => s + r.contractValue, 0);

  const orgDerived = organicPlan();
  const startedMonths = startedMonthIndexes(selectedMonthIndexes, year);
  const periodPlan = is2027 ? planForMonths(selectedMonthIndexes) : null;
  const ytdMonthIndexes = Array.from({ length: anchor.monthsElapsed }, (_, i) => i);
  const ytdStartedMonths = startedMonthIndexes(ytdMonthIndexes, year);
  const yearPlan = fullYearPlan();

  const paidAvgDeal = is2027
    ? TARGETS_2027.avgDeal
    : (baseline.paidAvgDeal > 0 ? baseline.paidAvgDeal : baseline.blendedAvgDeal);
  const orgAvgDeal  = is2027
    ? TARGETS_2027.avgDeal
    : (baseline.orgAvgDeal  > 0 ? baseline.orgAvgDeal  : baseline.blendedAvgDeal);

  const paidContractsPerMo = is2027
    ? (periodPlan && months > 0 ? periodPlan.paidContracts / months : 0)
    : (paidAvgDeal > 0 ? goalPaidRev / paidAvgDeal : 0);
  const paidLeadsPerMo = is2027
    ? (periodPlan && months > 0 ? periodPlan.paidLeads / months : 0)
    : (baseline.paidCloseRate > 0 ? paidContractsPerMo / baseline.paidCloseRate : 0);
  const orgContractsPerMo = is2027
    ? orgDerived.contractsPerMonth
    : (orgAvgDeal > 0 ? goalOrgRev / orgAvgDeal : 0);
  const orgLeadsPerMo = is2027
    ? (organic2026CloseRate > 0 ? orgContractsPerMo / organic2026CloseRate : 0)
    : (baseline.orgCloseRate > 0 ? orgContractsPerMo / baseline.orgCloseRate : 0);
  const orgRevenueGoal = is2027 ? orgDerived.revenuePerMonth : goalOrgRev;

  const paidCloseDisplay = is2027
    ? (periodPlan ? periodPlan.impliedCloseRate * 100 : 0)
    : baseline.paidCloseRate * 100;
  const orgCloseDisplay = is2027 ? organic2026CloseRate * 100 : baseline.orgCloseRate * 100;

  const monthlyRunRate = baseline.moElapsed > 0 ? baseline.ytdValue / baseline.moElapsed : 0;
  const annualPace     = monthlyRunRate * 12;
  const contractPace   = baseline.moElapsed > 0 ? (baseline.ytdContracts / baseline.moElapsed) * 12 : 0;
  const contractProgress = TARGETS_2027.annualContracts > 0
    ? (baseline.ytdContracts / TARGETS_2027.annualContracts) * 100
    : 0;
  const referralYield = safeRatio(baseline.ytdReferralContracts, baseline.ytdContracts);
  const yieldChoice = yieldForLtgp(baseline.ytdContracts, baseline.ytdReferralContracts);
  const annualGoal = is2027 ? TARGETS_2027.annualRevenue : goalAnnual;
  const annualPct = annualGoal > 0 ? (annualPace / annualGoal) * 100 : 0;

  const ytdPaidRows = useMemo(
    () => CHANNEL_KEYS.flatMap((ch) => (allData[ch.key] ?? []).filter((r) => {
      const d = parsePeriodDate(r.period);
      return d && d.getFullYear() === year && d.getMonth() <= anchor.month;
    })),
    [allData, year, anchor.month]
  );
  const ytdPaidValue = ytdPaidRows.reduce((s, r) => s + r.contractValue, 0);
  const ytdPaidSpend = ytdPaidRows.reduce((s, r) => s + r.adSpend, 0);

  const actualLtgp = is2027 ? ltgpFromRevenue(paidValue, yieldChoice.yieldRate) : 0;
  const actualAgency = is2027 ? TARGETS_2027.agencyFeesPerMonth * startedMonths.length : 0;
  const actualTotalCac = paidAdSpend + actualAgency;
  const actualNetProfit = actualLtgp - actualTotalCac;
  const actualLtgpCac = actualTotalCac > 0 && actualLtgp > 0 ? actualLtgp / actualTotalCac : 0;
  const adOnlyCac = cac;

  const ytdActualLtgp = is2027 ? ltgpFromRevenue(ytdPaidValue, yieldChoice.yieldRate) : 0;
  const ytdActualAgency = is2027 ? TARGETS_2027.agencyFeesPerMonth * ytdStartedMonths.length : 0;
  const ytdActualNet = ytdActualLtgp - (ytdPaidSpend + ytdActualAgency);
  const netProfitYtdPct = TARGETS_2027.annualNetProfitGoal > 0
    ? (ytdActualNet / TARGETS_2027.annualNetProfitGoal) * 100
    : 0;

  const showJanuarySplit = is2027 && selectedMonthIndexes.includes(0);
  const targetRatio2027 = periodPlan?.targetLtgpCac || yearPlan.targetLtgpCac;

  const priorLeads         = priorRows.reduce((s, r) => s + r.leads, 0);
  const priorContracts     = priorRows.reduce((s, r) => s + r.closed, 0);
  const priorCloseRate     = safePct(priorContracts, priorLeads);
  const priorValue         = priorRows.reduce((s, r) => s + r.contractValue, 0);
  const priorPaidAdSpend   = priorPaidRows.reduce((s, r) => s + r.adSpend, 0);
  const priorPaidLeads     = priorPaidRows.reduce((s, r) => s + r.leads, 0);
  const priorPaidContracts = priorPaidRows.reduce((s, r) => s + r.closed, 0);
  const priorCpl           = priorPaidAdSpend > 0 ? safeRatio(priorPaidAdSpend, priorPaidLeads) : 0;
  const priorCac           = priorPaidAdSpend > 0 ? safeRatio(priorPaidAdSpend, priorPaidContracts) : 0;

  const sourceLeads = useMemo(() =>
    Object.entries(filtered)
      .map(([key, rows]) => ({ key, label: SOURCE_CONFIG[key]?.label ?? key, color: SOURCE_CONFIG[key]?.color ?? "#888", leads: rows.reduce((s, r) => s + r.leads, 0) }))
      .filter((s) => s.leads > 0).sort((a, b) => b.leads - a.leads),
    [filtered]
  );
  const maxLeads = sourceLeads[0]?.leads ?? 1;

  const sourceRevenue = useMemo(() =>
    Object.entries(filtered)
      .map(([key, rows]) => ({ key, label: SOURCE_CONFIG[key]?.label ?? key, color: SOURCE_CONFIG[key]?.color ?? "#888", value: rows.reduce((s, r) => s + r.contractValue, 0) }))
      .filter((s) => s.value > 0).sort((a, b) => b.value - a.value),
    [filtered]
  );
  const maxRevenue = sourceRevenue[0]?.value ?? 1;

  const tableRows = useMemo(() => {
    return Object.entries(filtered)
      .map(([key, rows]) => {
        const leads     = rows.reduce((s, r) => s + r.leads, 0);
        const contracts = rows.reduce((s, r) => s + r.closed, 0);
        const spend     = rows.reduce((s, r) => s + r.adSpend, 0);
        const value     = rows.reduce((s, r) => s + r.contractValue, 0);
        const isPaid    = PAID_SOURCES.has(key as Source);
        const closeRate = safePct(contracts, leads);
        const cpl       = isPaid && spend > 0 ? safeRatio(spend, leads) : 0;
        const cac       = isPaid && spend > 0 ? safeRatio(spend, contracts) : 0;
        const agencyShare = is2027 && isPaid && paidAdSpend > 0
          ? actualAgency * (spend / paidAdSpend)
          : is2027 && isPaid && paidAdSpend === 0
          ? actualAgency / 3
          : 0;
        const totalCac = spend + agencyShare;
        const sourceLtgp = is2027 && isPaid ? ltgpFromRevenue(value, yieldChoice.yieldRate) : ltgp * contracts;
        const ratio = is2027 && isPaid
          ? (totalCac > 0 && sourceLtgp > 0 ? sourceLtgp / totalCac : 0)
          : (cac > 0 ? ltgp / cac : 0);
        return { key, label: SOURCE_CONFIG[key]?.label ?? key, color: SOURCE_CONFIG[key]?.color ?? "#888", isPaid, leads, contracts, closeRate, value, cpl, cac, ratio };
      })
      .filter((r) => r.leads > 0 || r.value > 0);
  }, [filtered, ltgp, is2027, paidAdSpend, actualAgency, yieldChoice.yieldRate]);

  const sortedRows = useMemo(() => {
    return [...tableRows].sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "label")     return dir * a.label.localeCompare(b.label);
      if (sortKey === "leads")     return dir * (a.leads - b.leads);
      if (sortKey === "contracts") return dir * (a.contracts - b.contracts);
      if (sortKey === "closeRate") return dir * (a.closeRate - b.closeRate);
      if (sortKey === "value")     return dir * (a.value - b.value);
      if (sortKey === "cpl")       return dir * (a.cpl - b.cpl);
      if (sortKey === "cac")       return dir * (a.cac - b.cac);
      if (sortKey === "ratio")     return dir * (a.ratio - b.ratio);
      return 0;
    });
  }, [tableRows, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("desc"); }
  }

  function SortTh({ col, children }: { col: SortKey; children: React.ReactNode }) {
    const active = sortKey === col;
    return (
      <th
        onClick={() => toggleSort(col)}
        className="text-left px-3 py-2.5 cursor-pointer select-none whitespace-nowrap group"
      >
        <span className={`text-[10px] uppercase tracking-widest font-normal font-sans flex items-center gap-1 ${active ? "text-brand" : "text-text-muted"}`}>
          {children}
          <span className="opacity-50 group-hover:opacity-100 transition-opacity">
            {active ? (sortDir === "desc" ? "↓" : "↑") : "↕"}
          </span>
        </span>
      </th>
    );
  }

  const yearHasData = Object.values(yearData).flat().some(
    (r) => r.leads > 0 || r.contractValue > 0 || r.grossSales > 0 || r.adSpend > 0
  );

  return (
    <div>
      <p className="text-text-muted text-xs font-sans mb-6">
        {anchor.isComplete
          ? `${year} full year`
          : anchor.isFuture
          ? `${year} starts in January`
          : `${year} year to date`}
      </p>

      {!yearHasData && (
        <div className="bg-surface-card border border-surface-border rounded-2xl p-5 mb-6">
          <p className="text-text-secondary text-sm font-sans">
            No {year} tracker rows with activity yet. Goals and budgets below still use the {year} plan.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-8">
        {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`px-4 py-1.5 rounded-lg text-xs font-sans border transition-colors ${
              period === p
                ? "bg-brand/10 text-brand border-brand/30 font-medium"
                : "text-text-muted border-surface-border hover:text-text-secondary"
            }`}
          >
            {PERIOD_LABELS[p]}
          </button>
        ))}
      </div>

      {is2027 && (
        <div className="bg-surface-card border border-brand/30 rounded-2xl px-5 py-5 mb-6">
          <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-2">2027 contract goal</p>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <div>
              <p className="text-4xl font-bold text-brand tabular-nums leading-none">
                {formatNumber(baseline.ytdContracts)}
                <span className="text-text-muted text-lg font-medium"> / {formatNumber(TARGETS_2027.annualContracts)}</span>
              </p>
              <p className="text-text-muted text-[11px] font-sans mt-2">
                Contracts signed year to date · about {Math.round(TARGETS_2027.annualContracts / 12)} per month · paid plan {Math.round(yearPlan.paidContracts)} contracts
              </p>
            </div>
            <div className="border-l border-surface-border pl-4">
              <p className="text-sm font-medium text-text-primary tabular-nums font-sans">
                {Number.isFinite(contractPace) ? formatNumber(Math.round(contractPace)) : "0"}/yr pace
              </p>
              <p className="text-text-muted text-[11px] font-sans mt-1">
                {baseline.moElapsed} {baseline.moElapsed === 1 ? "month" : "months"} elapsed
              </p>
            </div>
          </div>
          <div className="h-2 rounded-full bg-surface-muted overflow-hidden mt-4">
            <div
              className={`h-full rounded-full transition-all duration-700 ${progColor(contractProgress)}`}
              style={{ width: `${Math.min(100, Number.isFinite(contractProgress) ? contractProgress : 0)}%` }}
            />
          </div>
          <p className="text-text-muted text-[10px] font-sans mt-2">
            {(Number.isFinite(contractProgress) ? contractProgress : 0).toFixed(0)}% of {formatNumber(TARGETS_2027.annualContracts)} contracts
          </p>
        </div>
      )}

      <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-3">Revenue</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="bg-surface-card border border-surface-border rounded-2xl px-5 py-5">
          <div className="flex items-start justify-between mb-2">
            <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Contract value</p>
            <DeltaBadge curr={totalContractValue} prev={priorValue} />
          </div>
          <p className="text-4xl font-bold text-brand tabular-nums leading-none">
            {displayMoney(totalContractValue)}
          </p>
          <p className="text-text-muted text-[11px] font-sans mt-2">Signed deals · committed revenue</p>
        </div>
        <div className="bg-surface-card border border-surface-border rounded-2xl px-5 py-5">
          <div className="flex items-start justify-between mb-2">
            <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Paid ad spend</p>
            <DeltaBadge curr={paidAdSpend} prev={priorPaidAdSpend} invert />
          </div>
          <p className="text-4xl font-bold text-text-primary tabular-nums leading-none">
            {displayMoney(paidAdSpend)}
          </p>
          <p className="text-text-muted text-[11px] font-sans mt-2">Meta · Google · Yelp</p>
        </div>
      </div>

      <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-3">Pipeline</p>
      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="bg-surface-card border border-surface-border rounded-2xl px-4 py-4">
          <div className="flex items-start justify-between mb-2">
            <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Total leads</p>
            <DeltaBadge curr={totalLeads} prev={priorLeads} />
          </div>
          <p className="text-2xl font-bold text-text-primary tabular-nums leading-none">
            {displayCount(totalLeads)}
          </p>
        </div>
        <div className="bg-surface-card border border-surface-border rounded-2xl px-4 py-4">
          <div className="flex items-start justify-between mb-2">
            <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Contracts signed</p>
            <DeltaBadge curr={totalContracts} prev={priorContracts} />
          </div>
          <p className="text-2xl font-bold text-brand tabular-nums leading-none">
            {displayCount(totalContracts)}
          </p>
          <p className="text-text-muted text-[11px] font-sans mt-1.5">All sources</p>
        </div>
        <div className="bg-surface-card border border-surface-border rounded-2xl px-4 py-4">
          <div className="flex items-start justify-between mb-2">
            <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Close rate</p>
            <DeltaBadge curr={closeRate} prev={priorCloseRate} />
          </div>
          <p className="text-2xl font-bold text-brand tabular-nums leading-none">
            {closeRate > 0 ? formatPercent(closeRate) : "-"}
          </p>
        </div>
      </div>

      {totalLeads > 0 && (
        <>
          <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-3">Conversion funnel</p>
          <div className="bg-surface-card border border-surface-border rounded-2xl p-5 mb-8">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-4">
                <div className="w-28 flex-shrink-0 text-right">
                  <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Leads</p>
                  <p className="text-text-primary text-lg font-bold tabular-nums font-sans">{formatNumber(totalLeads)}</p>
                </div>
                <div className="flex-1 h-8 rounded-lg bg-brand/20 overflow-hidden">
                  <div className="h-full bg-brand rounded-lg transition-all duration-700" style={{ width: "100%" }} />
                </div>
              </div>

              <div className="flex items-center gap-4 py-1">
                <div className="w-28 flex-shrink-0" />
                <div className="flex-1 flex items-center gap-2 pl-3">
                  <div className="w-px h-5 bg-surface-border" />
                  <span className="text-text-muted text-[10px] font-sans">
                    {closeRate > 0 ? `${formatPercent(closeRate)} close rate` : "-"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-28 flex-shrink-0 text-right">
                  <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Contracts</p>
                  <p className="text-text-primary text-lg font-bold tabular-nums font-sans">{formatNumber(totalContracts)}</p>
                </div>
                <div className="flex-1 h-8 rounded-lg bg-surface-muted overflow-hidden">
                  <div
                    className="h-full bg-brand/60 rounded-lg transition-all duration-700"
                    style={{ width: totalLeads > 0 ? `${(totalContracts / totalLeads) * 100}%` : "0%" }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-4 py-1">
                <div className="w-28 flex-shrink-0" />
                <div className="flex-1 flex items-center gap-2 pl-3">
                  <div className="w-px h-5 bg-surface-border" />
                  <span className="text-text-muted text-[10px] font-sans">
                    × {is2027 ? "paid LTGP from 30% margin and referral yield" : `${ltgpLabel} LTGP`} · avg deal {totalContracts > 0 && totalContractValue > 0 ? fmtCompact(totalContractValue / totalContracts) : "-"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-28 flex-shrink-0 text-right">
                  <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Value</p>
                  <p className="text-brand text-lg font-bold tabular-nums font-sans">
                    {totalContractValue > 0 ? fmtCompact(totalContractValue) : "-"}
                  </p>
                </div>
                <div className="flex-1 h-8 rounded-lg bg-surface-muted overflow-hidden">
                  <div
                    className="h-full rounded-lg transition-all duration-700"
                    style={{
                      width: totalContracts > 0 ? `${Math.min(100, (totalContracts / totalLeads) * 100)}%` : "0%",
                      background: "linear-gradient(90deg, #EA6B2A 0%, #f08a52 100%)",
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <div className="flex items-baseline justify-between mb-3 gap-3 flex-wrap">
        <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Goals</p>
        {is2027 ? (
          <p className="text-text-muted text-[10px] font-sans">
            2027 plan · paid leads from {formatPercent(TARGETS_2027.leadToCloseRate * 100)} lead to close · organic leads from 2026 close {organic2026CloseRate > 0 ? formatPercent(orgCloseDisplay) : "-"}
          </p>
        ) : (baseline.paidCloseRate > 0 || baseline.orgCloseRate > 0) ? (
          <p className="text-text-muted text-[10px] font-sans">
            YTD data · paid close {formatPercent(baseline.paidCloseRate * 100)} · organic close {formatPercent(baseline.orgCloseRate * 100)} · blended avg deal {baseline.blendedAvgDeal > 0 ? fmtCompact(baseline.blendedAvgDeal) : "-"}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <GoalTrack
          trackLabel="Paid ads"
          color="#EA6B2A"
          months={months}
          revenueGoal={is2027 ? (periodPlan?.paidRevenue ?? 0) : goalPaidRev}
          onChangeRevenue={is2027 ? undefined : setGoalPaidRev}
          leadsPerMonth={paidLeadsPerMo}
          contractsPerMonth={paidContractsPerMo}
          currLeads={paidLeads}
          currContracts={paidContracts}
          currValue={paidValue}
          closeRatePct={paidCloseDisplay}
          avgDeal={paidAvgDeal}
          editable={!is2027}
          headlineMode={is2027 ? "period" : "month"}
          periodTargets={is2027 && periodPlan ? {
            leads: periodPlan.paidLeads,
            contracts: periodPlan.paidContracts,
            revenue: periodPlan.paidRevenue,
          } : undefined}
        />
        <GoalTrack
          trackLabel="Organic & other"
          color="#34d399"
          months={months}
          revenueGoal={orgRevenueGoal}
          onChangeRevenue={is2027 ? undefined : setGoalOrgRev}
          leadsPerMonth={orgLeadsPerMo}
          contractsPerMonth={orgContractsPerMo}
          currLeads={orgLeads}
          currContracts={orgContracts}
          currValue={orgValue}
          closeRatePct={orgCloseDisplay}
          avgDeal={orgAvgDeal}
          editable={!is2027}
        />
      </div>

      {is2027 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div className="bg-surface-card border border-surface-border rounded-2xl p-5">
            <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-2">Referral yield</p>
            <p className="text-3xl font-bold text-brand tabular-nums font-sans">
              {baseline.ytdContracts > 0 ? formatPercent(referralYield * 100) : "-"}
            </p>
            <p className="text-text-muted text-[11px] font-sans mt-2">
              Closed referrals / total contracts year to date
            </p>
            <p className="text-text-muted text-[11px] font-sans mt-1">
              Target 26.5% · 2026 baseline 16.5%
            </p>
            <p className="text-text-muted text-[11px] font-sans mt-1">
              LTGP uses {yieldChoice.usingBaseline ? "the 16.5% baseline" : "the 2027 year-to-date yield"}
              {yieldChoice.usingBaseline ? " until 30 contracts are signed" : ""}.
            </p>
            <div className="h-1.5 rounded-full bg-surface-muted overflow-hidden mt-3">
              <div
                className={`h-full rounded-full ${progColor(safePct(referralYield, TARGETS_2027.referralYieldTarget))}`}
                style={{ width: `${Math.min(100, safePct(referralYield, TARGETS_2027.referralYieldTarget))}%` }}
              />
            </div>
          </div>

          <div className="bg-surface-card border border-surface-border rounded-2xl p-5">
            <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-2">Paid ad budget</p>
            <div className="flex flex-wrap gap-6">
              <div>
                <p className="text-2xl font-bold text-text-primary tabular-nums font-sans">
                  {displayMoney(paidAdSpend)}
                </p>
                <p className="text-text-muted text-[11px] font-sans mt-1">
                  Actual spend vs {periodPlan && periodPlan.budget > 0 ? fmtCompact(periodPlan.budget) : "-"} budget
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold text-text-primary tabular-nums font-sans">
                  {actualTotalCac > 0 && paidContracts > 0 ? formatCurrency(Math.round(actualTotalCac / paidContracts)) : "-"}
                </p>
                <p className="text-text-muted text-[11px] font-sans mt-1">
                  Total CAC vs {periodPlan && periodPlan.targetCacPerContract > 0 ? formatCurrency(Math.round(periodPlan.targetCacPerContract)) : "-"} target
                </p>
                <p className="text-text-muted text-[11px] font-sans mt-1">
                  Ad-only CAC {adOnlyCac > 0 ? formatCurrency(Math.round(adOnlyCac)) : "-"} vs {periodPlan && periodPlan.adOnlyTargetCac > 0 ? formatCurrency(Math.round(periodPlan.adOnlyTargetCac)) : "-"} max
                </p>
              </div>
            </div>
            <p className="text-text-muted text-[11px] font-sans mt-3">
              Agency fees {fmtCompact(actualAgency)} for {startedMonths.length} started {startedMonths.length === 1 ? "month" : "months"} in this period
            </p>
            {showJanuarySplit && (
              <p className="text-text-muted text-[11px] font-sans mt-2">
                January channel split: Meta {fmtCompact(TARGETS_2027.januaryChannelBudget.Meta_Ads)} · Google {fmtCompact(TARGETS_2027.januaryChannelBudget.Google_Ads)} · Yelp {fmtCompact(TARGETS_2027.januaryChannelBudget.Yelp)}
              </p>
            )}
          </div>
        </div>
      )}

      {is2027 && (
        <div className="bg-surface-card border border-brand/30 rounded-2xl p-5 mb-4">
          <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-2">Net profit from paid</p>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <div>
              <p className={`text-3xl font-bold tabular-nums font-sans ${actualNetProfit < 0 ? "text-red-500" : "text-brand"}`}>
                {yearHasData || startedMonths.length > 0 ? displaySignedMoney(actualNetProfit) : "$0"}
              </p>
              <p className="text-text-muted text-[11px] font-sans mt-2">
                Period actual vs {periodPlan ? displaySignedMoney(periodPlan.targetNetProfit) : "-"} target
              </p>
            </div>
            <div className="border-l border-surface-border pl-4">
              <p className={`text-sm font-medium tabular-nums font-sans ${ytdActualNet < 0 ? "text-red-500" : "text-text-primary"}`}>
                {displaySignedMoney(ytdActualNet)} YTD
              </p>
              <p className="text-text-muted text-[11px] font-sans mt-1">
                Toward {fmtCompact(TARGETS_2027.annualNetProfitGoal)} annual headline goal
              </p>
            </div>
          </div>
          <div className="h-2 rounded-full bg-surface-muted overflow-hidden mt-4">
            <div
              className={`h-full rounded-full ${progColor(Math.max(0, netProfitYtdPct))}`}
              style={{ width: `${Math.min(100, Math.max(0, Number.isFinite(netProfitYtdPct) ? netProfitYtdPct : 0))}%` }}
            />
          </div>
          <p className="text-text-muted text-[10px] font-sans mt-2">
            {(Number.isFinite(netProfitYtdPct) ? netProfitYtdPct : 0).toFixed(0)}% of {fmtCompact(TARGETS_2027.annualNetProfitGoal)} · full-year plan {displaySignedMoney(yearPlan.targetNetProfit)}
          </p>
        </div>
      )}

      <div className="bg-surface-card border border-surface-border rounded-2xl p-5 mb-8">
        <div className="flex items-start justify-between mb-1">
          <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Annual revenue</p>
          {!is2027 && (
            <button
              onClick={() => {
                const raw = window.prompt(
                  "Annual revenue goal (e.g. 25000000 or 25M):",
                  goalAnnual.toString()
                );
                if (raw) {
                  const cleaned = raw.replace(/[$,\s]/g, "");
                  const v = cleaned.endsWith("M") || cleaned.endsWith("m") ? parseFloat(cleaned) * 1_000_000 : parseFloat(cleaned);
                  if (!isNaN(v) && v > 0) setGoalAnnual(v);
                }
              }}
              className="text-text-muted hover:text-brand transition-colors"
              title="Edit annual target"
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                <path d="M8.5 1.5l2 2-7 7H1.5v-2l7-7z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
        <div className="flex items-baseline gap-4 mb-4 flex-wrap">
          <div>
            <p className="text-3xl font-bold text-brand tabular-nums font-sans">{fmtCompact(annualPace)}<span className="text-text-muted text-base font-normal">/yr pace</span></p>
            <p className="text-text-muted text-[11px] font-sans mt-1">
              {fmtCompact(monthlyRunRate)}/mo run rate · {baseline.moElapsed} {baseline.moElapsed === 1 ? "month" : "months"} of {anchor.isComplete ? "full-year" : "YTD"} data
            </p>
          </div>
          <div className="border-l border-surface-border pl-4">
            {is2027 && !yearHasData ? (
              <>
                <p className="text-sm font-medium font-sans text-text-secondary">No 2027 revenue yet</p>
                <p className="text-text-muted text-[11px] font-sans">vs {fmtCompact(annualGoal)} target</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium font-sans tabular-nums" style={{
                  color: annualPace >= annualGoal ? "#22c55e" : annualPace >= annualGoal * 0.7 ? "#EA6B2A" : "#ef4444"
                }}>
                  {annualPace >= annualGoal
                    ? `↑ ${fmtCompact(annualPace - annualGoal)} ahead`
                    : `↓ ${fmtCompact(Math.max(0, annualGoal - annualPace))} behind`}
                </p>
                <p className="text-text-muted text-[11px] font-sans">vs {fmtCompact(annualGoal)} target</p>
              </>
            )}
          </div>
        </div>
        <div className="h-2 rounded-full bg-surface-muted overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${progColor(annualPct)}`}
            style={{ width: `${Math.min(100, Number.isFinite(annualPct) ? annualPct : 0)}%` }}
          />
        </div>
        <p className="text-text-muted text-[10px] font-sans mt-2">
          {(Number.isFinite(annualPct) ? annualPct : 0).toFixed(0)}% of {fmtCompact(annualGoal)} annual goal · needs {fmtCompact(annualGoal / 12)}/mo to hit
          {is2027 ? ` · $${TARGETS_2027.annualRevenue.toLocaleString("en-US")} = ${formatNumber(TARGETS_2027.annualContracts)} × ${formatCurrency(TARGETS_2027.avgDeal)} average deal` : ""}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        {sourceLeads.length > 0 && (
          <div className="bg-surface-card border border-surface-border rounded-2xl p-5">
            <p className="text-text-primary text-xs font-medium font-sans mb-4">Leads by source</p>
            <div className="flex flex-col gap-3">
              {sourceLeads.map((s) => (
                <div key={s.key} className="grid items-center gap-3" style={{ gridTemplateColumns: "80px 1fr 36px" }}>
                  <span className="text-text-secondary text-xs font-sans truncate">{s.label}</span>
                  <div className="h-[3px] rounded-full bg-surface-muted overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(s.leads / maxLeads) * 100}%`, background: s.color }} />
                  </div>
                  <span className="text-text-muted text-[11px] font-sans text-right tabular-nums">{s.leads}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {sourceRevenue.length > 0 && (
          <div className="bg-surface-card border border-surface-border rounded-2xl p-5">
            <p className="text-text-primary text-xs font-medium font-sans mb-4">Revenue by source</p>
            <div className="flex flex-col gap-3">
              {sourceRevenue.map((s) => (
                <div key={s.key} className="grid items-center gap-3" style={{ gridTemplateColumns: "80px 1fr 52px" }}>
                  <span className="text-text-secondary text-xs font-sans truncate">{s.label}</span>
                  <div className="h-[3px] rounded-full bg-surface-muted overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(s.value / maxRevenue) * 100}%`, background: s.color }} />
                  </div>
                  <span className="text-text-muted text-[11px] font-sans text-right tabular-nums">{fmtCompact(s.value)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-2 mb-3">
        <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Optimization signals</p>
        <p className="text-text-muted text-[10px] font-sans">· paid channels only</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
        <div className="bg-surface-card border border-surface-border rounded-2xl px-4 py-4">
          <div className="flex items-start justify-between mb-2">
            <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Paid CPL</p>
            <DeltaBadge curr={cpl} prev={priorCpl} invert />
          </div>
          <p className="text-2xl font-bold text-text-primary tabular-nums leading-none">
            {cpl > 0 ? formatCurrency(Math.round(cpl)) : "-"}
          </p>
          <p className="text-text-muted text-[11px] font-sans mt-1.5">Paid ad spend ÷ paid leads</p>
        </div>
        <div className="bg-surface-card border border-surface-border rounded-2xl px-4 py-4">
          <div className="flex items-start justify-between mb-2">
            <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans">Paid CAC</p>
            <DeltaBadge curr={cac} prev={priorCac} invert />
          </div>
          <p className="text-2xl font-bold text-text-primary tabular-nums leading-none">
            {cac > 0 ? formatCurrency(Math.round(cac)) : "-"}
          </p>
          <p className="text-text-muted text-[11px] font-sans mt-1.5">{is2027 ? "Ad spend only ÷ paid contracts" : "Paid ad spend ÷ paid contracts"}</p>
        </div>
        <Stat label="Close rate" value={closeRate > 0 ? formatPercent(closeRate) : "-"} sub="All sources" accent />
      </div>

      <div className="bg-surface-card border border-surface-border rounded-2xl p-5 mb-8">
        <div className="flex items-baseline gap-3 mb-1 flex-wrap">
          <p className="text-text-secondary text-xs font-medium font-sans">Paid LTGP : CAC</p>
          <p className="text-text-muted text-[11px] font-sans">
            {is2027
              ? `Actual vs target ${formatRatio(targetRatio2027)} · total CAC includes agency fees`
              : `${ltgpLabel} lifetime gross profit per customer`}
          </p>
        </div>
        <p className="text-3xl font-bold text-brand tabular-nums mb-4 leading-none">
          {is2027
            ? (actualLtgpCac > 0 ? formatRatio(actualLtgpCac) : "-")
            : (cacLtgpRatio > 0 ? formatRatio(cacLtgpRatio) : "-")}
        </p>
        {is2027 && (
          <p className="text-text-muted text-[11px] font-sans mb-4">
            Target {formatRatio(targetRatio2027)} · LTGP {actualLtgp > 0 ? fmtCompact(actualLtgp) : "-"} · total CAC {actualTotalCac > 0 ? fmtCompact(actualTotalCac) : "-"}
          </p>
        )}
        {(is2027 ? actualLtgpCac : cacLtgpRatio) > 0 && (
          <>
            <div className="relative h-[5px] flex rounded-full overflow-visible mb-5">
              <div className="h-[5px] rounded-l-full bg-red-500"   style={{ width: "18.6%" }} />
              <div className="h-[5px] bg-yellow-500"               style={{ width: "18.7%" }} />
              <div className="h-[5px] rounded-r-full flex-1 bg-green-500" />
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-surface-card transition-all duration-500"
                style={{ left: gaugePos(is2027 ? actualLtgpCac : cacLtgpRatio), background: "#EA6B2A" }}
              />
            </div>
            <div className="flex gap-4 flex-wrap">
              {(is2027
                ? [
                    { color: "#ef4444", label: "< 1:1, losing money" },
                    { color: "#eab308", label: `1-${formatRatio(targetRatio2027)}, below target` },
                    { color: "#22c55e", label: `${formatRatio(targetRatio2027)}+, on plan` },
                  ]
                : [
                    { color: "#ef4444", label: "< 1:1, losing money" },
                    { color: "#eab308", label: "1-3:1, will not scale" },
                    { color: "#22c55e", label: "3:1+, takes off" },
                  ]
              ).map((l) => (
                <div key={l.label} className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: l.color }} />
                  <span className="text-text-muted text-[11px] font-sans">{l.label}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {sortedRows.length > 0 && (
        <>
          <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-3">Source efficiency</p>
          <div className="bg-surface-card border border-surface-border rounded-2xl overflow-x-auto mb-8">
            <table className="w-full text-sm font-sans">
              <thead>
                <tr className="border-b border-surface-border">
                  <SortTh col="label">Source</SortTh>
                  <SortTh col="leads">Leads</SortTh>
                  <SortTh col="contracts">Contracts</SortTh>
                  <SortTh col="closeRate">Close %</SortTh>
                  <SortTh col="value">Contract value</SortTh>
                  <SortTh col="cpl">CPL</SortTh>
                  <SortTh col="cac">CAC</SortTh>
                  <SortTh col="ratio">LTGP:CAC</SortTh>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((r) => (
                  <tr key={r.key} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-muted/40 transition-colors">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: r.color }} />
                        <span className="text-text-primary text-xs font-medium">{r.label}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs tabular-nums">{r.leads > 0 ? formatNumber(r.leads) : "-"}</td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs tabular-nums">{r.contracts > 0 ? formatNumber(r.contracts) : "-"}</td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs tabular-nums">{r.closeRate > 0 ? formatPercent(r.closeRate) : "-"}</td>
                    <td className="px-3 py-2.5 text-brand text-xs font-medium tabular-nums">{r.value > 0 ? fmtCompact(r.value) : "-"}</td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs tabular-nums">{r.cpl > 0 ? formatCurrency(Math.round(r.cpl)) : "-"}</td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs tabular-nums">{r.cac > 0 ? formatCurrency(Math.round(r.cac)) : "-"}</td>
                    <td className="px-3 py-2.5 text-xs tabular-nums">
                      {r.ratio > 0 ? (
                        <span className={`font-medium ${r.ratio >= 3 ? "text-green-600" : r.ratio >= 1 ? "text-yellow-600" : "text-red-500"}`}>
                          {formatRatio(r.ratio)}
                        </span>
                      ) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-3">Paid channels</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {CHANNEL_KEYS.map((ch) => {
          const rows = filtered[ch.key] ?? [];
          const spend = rows.reduce((s, r) => s + r.adSpend, 0);
          const agencyShare = is2027
            ? (paidAdSpend > 0 ? actualAgency * (spend / paidAdSpend) : actualAgency / 3)
            : 0;
          return (
            <ChannelCard
              key={ch.key}
              label={ch.label}
              color={ch.color}
              rows={rows}
              ltgp={ltgp}
              agencyFees={agencyShare}
              yieldRate={is2027 ? yieldChoice.yieldRate : undefined}
              targetRatio={is2027 ? targetRatio2027 : 3}
              useTotalCac={is2027}
            />
          );
        })}
      </div>
    </div>
  );
}
