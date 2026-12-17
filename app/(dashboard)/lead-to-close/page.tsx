import { getLeadToClose } from "@/lib/google-sheets";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatCard } from "@/components/ui/StatCard";
import { LeadToCloseChart } from "@/components/lead-to-close/LeadToCloseChart";
import { RepTable } from "@/components/lead-to-close/RepTable";
import { RepMonthGrid } from "@/components/lead-to-close/RepMonthGrid";
import { DealList } from "@/components/lead-to-close/DealList";
import { formatCount, formatDaysLabeled, formatPct } from "@/components/lead-to-close/format";

export const revalidate = 300;

export default async function LeadToClosePage() {
  const data = await getLeadToClose();
  const hasData =
    data.kpis.deals !== null ||
    data.months.length > 0 ||
    data.reps.length > 0 ||
    data.deals.length > 0;

  return (
    <div className="min-w-0">
      <SectionHeader
        title="Lead in to Contract Signed, 2026"
        subtitle={
          data.subtitle ||
          "Days from lead created to contract signed for 2026 company-generated inbound leads"
        }
      />

      {!hasData ? (
        <div className="bg-surface-card border border-surface-border rounded-2xl p-10 text-center">
          <p className="text-text-muted text-sm">
            No data yet. Add rows to the{" "}
            <span className="text-text-secondary font-medium">Lead to Close</span> tab in the tracker.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <StatCard
              label={data.kpis.labels.deals}
              value={formatCount(data.kpis.deals)}
              sub="Signed deals in this set"
            />
            <StatCard
              label={data.kpis.labels.medianDays}
              value={formatDaysLabeled(data.kpis.medianDays, "days")}
              sub="Half of deals are at or under this"
              highlight
            />
            <StatCard
              label={data.kpis.labels.averageDays}
              value={formatDaysLabeled(data.kpis.averageDays, "days")}
              sub="Mean across signed deals"
            />
            <StatCard
              label={data.kpis.labels.within30}
              value={formatPct(data.kpis.within30Pct)}
              sub="Signed in 30 days or less"
            />
          </div>

          <div className="mb-8">
            <LeadToCloseChart months={data.months} />
          </div>

          <div className="mb-8">
            <RepTable reps={data.reps} />
          </div>

          <div className="mb-8">
            <RepMonthGrid columns={data.repMonthColumns} rows={data.repMonths} />
          </div>

          <DealList deals={data.deals} />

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
