"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LeadToCloseMonth } from "@/types";
import { formatCount, formatDays, formatDaysLabeled } from "./format";

interface Props {
  months: LeadToCloseMonth[];
}

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: LeadToCloseMonth }>;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const deals = row.deals === 1 ? "1 deal" : `${formatCount(row.deals)} deals`;
  return (
    <div className="bg-surface-card border border-surface-border rounded-xl px-3 py-2 shadow-xl max-w-[220px]">
      <p className="text-xs text-text-primary leading-relaxed">
        {row.month}: median {formatDaysLabeled(row.median, "days")}, avg{" "}
        {formatDaysLabeled(row.average, "days")}, {deals}
      </p>
    </div>
  );
}

export function LeadToCloseChart({ months }: Props) {
  if (months.length === 0) return null;

  return (
    <div className="bg-surface-card border border-surface-border rounded-2xl p-4 sm:p-6 min-w-0">
      <p className="text-text-primary text-sm font-medium mb-1">
        Median days from lead in to contract signed, by signed month
      </p>
      <p className="text-text-muted text-xs mb-4">Tap a bar for average days and deal count.</p>
      <div className="w-full min-w-0 h-[260px] sm:h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={months} margin={{ top: 18, right: 4, left: 0, bottom: 0 }} barCategoryGap="18%">
            <CartesianGrid stroke="#EEECE9" vertical={false} />
            <XAxis
              dataKey="month"
              tick={{ fill: "#525252", fontSize: 11, fontFamily: "DM Sans" }}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <YAxis
              tick={{ fill: "#A3A3A3", fontSize: 10, fontFamily: "DM Sans" }}
              axisLine={false}
              tickLine={false}
              width={44}
              label={{
                value: "Days",
                angle: -90,
                position: "insideLeft",
                offset: 4,
                style: { fill: "#525252", fontSize: 11, fontFamily: "DM Sans", textAnchor: "middle" },
              }}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(234,107,42,0.08)" }} />
            <Bar dataKey="median" name="Median days" fill="#EA6B2A" radius={[3, 3, 0, 0]} maxBarSize={28}>
              <LabelList
                dataKey="median"
                position="top"
                formatter={(value: number) => formatDays(value)}
                style={{ fill: "#171717", fontSize: 10, fontFamily: "DM Sans" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
