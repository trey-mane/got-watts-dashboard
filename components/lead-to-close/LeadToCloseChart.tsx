"use client";

import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { LeadToCloseMonth } from "@/types";
import { formatCount, formatDaysLabeled } from "./format";

interface Props {
  months: LeadToCloseMonth[];
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload: LeadToCloseMonth }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="bg-surface-card border border-surface-border rounded-xl px-4 py-3 shadow-xl">
      <p className="text-text-secondary text-xs mb-2">{label}</p>
      <p className="text-xs text-text-secondary">
        Median: <span className="text-text-primary font-medium">{formatDaysLabeled(row.median, "days")}</span>
      </p>
      <p className="text-xs text-text-secondary">
        Average: <span className="text-text-primary font-medium">{formatDaysLabeled(row.average, "days")}</span>
      </p>
      <p className="text-xs text-text-secondary">
        Deals: <span className="text-text-primary font-medium">{formatCount(row.deals)}</span>
      </p>
      <p className="text-xs text-text-muted mt-1">
        Min {formatDaysLabeled(row.min, "days")}, max {formatDaysLabeled(row.max, "days")}
      </p>
    </div>
  );
}

export function LeadToCloseChart({ months }: Props) {
  if (months.length === 0) return null;

  return (
    <div className="bg-surface-card border border-surface-border rounded-2xl p-4 sm:p-6 min-w-0">
      <p className="text-text-primary text-sm font-medium mb-1">Days to close by month</p>
      <p className="text-text-muted text-xs mb-5">
        Median and average days, with deal count for each lead month
      </p>
      <div className="w-full min-w-0 h-[240px] sm:h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={months} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
            <CartesianGrid stroke="#E5E3DF" />
            <XAxis
              dataKey="month"
              tick={{ fill: "#666", fontSize: 10, fontFamily: "DM Sans" }}
              axisLine={false}
              tickLine={false}
              interval={0}
              angle={-45}
              textAnchor="end"
              height={48}
            />
            <YAxis
              yAxisId="days"
              tick={{ fill: "#666", fontSize: 11, fontFamily: "DM Sans" }}
              axisLine={false}
              tickLine={false}
              width={56}
              label={{
                value: "Days",
                angle: -90,
                position: "insideLeft",
                offset: 8,
                style: { fill: "#525252", fontSize: 11, fontFamily: "DM Sans", textAnchor: "middle" },
              }}
            />
            <YAxis
              yAxisId="deals"
              orientation="right"
              allowDecimals={false}
              tick={{ fill: "#A3A3A3", fontSize: 11, fontFamily: "DM Sans" }}
              axisLine={false}
              tickLine={false}
              width={52}
              label={{
                value: "Deals",
                angle: 90,
                position: "insideRight",
                offset: 4,
                style: { fill: "#525252", fontSize: 11, fontFamily: "DM Sans", textAnchor: "middle" },
              }}
            />
            <Tooltip content={<ChartTooltip />} />
            <Legend wrapperStyle={{ fontSize: "11px", fontFamily: "DM Sans", color: "#6B6B6B" }} />
            <Bar
              yAxisId="deals"
              dataKey="deals"
              name="Deals"
              fill="#EA6B2A"
              fillOpacity={0.28}
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
            <Line
              yAxisId="days"
              type="monotone"
              dataKey="median"
              name="Median days"
              stroke="#EA6B2A"
              strokeWidth={2.5}
              dot={{ r: 3, fill: "#EA6B2A", strokeWidth: 0 }}
              activeDot={{ r: 5, fill: "#EA6B2A", strokeWidth: 0 }}
              connectNulls
            />
            <Line
              yAxisId="days"
              type="monotone"
              dataKey="average"
              name="Average days"
              stroke="#525252"
              strokeWidth={1.75}
              strokeDasharray="5 3"
              dot={false}
              activeDot={{ r: 4, fill: "#525252", strokeWidth: 0 }}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
