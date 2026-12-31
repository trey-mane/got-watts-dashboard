/** 2027 planning targets. Edit this file to change the 2027 view. */

export const TARGETS_2027 = {
  year: 2027,
  annualContracts: 800,
  avgDeal: 44_743,
  annualRevenue: 800 * 44_743, // $35,794,400
  grossMargin: 0.30,
  referralYieldTarget: 0.265,
  referralYieldBaseline: 0.165,
  minContractsForYield: 30,
  agencyFeesPerMonth: 9_000,
  // 2026 lead to close by rep, weighted by the paid split:
  // Jarrett 37.9% x 30%, Sam 22.4% x 25%, Ryan 12.5% x 25%, Bill 13.0% x 20%.
  leadToCloseRate: 0.227,
  annualNetProfitGoal: 2_000_000,
  januaryChannelBudget: {
    Meta_Ads: 8_000,
    Google_Ads: 8_000,
    Yelp: 5_000,
  },
  months: [
    { month: 0, label: "Jan", budget: 21_000, maxCac: 3_500 },
    { month: 1, label: "Feb", budget: 30_000, maxCac: 3_800 },
    { month: 2, label: "Mar", budget: 30_000, maxCac: 3_800 },
    { month: 3, label: "Apr", budget: 40_000, maxCac: 3_800 },
    { month: 4, label: "May", budget: 50_000, maxCac: 3_800 },
    { month: 5, label: "Jun", budget: 50_000, maxCac: 3_800 },
    { month: 6, label: "Jul", budget: 60_000, maxCac: 3_800 },
    { month: 7, label: "Aug", budget: 60_000, maxCac: 3_800 },
    { month: 8, label: "Sep", budget: 60_000, maxCac: 3_800 },
    { month: 9, label: "Oct", budget: 60_000, maxCac: 3_800 },
    { month: 10, label: "Nov", budget: 35_000, maxCac: 3_800 },
    { month: 11, label: "Dec", budget: 25_000, maxCac: 3_800 },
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

/** New keys so older 2027 edits cannot override the monthly budget plan. */
export const GOAL_KEYS_2027 = {
  paidRev: "gw_2027_v2_goal_paid_rev",
  orgRev: "gw_2027_v2_goal_org_rev",
  annual: "gw_2027_v2_goal_annual",
} as const;

export interface MonthPlan {
  month: number;
  label: string;
  budget: number;
  maxCac: number;
}

export interface PeriodPlan {
  months: MonthPlan[];
  budget: number;
  paidContracts: number;
  paidRevenue: number;
  paidLeads: number;
  impliedCloseRate: number;
  agencyFees: number;
  totalCac: number;
  targetCacPerContract: number;
  adOnlyTargetCac: number;
  targetLtgp: number;
  targetNetProfit: number;
  targetLtgpCac: number;
}

export function ltgpForYear(year: number): number {
  if (year !== 2027) return GOALS_2026.ltgp;
  return TARGETS_2027.avgDeal * TARGETS_2027.grossMargin * (1 + TARGETS_2027.referralYieldTarget);
}

export function formatLtgp(year: number): string {
  if (year !== 2027) return "$11,626.90";
  return "$" + Math.round(ltgpForYear(2027)).toLocaleString("en-US");
}

export function fullYearPaidContracts(): number {
  return TARGETS_2027.months.reduce(
    (sum, month) => sum + (month.maxCac > 0 ? month.budget / month.maxCac : 0),
    0
  );
}

export function organicPlan(): { contractsPerMonth: number; revenuePerMonth: number; contractsYear: number } {
  const contractsYear = Math.max(0, TARGETS_2027.annualContracts - fullYearPaidContracts());
  const contractsPerMonth = contractsYear / 12;
  return {
    contractsYear,
    contractsPerMonth,
    revenuePerMonth: contractsPerMonth * TARGETS_2027.avgDeal,
  };
}

export function monthsStartedInYear(year: number, now = new Date()): number {
  if (now.getFullYear() < year) return 0;
  if (now.getFullYear() > year) return 12;
  return now.getMonth() + 1;
}

export function startedMonthIndexes(monthIndexes: number[], year: number, now = new Date()): number[] {
  const started = monthsStartedInYear(year, now);
  return monthIndexes.filter((month) => month >= 0 && month < started);
}

export function planForMonths(monthIndexes: number[], agencyMonthCount?: number): PeriodPlan {
  const months = TARGETS_2027.months
    .filter((month) => monthIndexes.includes(month.month))
    .map((month) => ({ ...month }));
  const budget = months.reduce((sum, month) => sum + month.budget, 0);
  const paidContracts = months.reduce(
    (sum, month) => sum + (month.maxCac > 0 ? month.budget / month.maxCac : 0),
    0
  );
  const paidLeads = TARGETS_2027.leadToCloseRate > 0 ? paidContracts / TARGETS_2027.leadToCloseRate : 0;
  const paidRevenue = paidContracts * TARGETS_2027.avgDeal;
  const agencyMonths = agencyMonthCount ?? months.length;
  const agencyFees = TARGETS_2027.agencyFeesPerMonth * Math.max(0, agencyMonths);
  const totalCac = budget + agencyFees;
  const targetLtgp = paidRevenue * TARGETS_2027.grossMargin * (1 + TARGETS_2027.referralYieldTarget);
  const targetNetProfit = targetLtgp - totalCac;
  return {
    months,
    budget,
    paidContracts,
    paidRevenue,
    paidLeads,
    impliedCloseRate: paidLeads > 0 ? paidContracts / paidLeads : 0,
    agencyFees,
    totalCac,
    targetCacPerContract: paidContracts > 0 ? totalCac / paidContracts : 0,
    adOnlyTargetCac: paidContracts > 0 ? budget / paidContracts : 0,
    targetLtgp,
    targetNetProfit,
    targetLtgpCac: totalCac > 0 ? targetLtgp / totalCac : 0,
  };
}

export function fullYearPlan(): PeriodPlan {
  return planForMonths(TARGETS_2027.months.map((month) => month.month), 12);
}

export function yieldForLtgp(totalContracts: number, referralContracts: number): {
  yieldRate: number;
  usingBaseline: boolean;
} {
  if (totalContracts >= TARGETS_2027.minContractsForYield && totalContracts > 0) {
    return { yieldRate: referralContracts / totalContracts, usingBaseline: false };
  }
  return { yieldRate: TARGETS_2027.referralYieldBaseline, usingBaseline: true };
}

export function ltgpFromRevenue(paidRevenue: number, yieldRate: number): number {
  if (!Number.isFinite(paidRevenue) || paidRevenue <= 0) return 0;
  return paidRevenue * TARGETS_2027.grossMargin * (1 + yieldRate);
}

/** Kept for older call sites; 2027 paid targets come from monthly budgets and max CAC. */
export function budgetForMonths(monthIndexes: number[]): {
  budget: number;
  blendedTargetCac: number;
  months: MonthPlan[];
} {
  const plan = planForMonths(monthIndexes);
  return { budget: plan.budget, blendedTargetCac: plan.adOnlyTargetCac, months: plan.months };
}
