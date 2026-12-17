"use client";

import { useMemo, useState } from "react";
import { LeadToCloseDeal } from "@/types";
import { monthIndex } from "@/lib/lead-to-close";
import { formatDays, formatDaysLabeled } from "./format";

type SortKey =
  | "customer"
  | "coperniq"
  | "rep"
  | "source"
  | "leadCreated"
  | "signed"
  | "days"
  | "leadMonth"
  | "status";

type SortDir = "asc" | "desc";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "customer", label: "Customer" },
  { key: "coperniq", label: "Coperniq #" },
  { key: "rep", label: "Rep" },
  { key: "source", label: "Source" },
  { key: "leadCreated", label: "Lead created" },
  { key: "signed", label: "Signed" },
  { key: "days", label: "Days to sign" },
  { key: "leadMonth", label: "Lead month" },
  { key: "status", label: "Status" },
];

function defaultDir(key: SortKey): SortDir {
  if (key === "leadCreated" || key === "signed" || key === "coperniq") return "desc";
  return "asc";
}

function compare(a: LeadToCloseDeal, b: LeadToCloseDeal, key: SortKey): number {
  const num = (left: number | null, right: number | null) => {
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return left - right;
  };

  switch (key) {
    case "customer":
      return a.customer.localeCompare(b.customer);
    case "coperniq":
      return num(a.coperniqSort, b.coperniqSort);
    case "rep":
      return a.rep.localeCompare(b.rep);
    case "source":
      return a.source.localeCompare(b.source);
    case "leadCreated":
      return a.leadCreatedSort - b.leadCreatedSort;
    case "signed":
      return a.signedSort - b.signedSort;
    case "days":
      return num(a.days, b.days);
    case "leadMonth":
      return monthIndex(a.leadMonth) - monthIndex(b.leadMonth) || a.leadMonth.localeCompare(b.leadMonth);
    case "status":
      return Number(a.cancelled) - Number(b.cancelled) || a.status.localeCompare(b.status);
  }
}

function uniqueSorted(values: string[], byMonth = false): string[] {
  const set = Array.from(new Set(values.filter(Boolean)));
  set.sort((a, b) => (byMonth ? monthIndex(a) - monthIndex(b) || a.localeCompare(b) : a.localeCompare(b)));
  return set;
}

function CancelledBadge() {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-surface-border text-[10px] uppercase tracking-widest text-text-muted">
      Cancelled
    </span>
  );
}

export function DealList({ deals }: { deals: LeadToCloseDeal[] }) {
  const [query, setQuery] = useState("");
  const [rep, setRep] = useState("");
  const [source, setSource] = useState("");
  const [month, setMonth] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir } | null>(null);

  const reps = useMemo(() => uniqueSorted(deals.map((d) => d.rep)), [deals]);
  const sources = useMemo(() => uniqueSorted(deals.map((d) => d.source)), [deals]);
  const months = useMemo(() => uniqueSorted(deals.map((d) => d.leadMonth), true), [deals]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = deals.filter((deal) => {
      if (rep && deal.rep !== rep) return false;
      if (source && deal.source !== source) return false;
      if (month && deal.leadMonth !== month) return false;
      if (q && !deal.customer.toLowerCase().includes(q)) return false;
      return true;
    });
    if (!sort) return rows;
    const copy = [...rows];
    copy.sort((a, b) => {
      const base = compare(a, b, sort.key);
      return sort.dir === "asc" ? base : -base;
    });
    return copy;
  }, [deals, query, rep, source, month, sort]);

  function toggle(key: SortKey) {
    setSort((current) =>
      current?.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: defaultDir(key) }
    );
  }

  const filtersActive = Boolean(query || rep || source || month);

  if (deals.length === 0) return null;

  return (
    <div>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between mb-3">
        <div>
          <p className="text-text-primary text-sm font-medium">Deal list</p>
          <p className="text-text-muted text-xs mt-0.5">
            {filtered.length === deals.length
              ? `${deals.length} deals`
              : `${filtered.length} of ${deals.length} deals`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 mb-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search customer"
          aria-label="Search customer"
          className="bg-surface-card border border-surface-border rounded-lg px-3 py-2 text-sm text-text-primary font-sans placeholder:text-text-muted focus:outline-none focus:border-brand/40"
        />
        <Select label="Rep" value={rep} onChange={setRep} options={reps} allLabel="All reps" />
        <Select label="Source" value={source} onChange={setSource} options={sources} allLabel="All sources" />
        <Select label="Lead month" value={month} onChange={setMonth} options={months} allLabel="All months" />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-3">
        <label className="sm:hidden text-xs text-text-muted font-sans flex items-center gap-2">
          Sort
          <select
            aria-label="Sort deals"
            value={sort ? `${sort.key}:${sort.dir}` : ""}
            onChange={(e) => {
              if (!e.target.value) {
                setSort(null);
                return;
              }
              const [key, dir] = e.target.value.split(":") as [SortKey, SortDir];
              setSort({ key, dir });
            }}
            className="flex-1 bg-surface-card border border-surface-border rounded-lg px-3 py-2 text-sm text-text-primary font-sans"
          >
            <option value="">Sheet order</option>
            {COLUMNS.map((col) => (
              <optgroup key={col.key} label={col.label}>
                <option value={`${col.key}:asc`}>{col.label}, ascending</option>
                <option value={`${col.key}:desc`}>{col.label}, descending</option>
              </optgroup>
            ))}
          </select>
        </label>
        {filtersActive && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setRep("");
              setSource("");
              setMonth("");
            }}
            className="text-xs text-text-muted hover:text-text-primary font-sans self-start sm:ml-auto"
          >
            Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-surface-card border border-surface-border rounded-2xl p-8 text-center">
          <p className="text-text-muted text-sm">No deals match these filters.</p>
        </div>
      ) : (
        <>
          <div className="sm:hidden flex flex-col gap-3">
            {filtered.map((deal, i) => (
              <article
                key={`${deal.coperniq}-${deal.customer}-${i}`}
                className="bg-surface-card border border-surface-border rounded-2xl p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-text-primary text-sm font-medium break-words">{deal.customer}</p>
                    <p className="text-text-muted text-xs mt-0.5">{deal.rep || "-"}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-text-primary text-sm font-medium tabular-nums whitespace-nowrap">
                      {formatDaysLabeled(deal.days, "days")}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-secondary">
                  <span>{deal.source || "-"}</span>
                  <span>{deal.leadMonth || "-"}</span>
                  <span>{deal.coperniq ? `#${deal.coperniq}` : "-"}</span>
                </div>
                <p className="mt-2 text-xs text-text-muted">
                  {deal.leadCreated || "-"} to {deal.signed || "-"}
                </p>
                {deal.cancelled && (
                  <div className="mt-2">
                    <CancelledBadge />
                  </div>
                )}
              </article>
            ))}
          </div>

          <div className="hidden sm:block bg-surface-card border border-surface-border rounded-2xl overflow-x-auto">
            <table className="w-full text-sm font-sans min-w-[980px]">
              <thead>
                <tr className="border-b border-surface-border">
                  {COLUMNS.map((col) => {
                    const active = sort?.key === col.key;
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
                          <span aria-hidden="true">
                            {active ? (sort.dir === "desc" ? "↓" : "↑") : "↕"}
                          </span>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {filtered.map((deal, i) => (
                  <tr
                    key={`${deal.coperniq}-${deal.customer}-${i}`}
                    className={`border-b border-surface-border/50 last:border-0 hover:bg-surface-muted/40 transition-colors ${
                      deal.cancelled ? "bg-surface-muted/50" : ""
                    }`}
                  >
                    <td className="px-3 py-2.5 text-text-primary text-xs font-medium whitespace-nowrap">
                      {deal.customer}
                    </td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs tabular-nums whitespace-nowrap">
                      {deal.coperniq || "-"}
                    </td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs whitespace-nowrap">{deal.rep || "-"}</td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs whitespace-nowrap">{deal.source || "-"}</td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs whitespace-nowrap">
                      {deal.leadCreated || "-"}
                    </td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs whitespace-nowrap">{deal.signed || "-"}</td>
                    <td className="px-3 py-2.5 text-text-primary text-xs tabular-nums font-medium">
                      {formatDays(deal.days)}
                    </td>
                    <td className="px-3 py-2.5 text-text-secondary text-xs whitespace-nowrap">
                      {deal.leadMonth || "-"}
                    </td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                      {deal.cancelled ? <CancelledBadge /> : <span className="text-text-muted">-</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  allLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  allLabel: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="bg-surface-card border border-surface-border rounded-lg px-3 py-2 text-sm text-text-primary font-sans focus:outline-none focus:border-brand/40"
    >
      <option value="">{allLabel}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}
