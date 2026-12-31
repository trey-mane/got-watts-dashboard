"use client";

import { useMemo } from "react";
import { LeadToCloseData } from "@/types";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatCard } from "@/components/ui/StatCard";
import { LeadToCloseChart } from "@/components/lead-to-close/LeadToCloseChart";
import { RepTable } from "@/components/lead-to-close/RepTable";
import { RepMonthGrid } from "@/components/lead-to-close/RepMonthGrid";
import { DealList } from "@/components/lead-to-close/DealList";
import { formatCount, formatDaysLabeled, formatPct } from "@/components/lead-to-close/format";
import { useYear } from "@/components/year/YearProvider";
import {
  dealsForYear,
  kpisFromDeals,
  monthsFromDeals,
  repMonthsFromDeals,
  repsFromDeals,
} from "@/lib/lead-to-close-year";

export function LeadToCloseDashboard({ data }: { data: LeadToCloseData }) {
  const { year } = useYear();

  const yearDeals = useMemo(() => dealsForYear(data.deals, year), [data.deals, year]);
  const kpis = useMemo(() => kpisFromDeals(yearDeals), [yearDeals]);
  const months = useMemo(() => monthsFromDeals(yearDeals), [yearDeals]);
  const reps = useMemo(() => repsFromDeals(yearDeals), [yearDeals]);
  const repMonths = useMemo(() => repMonthsFromDeals(yearDeals), [yearDeals]);

  const hasSheetData =
    data.kpis.deals !== null ||
    data.months.length > 0 ||
    data.reps.length > 0 ||
    data.deals.length > 0;

  return (
    <div className="min-w-0">
      <SectionHeader
        title={`Lead in to Contract Signed, ${year}`}
        subtitle={`Days from lead created to contract signed for ${year} deals, grouped by signed date`}
      />

      {!hasSheetData ? (
        <div className="bg-surface-card border border-surface-border rounded-2xl p-10 text-center mt-6">
          <p className="text-text-muted text-sm">
            No data yet. Add rows to the{" "}
            <span className="text-text-secondary font-medium">Lead to Close</span> tab in the tracker.
          </p>
        </div>
      ) : yearDeals.length === 0 ? (
        <div className="bg-surface-card border border-surface-border rounded-2xl p-10 text-center mt-6">
          <p className="text-text-secondary text-sm font-medium">No {year} signed deals yet</p>
          <p className="text-text-muted text-xs mt-1">
            Deals are assigned to a year by the contract signed date.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 mt-6">
            <StatCard
              label={kpis.labels.deals}
              value={formatCount(kpis.deals)}
              sub="Signed deals in this year"
            />
            <StatCard
              label={kpis.labels.medianDays}
              value={formatDaysLabeled(kpis.medianDays, "days")}
              sub="Half of deals are at or under this"
              highlight
            />
            <StatCard
              label={kpis.labels.averageDays}
              value={formatDaysLabeled(kpis.averageDays, "days")}
              sub="Mean across signed deals"
            />
            <StatCard
              label={kpis.labels.within30}
              value={formatPct(kpis.within30Pct)}
              sub="Signed in 30 days or less"
            />
          </div>

          <div className="mb-8">
            <LeadToCloseChart months={months} />
          </div>

          <div className="mb-8">
            <RepTable reps={reps} />
          </div>

          <div className="mb-8">
            <RepMonthGrid columns={repMonths.columns} rows={repMonths.rows} />
          </div>

          <DealList deals={yearDeals} />

          {data.notes.length > 0 && (
            <div className="mt-10 pt-6 border-t border-surface-border">
              <p className="text-text-muted text-[10px] uppercase tracking-widest font-sans mb-2">Notes</p>
              <ul className="space-y-1.5">
                {data.notes.map((note, i) => (
                  <li key={i} className="text-text-muted text-xs font-sans leading-relaxed">
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
