"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LeadToCloseDeal } from "@/types";
import { formatDaysLabeled } from "./format";
import {
  MONTHS,
  ViewDeal,
  asViewDeals,
  average,
  chartPoints,
  daysOf,
  firstName,
  gridValue,
  joinNames,
  median,
  monthRowsFor,
  oneDecimal,
  repStatsFor,
  repsByVolume,
  shortDate,
  trimDecimal,
} from "./stats";

const MONTH_SORTS = [
  "Month, Jan to Dec",
  "Most deals",
  "Median, low to high",
  "Median, high to low",
  "Average, low to high",
  "Average, high to low",
];

const REP_SORTS = [
  "Most deals",
  "Median, fastest first",
  "Median, slowest first",
  "Average, fastest first",
  "Average, slowest first",
  "% within 30 days",
  "Rep name",
];

const LIST_SORTS = ["Lead date", "Signed date", "Days", "Customer", "Rep", "Source"];
const GRID_METRICS = ["Median", "Average", "Deals"] as const;
type GridMetric = (typeof GRID_METRICS)[number];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 w-full sm:w-44">
      <span className="text-[11px] text-text-muted font-sans">{label}</span>
      {children}
    </label>
  );
}

const controlClass =
  "w-full bg-white border border-surface-border rounded-lg px-2.5 py-1.5 text-sm text-text-primary font-sans focus:outline-none focus:border-brand/40";

function Filters({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3 mb-4">{children}</div>;
}

function DataTable({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm font-sans border-collapse">{children}</table>
    </div>
  );
}

function Th({ children, align = "left" }: { children: ReactNode; align?: "left" | "right" }) {
  return (
    <th
      className={`px-2 py-2 text-xs font-medium text-text-muted border-b border-surface-border whitespace-nowrap ${
        align === "right" ? "text-right" : "text-left"
      }`}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  align = "left",
  strong = false,
}: {
  children: ReactNode;
  align?: "left" | "right";
  strong?: boolean;
}) {
  return (
    <td
      className={`px-2 py-2 border-b border-surface-border/70 whitespace-nowrap tabular-nums ${
        align === "right" ? "text-right" : "text-left"
      } ${strong ? "text-text-primary font-medium" : "text-text-secondary"}`}
    >
      {children}
    </td>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload: { median: number | null; average: number | null; deals: number } }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="bg-white border border-surface-border rounded-lg px-3 py-2">
      <p className="text-text-secondary text-xs mb-1">{label}</p>
      {row.deals === 0 ? (
        <p className="text-xs text-text-muted">No signed deals</p>
      ) : (
        <>
          <p className="text-xs text-text-secondary">
            Median: <span className="text-text-primary font-medium">{formatDaysLabeled(row.median, "days")}</span>
          </p>
          <p className="text-xs text-text-secondary">
            Average: <span className="text-text-primary font-medium">{formatDaysLabeled(row.average, "days")}</span>
          </p>
          <p className="text-xs text-text-muted mt-1">{row.deals} deals</p>
        </>
      )}
    </div>
  );
}

function lede(deals: ViewDeal[]): string {
  const timed = deals.filter((deal) => deal.days !== null);
  const xs = daysOf(timed);
  if (!xs.length) return "";
  const med = median(xs);
  let text = `Half of the ${timed.length} company-lead deals signed within ${trimDecimal(med)} days of the lead coming in.`;
  const ranked = repStatsFor(timed, repsByVolume(timed), "Most deals");
  if (ranked.length >= 2 && ranked[0].median > 0) {
    const ratio = ranked[1].median / ranked[0].median;
    const a = firstName(ranked[0].rep);
    const b = firstName(ranked[1].rep);
    if (ratio >= 1.6 && ratio <= 2.4) {
      text += ` ${a}'s median is ${trimDecimal(ranked[0].median)} days, about half of ${b}'s ${trimDecimal(ranked[1].median)} days.`;
    } else {
      text += ` ${a}'s median is ${trimDecimal(ranked[0].median)} days. ${b}'s is ${trimDecimal(ranked[1].median)} days.`;
    }
  }
  return text;
}

export function LeadToCloseView({ deals, notes }: { deals: LeadToCloseDeal[]; notes: string[] }) {
  const rows = useMemo(() => asViewDeals(deals), [deals]);
  const repNames = useMemo(() => repsByVolume(rows), [rows]);
  const sources = useMemo(
    () => Array.from(new Set(rows.map((deal) => deal.source).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [rows]
  );

  const [chartRep, setChartRep] = useState("All reps");
  const [monthSort, setMonthSort] = useState(MONTH_SORTS[0]);
  const [repMonth, setRepMonth] = useState("All months");
  const [repSort, setRepSort] = useState(REP_SORTS[0]);
  const [gridMetric, setGridMetric] = useState<GridMetric>("Median");
  const [listRep, setListRep] = useState("All reps");
  const [listMonth, setListMonth] = useState("All months");
  const [listSource, setListSource] = useState("All sources");
  const [search, setSearch] = useState("");
  const [listSort, setListSort] = useState("Lead date");
  const [listDir, setListDir] = useState("Ascending");

  const chartDeals = useMemo(
    () => (chartRep === "All reps" ? rows : rows.filter((deal) => deal.rep === chartRep)),
    [rows, chartRep]
  );
  const monthTable = useMemo(() => monthRowsFor(chartDeals, monthSort), [chartDeals, monthSort]);
  const chart = useMemo(() => chartPoints(chartDeals), [chartDeals]);

  const repDeals = useMemo(
    () => (repMonth === "All months" ? rows : rows.filter((deal) => MONTHS[deal.month] === repMonth)),
    [rows, repMonth]
  );
  const repRows = useMemo(() => repStatsFor(repDeals, repNames, repSort), [repDeals, repNames, repSort]);

  const listDeals = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = rows.filter(
      (deal) =>
        (listRep === "All reps" || deal.rep === listRep) &&
        (listMonth === "All months" || MONTHS[deal.month] === listMonth) &&
        (listSource === "All sources" || deal.source === listSource) &&
        (!query || deal.customer.toLowerCase().includes(query))
    );
    const dir = listDir === "Ascending" ? 1 : -1;
    const missing = dir > 0 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
    return filtered.sort((a, b) => {
      let delta = 0;
      if (listSort === "Days") delta = (a.days ?? missing) - (b.days ?? missing);
      else if (listSort === "Signed date") delta = (a.signedSort || missing) - (b.signedSort || missing);
      else if (listSort === "Customer") delta = a.customer.localeCompare(b.customer);
      else if (listSort === "Rep") delta = a.rep.localeCompare(b.rep);
      else if (listSort === "Source") delta = a.source.localeCompare(b.source);
      else delta = (a.leadCreatedSort || missing) - (b.leadCreatedSort || missing);
      return dir * delta || a.leadCreatedSort - b.leadCreatedSort;
    });
  }, [rows, listRep, listMonth, listSource, search, listSort, listDir]);

  const listDays = daysOf(listDeals);
  const allDays = daysOf(rows);
  const summary = lede(rows);

  const few = useMemo(() => repStatsFor(rows, repNames, "Rep name").filter((row) => row.n > 0 && row.n <= 3), [rows, repNames]);
  const many = useMemo(() => repStatsFor(rows, repNames, "Most deals").filter((row) => row.n > 3), [rows, repNames]);

  if (!rows.length) {
    return (
      <div>
        <Header />
        <p className="text-sm text-text-muted mt-6">No deals yet. New signed deals show up here as they are added to the sheet.</p>
      </div>
    );
  }

  return (
    <div className="min-w-0 max-w-5xl">
      <Header />
      <p className="text-sm text-text-secondary mt-4 leading-relaxed">{summary}</p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-5 mt-6">
        <Metric value={String(rows.length)} label="Deals" />
        <Metric value={allDays.length ? formatDaysLabeled(median(allDays), "days") : "-"} label="Median days" />
        <Metric value={allDays.length ? formatDaysLabeled(average(allDays), "days") : "-"} label="Average days" />
        <Metric
          value={
            allDays.length
              ? `${Math.round((100 * allDays.filter((value) => value <= 30).length) / allDays.length)}%`
              : "-"
          }
          label="Closed within 30 days"
        />
      </div>

      <section className="mt-12">
        <h2 className="text-base font-medium text-text-primary mb-3">Days to close by lead month</h2>
        <Filters>
          <Field label="Rep">
            <select className={controlClass} value={chartRep} onChange={(event) => setChartRep(event.target.value)}>
              <option>All reps</option>
              {repNames.map((rep) => (
                <option key={rep}>{rep}</option>
              ))}
            </select>
          </Field>
          <Field label="Sort table by">
            <select className={controlClass} value={monthSort} onChange={(event) => setMonthSort(event.target.value)}>
              {MONTH_SORTS.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </Field>
        </Filters>
        <div className="w-full min-w-0 h-[240px] sm:h-[280px] mb-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#E5E3DF" vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fill: "#666", fontSize: 10, fontFamily: "DM Sans" }}
                axisLine={false}
                tickLine={false}
                interval={0}
                angle={-40}
                textAnchor="end"
                height={46}
              />
              <YAxis
                tick={{ fill: "#666", fontSize: 11, fontFamily: "DM Sans" }}
                axisLine={false}
                tickLine={false}
                width={52}
                label={{
                  value: "Days",
                  angle: -90,
                  position: "insideLeft",
                  offset: 6,
                  style: { fill: "#525252", fontSize: 11, fontFamily: "DM Sans", textAnchor: "middle" },
                }}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(23,23,23,0.04)" }} />
              <Legend wrapperStyle={{ fontSize: "12px", fontFamily: "DM Sans", color: "#525252" }} />
              <Bar dataKey="median" name="Median days" fill="#EA6B2A" radius={[2, 2, 0, 0]} maxBarSize={18} />
              <Bar dataKey="average" name="Average days" fill="#C4C2BE" radius={[2, 2, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <DataTable>
          <thead>
            <tr>
              <Th>Month</Th>
              <Th align="right">Deals</Th>
              <Th align="right">Median (days)</Th>
              <Th align="right">Avg (days)</Th>
              <Th align="right">Min (days)</Th>
              <Th align="right">Max (days)</Th>
            </tr>
          </thead>
          <tbody>
            {monthTable.map((row) => (
              <tr key={row.month}>
                <Td strong>{MONTHS[row.month]}</Td>
                <Td align="right">{row.n}</Td>
                <Td align="right">{trimDecimal(row.median)}</Td>
                <Td align="right">{oneDecimal(row.avg)}</Td>
                <Td align="right">{trimDecimal(row.min)}</Td>
                <Td align="right">{trimDecimal(row.max)}</Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </section>

      <section className="mt-12">
        <h2 className="text-base font-medium text-text-primary mb-3">Sales reps: who closes fastest</h2>
        <Filters>
          <Field label="Lead month">
            <select className={controlClass} value={repMonth} onChange={(event) => setRepMonth(event.target.value)}>
              <option>All months</option>
              {MONTHS.map((month) => (
                <option key={month}>{month}</option>
              ))}
            </select>
          </Field>
          <Field label="Sort by">
            <select className={controlClass} value={repSort} onChange={(event) => setRepSort(event.target.value)}>
              {REP_SORTS.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </Field>
        </Filters>
        <DataTable>
          <thead>
            <tr>
              <Th>Rep</Th>
              <Th align="right">Deals</Th>
              <Th align="right">Median (days)</Th>
              <Th align="right">Avg (days)</Th>
              <Th align="right">Within 30 days</Th>
              <Th>Fastest</Th>
              <Th>Slowest</Th>
            </tr>
          </thead>
          <tbody>
            {repRows.map((row) => (
              <tr key={row.rep}>
                <Td strong>{row.rep}</Td>
                <Td align="right">{row.n}</Td>
                <Td align="right">{trimDecimal(row.median)}</Td>
                <Td align="right">{oneDecimal(row.avg)}</Td>
                <Td align="right">{row.within}%</Td>
                <Td>
                  {row.fastest} ({formatDaysLabeled(row.fastDays, "days")})
                </Td>
                <Td>
                  {row.slowest} ({formatDaysLabeled(row.slowDays, "days")})
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>

        <h3 className="text-sm font-medium text-text-primary mt-8 mb-3">Rep by lead month</h3>
        <div className="inline-flex rounded-lg bg-surface-muted p-0.5 mb-3" role="tablist" aria-label="Grid metric">
          {GRID_METRICS.map((metric) => (
            <button
              key={metric}
              type="button"
              role="tab"
              aria-selected={gridMetric === metric}
              onClick={() => setGridMetric(metric)}
              className={`px-3 py-1 rounded-md text-xs font-sans ${
                gridMetric === metric ? "bg-white text-text-primary" : "text-text-muted"
              }`}
            >
              {metric}
            </button>
          ))}
        </div>
        <p className="text-xs text-text-muted mb-2">
          {gridMetric === "Deals"
            ? "Each cell is the number of signed deals."
            : "Each cell is days from lead in to contract signed."}
        </p>
        <DataTable>
          <thead>
            <tr>
              <Th>Rep</Th>
              {MONTHS.map((month) => (
                <Th key={month} align="right">
                  {month}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {repNames.map((rep) => (
              <tr key={rep}>
                <Td strong>{rep}</Td>
                {MONTHS.map((month, index) => {
                  const xs = daysOf(rows.filter((deal) => deal.rep === rep && deal.month === index));
                  const value = gridValue(xs, gridMetric);
                  const shown = !value ? "-" : gridMetric === "Deals" ? value : `${value} d`;
                  return (
                    <Td key={month} align="right">
                      {shown}
                    </Td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </DataTable>
        <p className="text-xs text-text-muted mt-2">
          A hyphen means that rep had no included deals from leads created that month.
        </p>
      </section>

      <section className="mt-12">
        <h2 className="text-base font-medium text-text-primary mb-3">Every deal</h2>
        <Filters>
          <Field label="Rep">
            <select className={controlClass} value={listRep} onChange={(event) => setListRep(event.target.value)}>
              <option>All reps</option>
              {repNames.map((rep) => (
                <option key={rep}>{rep}</option>
              ))}
            </select>
          </Field>
          <Field label="Lead month">
            <select className={controlClass} value={listMonth} onChange={(event) => setListMonth(event.target.value)}>
              <option>All months</option>
              {MONTHS.map((month) => (
                <option key={month}>{month}</option>
              ))}
            </select>
          </Field>
          <Field label="Source">
            <select className={controlClass} value={listSource} onChange={(event) => setListSource(event.target.value)}>
              <option>All sources</option>
              {sources.map((source) => (
                <option key={source}>{source}</option>
              ))}
            </select>
          </Field>
          <Field label="Search">
            <input
              className={controlClass}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Customer name"
              aria-label="Search customer"
            />
          </Field>
          <Field label="Sort by">
            <select className={controlClass} value={listSort} onChange={(event) => setListSort(event.target.value)}>
              {LIST_SORTS.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </Field>
          <Field label="Order">
            <select className={controlClass} value={listDir} onChange={(event) => setListDir(event.target.value)}>
              <option>Ascending</option>
              <option>Descending</option>
            </select>
          </Field>
        </Filters>
        <p className="text-sm text-text-secondary mb-3">
          {listDeals.length} {listDeals.length === 1 ? "deal" : "deals"}
          {listDays.length
            ? `, median ${formatDaysLabeled(median(listDays), "days")}, average ${formatDaysLabeled(average(listDays), "days")}`
            : ""}
        </p>
        {listDeals.length === 0 ? (
          <p className="text-sm text-text-muted">No deals match these filters.</p>
        ) : (
          <>
            <div className="sm:hidden divide-y divide-surface-border border-t border-surface-border">
              {listDeals.map((deal, index) => (
                <article key={`${deal.coperniq}-${deal.customer}-${index}`} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm text-text-primary font-medium">
                      {deal.customer}
                      {deal.cancelled && <span className="text-text-muted font-normal"> (cancelled)</span>}
                    </p>
                    <p className="text-sm text-text-primary tabular-nums whitespace-nowrap">
                      {formatDaysLabeled(deal.days, "days")}
                    </p>
                  </div>
                  <p className="text-xs text-text-muted mt-1">
                    {firstName(deal.rep)} · {deal.source || "-"}
                  </p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Lead {shortDate(deal.leadCreated)} · Signed {shortDate(deal.signed)}
                  </p>
                </article>
              ))}
            </div>
            <div className="hidden sm:block">
              <DataTable>
                <thead>
                  <tr>
                    <Th>Customer</Th>
                    <Th>Rep</Th>
                    <Th>Source</Th>
                    <Th>Lead date</Th>
                    <Th>Signed</Th>
                    <Th align="right">Days</Th>
                  </tr>
                </thead>
                <tbody>
                  {listDeals.map((deal, index) => (
                    <tr key={`${deal.coperniq}-${deal.customer}-${index}`}>
                      <Td strong>
                        {deal.customer}
                        {deal.cancelled && <span className="text-text-muted font-normal"> (cancelled)</span>}
                      </Td>
                      <Td>{firstName(deal.rep)}</Td>
                      <Td>{deal.source || "-"}</Td>
                      <Td>{shortDate(deal.leadCreated)}</Td>
                      <Td>{shortDate(deal.signed)}</Td>
                      <Td align="right">{formatDaysLabeled(deal.days, "days")}</Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </div>
          </>
        )}
      </section>

      {(notes.length > 0 || (few.length > 0 && many.length > 0)) && (
        <section className="mt-12">
          <h2 className="text-base font-medium text-text-primary mb-3">Notes</h2>
          {notes.length > 0 && (
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-text-secondary">
              {notes.map((note, index) => (
                <li key={index}>{note}</li>
              ))}
            </ul>
          )}
          {few.length > 0 && many.length > 0 && (
            <div className="mt-4 border-l-2 border-brand pl-3">
              <p className="text-sm font-medium text-text-primary">
                {few.every((row) => row.n === 2 || row.n === 3) ? "Reps with 2 or 3 deals" : "Reps with few deals"}
              </p>
              <p className="text-sm text-text-secondary mt-0.5">
                {joinNames(few.map((row) => row.rep))} have too few deals for their medians to be compared with{" "}
                {joinNames(many.map((row) => row.rep))}.
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Header() {
  return (
    <div>
      <h1 className="font-serif text-[26px] sm:text-[32px] leading-tight text-text-primary">
        Got Watts: lead in to contract signed, 2026
      </h1>
      <p className="text-sm text-text-secondary mt-2 max-w-3xl leading-relaxed">
        How long company-generated inbound leads created in 2026 took to reach a signed contract, by the month the
        lead came in and by sales rep.
      </p>
    </div>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-serif text-[28px] sm:text-[34px] leading-none text-text-primary tabular-nums">{value}</p>
      <p className="text-xs text-text-muted mt-1.5">{label}</p>
    </div>
  );
}
