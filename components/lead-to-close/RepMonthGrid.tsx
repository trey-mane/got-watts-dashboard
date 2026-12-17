import { LeadToCloseRepMonth } from "@/types";
import { daysTone, formatDaysLabeled } from "./format";

interface Props {
  columns: string[];
  rows: LeadToCloseRepMonth[];
}

export function RepMonthGrid({ columns, rows }: Props) {
  if (rows.length === 0 || columns.length === 0) return null;

  return (
    <div>
      <p className="text-text-primary text-sm font-medium mb-1">Median days by rep and month</p>
      <p className="text-text-muted text-xs mb-3">
        Median days from lead in to contract signed. Green is 14 days or faster. Orange is over 30 days. A hyphen means no signed deal that month.
      </p>
      <div className="bg-surface-card border border-surface-border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm font-sans min-w-[860px]">
          <thead>
            <tr className="border-b border-surface-border">
              <th className="sticky left-0 z-10 bg-surface-card text-left text-text-muted text-[10px] uppercase tracking-widest font-normal px-3 py-2.5 whitespace-nowrap">
                Rep
              </th>
              {columns.map((month, i) => (
                <th
                  key={`${month}-${i}`}
                  className="text-right text-text-muted text-[10px] uppercase tracking-widest font-normal px-3 py-2.5 whitespace-nowrap"
                >
                  {month || "-"}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.rep}
                className="group border-b border-surface-border/50 last:border-0"
              >
                <td className="sticky left-0 z-10 bg-surface-card group-hover:bg-surface-muted px-3 py-2.5 text-text-primary text-xs font-medium whitespace-nowrap">
                  {row.rep}
                </td>
                {columns.map((month, i) => {
                  const value = row.values[i] ?? null;
                  return (
                    <td
                      key={`${row.rep}-${month}-${i}`}
                      className={`px-3 py-2.5 text-right text-xs tabular-nums whitespace-nowrap group-hover:bg-surface-muted/40 ${daysTone(value)}`}
                    >
                      {formatDaysLabeled(value, "d")}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
