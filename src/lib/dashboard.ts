export type OwnerDashboardAggregates = {
  total_weight: number | string;
  chalan_count: number | string;
  total_income: number | string;
  chalan_expenses: number | string;
  today_income: number | string;
  today_chalan_expenses: number | string;
  manual_expenses: number | string;
  today_manual_expenses: number | string;
  advance_income: number | string;
  today_advance_income: number | string;
  advance_expenses: number | string;
  today_advance_expenses: number | string;
};

/** Chalan মোট খরচ is income; আয় ব্যয় and অগ্রিম supply the remaining totals. */
export function summarizeOwnerDashboard(totals: OwnerDashboardAggregates) {
  return {
    todayWeight: Number(totals.total_weight),
    todayChalanCount: Number(totals.chalan_count),
    totalIncome: Number(totals.total_income) + Number(totals.advance_income),
    totalExpenses: Number(totals.manual_expenses) + Number(totals.advance_expenses),
    todayIncome: Number(totals.today_income) + Number(totals.today_advance_income),
    todayExpenses: Number(totals.today_manual_expenses) + Number(totals.today_advance_expenses),
  };
}
