/** 2027 planning targets. Edit this file to change the 2027 view. */

export const TARGETS_2027 = {
  year: 2027,
  ltgp: 15_635,
  annualContracts: 800,
  avgDeal: 44_743,
  annualRevenue: 35_800_000, // 800 x $44,743
  paid: {
    revenuePerMonth: 1_000_000,
    contractsPerMonth: 22,
    closeRate: 0.10,
    leadsPerMonth: 220,
  },
  organic: {
    revenuePerMonth: 1_980_000,
    contractsPerMonth: 45,
  },
  referralYieldTarget: 0.265,
  januaryChannelBudget: {
    Meta_Ads: 8_000,
    Google_Ads: 8_000,
    Yelp: 5_000,
  },
  months: [
    { month: 0, label: "Jan", budget: 21_000, maxCac: 4_200 },
    { month: 1, label: "Feb", budget: 30_000, maxCac: 3_800 },
    { month: 2, label: "Mar", budget: 30_000, maxCac: 3_600 },
    { month: 3, label: "Apr", budget: 40_000, maxCac: 3_400 },
    { month: 4, label: "May", budget: 50_000, maxCac: 3_300 },
    { month: 5, label: "Jun", budget: 50_000, maxCac: 3_200 },
    { month: 6, label: "Jul", budget: 60_000, maxCac: 3_100 },
    { month: 7, label: "Aug", budget: 60_000, maxCac: 3_000 },
    { month: 8, label: "Sep", budget: 60_000, maxCac: 3_000 },
    { month: 9, label: "Oct", budget: 60_000, maxCac: 3_200 },
    { month: 10, label: "Nov", budget: 35_000, maxCac: 4_200 },
    { month: 11, label: "Dec", budget: 25_000, maxCac: 4_800 },
  ],
} as const;

export const GOALS_2026 = {
  ltgp: 11_626.90,
  paidRevenuePerMonth: 1_000_000,
  organicRevenuePerMonth: 1_200_000,
  annualRevenue: 25_000_000,
} as const;

export const GOAL_KEYS_2026 = {
  paidRev: "gw_goal_paid_rev",
  orgRev: "gw_goal_org_rev",
  annual: "gw_goal_annual",
} as const;

export const GOAL_KEYS_2027 = {
  paidRev: "gw_2027_goal_paid_rev",
  orgRev: "gw_2027_goal_org_rev",
  annual: "gw_2027_goal_annual",
} as const;

export function ltgpForYear(year: number): number {
  return year === 2027 ? TARGETS_2027.ltgp : GOALS_2026.ltgp;
}

export function formatLtgp(year: number): string {
  return year === 2027 ? "$15,635" : "$11,626.90";
}

/** Months whose calendar index is in `monthIndexes` (0 = Jan). */
export function budgetForMonths(monthIndexes: number[]): {
  budget: number;
  blendedTargetCac: number;
  months: typeof TARGETS_2027.months[number][];
} {
  const months = TARGETS_2027.months.filter((m) => monthIndexes.includes(m.month));
  const budget = months.reduce((s, m) => s + m.budget, 0);
  const impliedContracts = months.reduce(
    (s, m) => s + (m.maxCac > 0 ? m.budget / m.maxCac : 0),
    0
  );
  const blendedTargetCac = impliedContracts > 0 ? budget / impliedContracts : 0;
  return { budget, blendedTargetCac, months: [...months] };
}

export function scalePaidPlan(revenueGoal: number): {
  contractsPerMonth: number;
  leadsPerMonth: number;
} {
  const base = TARGETS_2027.paid.revenuePerMonth;
  const scale = base > 0 ? revenueGoal / base : 0;
  return {
    contractsPerMonth: TARGETS_2027.paid.contractsPerMonth * scale,
    leadsPerMonth: TARGETS_2027.paid.leadsPerMonth * scale,
  };
}

export function scaleOrganicPlan(revenueGoal: number): { contractsPerMonth: number } {
  const base = TARGETS_2027.organic.revenuePerMonth;
  const scale = base > 0 ? revenueGoal / base : 0;
  return {
    contractsPerMonth: TARGETS_2027.organic.contractsPerMonth * scale,
  };
}
