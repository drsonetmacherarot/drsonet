import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ExpenseDashboardView } from "@/components/expense-dashboard";
import { DASHBOARD_COSTS, DASHBOARD_INCOME, yearSummary } from "@/lib/expense-dashboard";

const chalan = (date: string, extra = 0) => ({
  date,
  weight: 0,
  gross: 10000,
  net: 9000,
  commission: 700,
  tax: 100,
  labor: 100,
  association: 500,
  expenses: 1400,
  extra,
});
const data = {
  manual: [],
  chalans: [chalan("2026-01-05"), chalan("2026-03-02", 50), chalan("2025-12-31")],
  advance: [
    { date: "2026-01-05", field: "association", amount: 300 }, // A.P → A.P.P 200
    { date: "2026-01-05", field: "breakfast", amount: 60 },
    { date: "2026-03-02", field: "grameen", amount: 20 },
    { date: "2026-03-02", field: "cashback", amount: 5 },
    { date: "2026-03-02", field: "link", amount: 999 },
  ],
  dayClosing: [{ date: "2026-03-02", field: "water", amount: 30 }],
  salary: [{ date: "2026-01-05", amount: 800 }],
};

describe("আয় ব্যয় ড্যাশবোর্ড", () => {
  it("uses the owner's section lists", () => {
    expect(DASHBOARD_COSTS.map(([, l]) => l)).toEqual([
      "বেতন",
      "বক্সিস",
      "নাস্তা",
      "গ্রামীণ",
      "ক্যাশব্যাক",
      "দান",
      "অফের",
      "Rent",
      "E Bill",
      "তেল",
      "A.P",
      "R.P",
      "লিংক",
    ]);
    expect(DASHBOARD_INCOME.map(([, l]) => l)).toEqual([
      "আড়ৎ",
      "সমিতি (A.P.P)",
      "সুট",
      "পানি",
      "উদ্বৃত্ত",
      "খাজনা",
      "কুলি",
      "R.P.P",
    ]);
  });

  it("summarises each month and the whole year", () => {
    const y = yearSummary(data, 2026);
    expect(y.months).toHaveLength(12);
    const jan = y.months[0]!.summary;
    expect(jan.income).toMatchObject({
      commission: 700,
      app: 200,
      extra: 0,
      tax: 100,
      labor: 100,
      rpp: 100,
    });
    expect(jan.costs).toMatchObject({ salary: 800, breakfast: 60 });
    expect([jan.totalIncome, jan.totalCost, jan.gross, jan.net]).toEqual([1200, 1160, 10000, 9000]);
    const mar = y.months[2]!.summary;
    // A.P.P 500 (no A.P), সুট 50, পানি 30; গ্রামীণ 20 + ক্যাশব্যাক 5 + লিংক 999.
    expect([mar.totalIncome, mar.totalCost]).toEqual([1580, 1024]);
    expect(y.months[1]!.summary.totalIncome).toBe(0);
    expect(y.total).toMatchObject({ totalIncome: 2780, totalCost: 2184, gross: 20000, net: 18000 });
  });

  it("lists the year's months and shows a month's summary on click", () => {
    const onYear = vi.fn();
    render(
      <ExpenseDashboardView
        data={yearSummary(data, 2026)}
        year={2026}
        years={[2026, 2025]}
        onYear={onYear}
      />,
    );
    expect(screen.getByRole("heading", { name: "সারা বছর ২০২৬" })).toBeInTheDocument();
    expect(within(screen.getByLabelText("টোটাল সামারি")).getByText("৳ ২,৭৮০")).toBeInTheDocument();

    const months = screen.getAllByRole("button").filter((b) => b.textContent?.includes("আয়"));
    expect(months).toHaveLength(13); // সারা বছর + 12 months
    fireEvent.click(screen.getByRole("button", { name: /মার্চ/ }));
    expect(screen.getByRole("heading", { name: "মার্চ ২০২৬" })).toBeInTheDocument();
    const income = screen.getByLabelText("মোট আয়");
    expect(within(income).getByText("৳ ৫০০")).toBeInTheDocument(); // সমিতি (A.P.P)
    expect(within(screen.getByLabelText("মোট খরচ")).getByText("৳ ১,০২৪")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("বছর"), { target: { value: "2025" } });
    expect(onYear).toHaveBeenCalledWith(2025);
  });

  it("matches N.D.P's lists except that N.D.P also counts the chalan's full সমিতি", async () => {
    const { monthIncomeExpense, expenseCells, monthDays } = await import("@/lib/expenses");
    const y = yearSummary(data, 2026);
    for (const m of y.months) {
      const n = monthIncomeExpense(data, m.month);
      const { cell } = expenseCells(data, m.month);
      const association = monthDays(m.month).reduce((s, d) => s + cell("association", d), 0);
      expect(m.summary.totalCost).toBe(n.expense);
      expect(m.summary.totalIncome).toBe(n.income - association);
    }
  });
});
