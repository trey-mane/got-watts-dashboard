"use client";

import { useMemo, useState } from "react";
import { LeadToCloseRep } from "@/types";
import { formatCount, formatDaysLabeled, formatPct } from "./format";

type SortKey = "rep" | "deals" | "median" | "average" | "within30" | "fastest" | "slowest";
type SortDir = "asc" | "desc";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "rep", label: "Rep" },
  { key: "deals", label: "Deals" },
  { key: "median", label: "Median (days)" },
  { key: "average", label: "Average (days)" },
  { key: "within30", label: "Within 30 days" },
  { key: "fastest", label: "Fastest" },
  { key: "slowest", label: "Slowest" },
];

function defaultDir(key: SortKey): SortDir {
  if (key === "deals" || key === "within30") return "desc";
  return "asc";
}

function compare(a: LeadToCloseRep, b: LeadToCloseRep, key: SortKey): number {
  const num = (left: number | null, right: number | null) => {
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return left - right;
  };

  switch (key) {
    case "rep":
      return a.rep.localeCompare(b.rep);
    case "deals":
      return a.deals - b.deals;
    case "median":
      return num(a.median, b.median);
    case "average":
      return num(a.average, b.average);
    case "within30":
      return num(a.within30Pct, b.within30Pct);
    case "fastest":
      return a.fastest.localeCompare(b.fastest);
    case "slowest":
      return a.slowest.localeCompare(b.slowest);
  }
}

export function RepTable({ reps }: { reps: LeadToCloseRep[] }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({
    key: "median",
    dir: "asc",
  });

  const rows = useMemo(() => {
    const copy = [...reps];
    copy.sort((a, b) => {
      const base = compare(a, b, sort.key);
      return sort.dir === "asc" ? base : -base;
    });
    return copy;
  }, [reps, sort]);

  function toggle(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: defaultDir(key) }
    );
  }

  if (reps.length === 0) return null;

  return (
    <div>
      <p className="text-text-primary text-sm font-medium mb-1">By sales rep</p>
      <p className="text-text-muted text-xs mb-3">Click a column header to sort.</p>
      <div className="bg-surface-card border border-surface-border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm font-sans min-w-[860px]">
          <thead>
            <tr className="border-b border-surface-border">
              {COLUMNS.map((col) => {
                const active = sort.key === col.key;
                return (
                  <th
                    key={col.key}
                    aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                    className="text-left px-3 py-2.5 whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() => toggle(col.key)}
                      className={`text-[10px] uppercase tracking-widest font-normal font-sans inline-flex items-center gap-1 ${
                        active ? "text-brand" : "text-text-muted"
                      }`}
                    >
                      {col.label}
                      <span aria-hidden="true">{active ? (sort.dir === "desc" ? "↓" : "↑") : "↕"}</span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((rep) => (
              <tr
                key={rep.rep}
                className="border-b border-surface-border/50 last:border-0 hover:bg-surface-muted/40 transition-colors"
              >
                <td className="px-3 py-2.5 text-text-primary text-xs font-medium whitespace-nowrap">{rep.rep}</td>
                <td className="px-3 py-2.5 text-text-secondary text-xs tabular-nums">{formatCount(rep.deals)}</td>
                <td className="px-3 py-2.5 text-text-primary text-xs tabular-nums font-medium whitespace-nowrap">{formatDaysLabeled(rep.median, "d")}</td>
                <td className="px-3 py-2.5 text-text-secondary text-xs tabular-nums whitespace-nowrap">{formatDaysLabeled(rep.average, "d")}</td>
                <td className="px-3 py-2.5 text-text-secondary text-xs tabular-nums">{formatPct(rep.within30Pct)}</td>
                <td className="px-3 py-2.5 text-text-secondary text-xs whitespace-nowrap">{rep.fastest || "-"}</td>
                <td className="px-3 py-2.5 text-text-secondary text-xs whitespace-nowrap">{rep.slowest || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
