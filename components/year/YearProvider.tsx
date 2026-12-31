"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_YEAR,
  DashboardYear,
  YEAR_STORAGE_KEY,
  isDashboardYear,
} from "@/lib/year";

interface YearContextValue {
  year: DashboardYear;
  setYear: (year: DashboardYear) => void;
}

const YearContext = createContext<YearContextValue>({
  year: DEFAULT_YEAR,
  setYear: () => {},
});

export function YearProvider({ children }: { children: React.ReactNode }) {
  const [year, setYearState] = useState<DashboardYear>(DEFAULT_YEAR);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(YEAR_STORAGE_KEY);
      const parsed = stored ? Number(stored) : DEFAULT_YEAR;
      if (isDashboardYear(parsed)) setYearState(parsed);
    } catch {
      // Keep the default year if storage is unavailable.
    }
  }, []);

  const setYear = useCallback((next: DashboardYear) => {
    setYearState(next);
    try {
      localStorage.setItem(YEAR_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage failures; in-memory state still updates.
    }
  }, []);

  const value = useMemo(() => ({ year, setYear }), [year, setYear]);

  return <YearContext.Provider value={value}>{children}</YearContext.Provider>;
}

export function useYear(): YearContextValue {
  return useContext(YearContext);
}
