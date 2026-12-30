"use client";

import { DASHBOARD_YEARS } from "@/lib/year";
import { useYear } from "./YearProvider";

export function YearToggle({ className = "" }: { className?: string }) {
  const { year, setYear } = useYear();

  return (
    <div
      className={`inline-flex items-center rounded-lg border border-surface-border bg-surface-muted p-0.5 ${className}`}
      role="group"
      aria-label="Dashboard year"
    >
      {DASHBOARD_YEARS.map((option) => {
        const active = year === option;
        return (
          <button
            key={option}
            type="button"
            onClick={() => setYear(option)}
            aria-pressed={active}
            className={`px-2.5 py-1 rounded-md text-xs font-sans tabular-nums transition-colors ${
              active
                ? "bg-surface-card text-brand font-medium shadow-sm"
                : "text-text-muted hover:text-text-secondary"
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
