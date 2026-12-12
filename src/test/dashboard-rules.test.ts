import { describe, expect, it } from "vitest";
import { summarizeOwnerDashboard } from "@/lib/dashboard";
import { maunds } from "@/lib/chalan-schema";

describe("মালিকের ড্যাশবোর্ডের হিসাব", () => {
  it("চালানের মোট খরচ আয়ে নেয় এবং আয় ব্যয় ও অগ্রিমের হিসাব যোগ করে", () => {
    const result = summarizeOwnerDashboard({
      total_weight: "140.5",
      chalan_count: "3",
      total_income: "35000",
      chalan_expenses: "1750",
      today_income: "15000",
      today_chalan_expenses: "750",
      manual_expenses: "1000",
      today_manual_expenses: "300",
      advance_income: "5000",
      today_advance_income: "1200",
      advance_expenses: "800",
      today_advance_expenses: "250",
    });

    expect(result).toEqual({
      todayWeight: 140.5,
      todayChalanCount: 3,
      totalIncome: 40000,
      totalExpenses: 1800,
      todayIncome: 16200,
      todayExpenses: 550,
    });
  });

  it("প্রতি ৪০ কেজিকে এক মণ হিসেবে দেখায়", () => {
    expect(maunds(140.5)).toBe(3.513);
    expect(maunds(40)).toBe(1);
  });

  it("কোনো চালান বা হাতে লেখা হিসাব না থাকলে সব অঙ্ক শূন্য দেখায়", () => {
    expect(
      summarizeOwnerDashboard({
        total_weight: 0,
        chalan_count: 0,
        total_income: 0,
        chalan_expenses: 0,
        today_income: 0,
        today_chalan_expenses: 0,
        manual_expenses: 0,
        today_manual_expenses: 0,
        advance_income: 0,
        today_advance_income: 0,
        advance_expenses: 0,
        today_advance_expenses: 0,
      }),
    ).toEqual({
      todayWeight: 0,
      todayChalanCount: 0,
      totalIncome: 0,
      totalExpenses: 0,
      todayIncome: 0,
      todayExpenses: 0,
    });
  });
});
