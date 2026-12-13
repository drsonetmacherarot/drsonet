import { expenseCells, monthDays, type ExpenseMonthData } from "./expenses";

/** আয় ব্যয় dashboard sections (owner's lists). Keys are আয় ব্যয় columns. */
export const DASHBOARD_COSTS = [
  ["salary", "বেতন"],
  ["boxys", "বক্সিস"],
  ["breakfast", "নাস্তা"],
  ["van", "গ্রামীণ"],
  ["cb", "ক্যাশব্যাক"],
  ["donation", "দান"],
  ["offer", "অফের"],
  ["rent", "Rent"],
  ["ebill", "E Bill"],
  ["oil", "তেল"],
  ["ap", "A.P"],
  ["rp", "R.P"],
  ["link", "লিংক"],
] as const;
export const DASHBOARD_INCOME = [
  ["commission", "আড়ৎ"],
  ["app", "সমিতি (A.P.P)"],
  ["extra", "সুট"],
  ["water", "পানি"],
  ["surplus", "উদ্বৃত্ত"],
  ["tax", "খাজনা"],
  ["labor", "কুলি"],
  ["rpp", "R.P.P"],
] as const;

const round = (n: number) => Math.round(n * 100) / 100;

export type PeriodSummary = {
  costs: Record<string, number>;
  income: Record<string, number>;
  totalCost: number;
  totalIncome: number;
  gross: number;
  net: number;
};

const empty = (): PeriodSummary => ({
  costs: Object.fromEntries(DASHBOARD_COSTS.map(([k]) => [k, 0])),
  income: Object.fromEntries(DASHBOARD_INCOME.map(([k]) => [k, 0])),
  totalCost: 0,
  totalIncome: 0,
  gross: 0,
  net: 0,
});

/** One month's dashboard figures, from the same column values the আয় ব্যয় table shows. */
export function monthSummary(data: ExpenseMonthData, month: string): PeriodSummary {
  const { cell } = expenseCells(data, month);
  const days = monthDays(month);
  const sum = (k: string) => round(days.reduce((s, d) => s + cell(k, d), 0));
  const out = empty();
  for (const [k] of DASHBOARD_COSTS) out.costs[k] = sum(k);
  for (const [k] of DASHBOARD_INCOME) out.income[k] = sum(k);
  out.totalCost = round(Object.values(out.costs).reduce((s, v) => s + v, 0));
  out.totalIncome = round(Object.values(out.income).reduce((s, v) => s + v, 0));
  out.gross = sum("gross");
  out.net = sum("net");
  return out;
}

/** Adds period summaries together (a year from its months). */
export function addSummaries(parts: PeriodSummary[]): PeriodSummary {
  const out = empty();
  for (const p of parts) {
    for (const k in out.costs) out.costs[k] = round(out.costs[k]! + (p.costs[k] ?? 0));
    for (const k in out.income) out.income[k] = round(out.income[k]! + (p.income[k] ?? 0));
    out.totalCost = round(out.totalCost + p.totalCost);
    out.totalIncome = round(out.totalIncome + p.totalIncome);
    out.gross = round(out.gross + p.gross);
    out.net = round(out.net + p.net);
  }
  return out;
}

/** The year's twelve months (YYYY-MM) with their summaries, plus the whole year. */
export function yearSummary(data: ExpenseMonthData, year: number) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`;
    return { month, summary: monthSummary(data, month) };
  });
  return { year, months, total: addSummaries(months.map((m) => m.summary)) };
}
