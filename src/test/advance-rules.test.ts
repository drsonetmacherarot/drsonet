import { describe, expect, it } from "vitest";
import { ADVANCE_DAY_FIELDS, calculateAdvanceDay, parseAdvanceAmount } from "@/lib/advance";
import type { AdvanceDayValues } from "@/lib/advance";

const example: AdvanceDayValues = {
  opening_cash: 187360,
  cash_sales: 40450,
  old_collect: 235120,
  advance_collect: 5000,
  debt_payment: 40000,
  purchase: 232545,
  misc: 10410,
  extra_1: 52,
  extra_2: 250,
  surplus: 0,
  water: 0,
  total_due: 1115887,
};

describe("অগ্রিম পাতার পুরো দিনের হিসাব", () => {
  it("matches the owner's worked example, including every subtraction and extra", () => {
    expect(calculateAdvanceDay(example)).toEqual({
      cashSales: 40450,
      collections: 462930,
      withAdvance: 467930,
      afterDebt: 427930,
      cashBeforeExtras: 184975,
      cashInHand: 185277,
      grandTotal: 1301164,
    });
  });

  it("keeps every closing figure manually editable and accepts Bengali numerals", () => {
    expect(ADVANCE_DAY_FIELDS.map(([field]) => field)).toEqual(Object.keys(example));
    expect(parseAdvanceAmount("১,০০০")).toBe(1000);
    expect(parseAdvanceAmount("১৮৭৩৬০")).toBe(187360);
    expect(parseAdvanceAmount("")).toBe(0);
  });

  it("adds chalan cash to today's cash sales and every later total exactly once", () => {
    expect(calculateAdvanceDay(example, 1500)).toMatchObject({
      cashSales: 41950,
      collections: 464430,
      cashBeforeExtras: 186475,
      cashInHand: 186777,
      grandTotal: 1302664,
    });
    expect(calculateAdvanceDay(example, 0)).toEqual(calculateAdvanceDay(example));
  });
  it("takes অগ্রিম প্রদান off মোট and every total after it", () => {
    const before = calculateAdvanceDay(example);
    const after = calculateAdvanceDay(example, 0, 500.5);
    for (const key of [
      "collections",
      "withAdvance",
      "afterDebt",
      "cashInHand",
      "grandTotal",
    ] as const)
      expect(after[key]).toBeCloseTo(before[key] - 500.5, 2);
  });

  it("adds surplus to cash in hand and the grand total", () => {
    const totals = calculateAdvanceDay({ ...example, surplus: 100 });
    expect(totals.cashInHand).toBe(185377);
    expect(totals.grandTotal).toBe(1301264);
    expect(totals.cashBeforeExtras).toBe(184975);
  });

  it("adds water to cash in hand and the grand total", () => {
    const totals = calculateAdvanceDay({ ...example, water: 50 });
    expect(totals.cashInHand).toBe(185327);
    expect(totals.grandTotal).toBe(1301214);
  });

  it("replaces edited amounts without counting them twice", () => {
    expect(calculateAdvanceDay({ ...example, surplus: 100, water: 50 }).cashInHand).toBe(185427);
    expect(calculateAdvanceDay({ ...example, surplus: 200, water: 50 }).cashInHand).toBe(185527);
    expect(calculateAdvanceDay({ ...example, surplus: 0, water: 0 }).cashInHand).toBe(185277);
  });
});
