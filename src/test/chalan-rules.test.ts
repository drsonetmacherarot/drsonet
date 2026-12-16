import { describe, expect, it } from "vitest";
import { amount, chalanSchema, chalanTotals, itemSchema, lineAmount } from "@/lib/chalan-schema";
describe("চালানের হিসাব", () => {
  const editableCharges = {
    items: [{ buyer: "", fish: "তে", kg: 40, fraction: 0, rate: 100 }],
    commission_rate: 4,
  };
  it("manual tax changes expenses and net independently of labor", () =>
    expect(chalanTotals({ ...editableCharges, tax_override: 15 })).toMatchObject({
      tax: 15,
      labor: 20,
      expenses: 225,
      net: 3775,
    }));
  it("manual labor changes expenses and net independently of tax", () =>
    expect(chalanTotals({ ...editableCharges, labor_override: 35 })).toMatchObject({
      tax: 20,
      labor: 35,
      expenses: 245,
      net: 3755,
    }));
  it("zero overrides are preserved, clearing restores automatic charges", () => {
    expect(chalanTotals({ ...editableCharges, tax_override: 0, labor_override: 0 })).toMatchObject({
      tax: 0,
      labor: 0,
      expenses: 190,
      net: 3810,
    });
    expect(
      chalanTotals({ ...editableCharges, tax_override: null, labor_override: null }),
    ).toMatchObject({ tax: 20, labor: 20 });
  });
  it("rejects negative manual charges", () => {
    const input = {
      ...editableCharges,
      date: "2026-12-11",
      supplier_name: "ক",
      address: "",
      phone: "",
    };
    expect(chalanSchema.safeParse({ ...input, tax_override: -1 }).success).toBe(false);
    expect(chalanSchema.safeParse({ ...input, labor_override: -1 }).success).toBe(false);
  });
  it("0.5 grams field means half a kilogram", () =>
    expect(lineAmount({ kg: 29, fraction: 0.5, rate: 124 })).toEqual({ exact: 3658, total: 3658 }));
  it("floors line totals and preserves exact amounts", () =>
    expect(lineAmount({ kg: 10, fraction: 0.8, rate: 109 })).toEqual({
      exact: 1177.2,
      total: 1177,
    }));
  it("floors 1130.5 to 1130", () =>
    expect(lineAmount({ kg: 9, fraction: 0.5, rate: 119 })).toEqual({
      exact: 1130.5,
      total: 1130,
    }));
  it("fixed association, 20 per maund tax and labor, 4% commission", () =>
    expect(
      chalanTotals({
        items: [{ buyer: "ক", fish: "তে", kg: 80, fraction: 0, rate: 100 }],
        commission_rate: 4,
      }),
    ).toMatchObject({ association: 30, tax: 40, labor: 40, commission: 320, net: 7570 }));
  it("tax and labor round up to the next 10 taka (50 kg → 30)", () =>
    expect(
      chalanTotals({
        items: [{ buyer: "", fish: "তে", kg: 50, fraction: 0, rate: 100 }],
        commission_rate: 4,
      }),
    ).toMatchObject({ tax: 30, labor: 30 }));
  it("commission rounds up to the next 10 taka (231 → 240, 260 stays 260)", () => {
    const commission = (rate: number) =>
      chalanTotals({
        items: [{ buyer: "", fish: "তে", kg: 1, fraction: 0, rate }],
        commission_rate: 4,
      }).commission;
    expect(commission(5775)).toBe(240); // 4% of 5775 = 231
    expect(commission(6500)).toBe(260); // exactly 260
    expect(commission(6503)).toBe(270); // 260.12
    expect(commission(25)).toBe(10); // 1 taka
  });
  it("commission rate is editable", () =>
    expect(
      chalanTotals({
        items: [{ buyer: "ক", fish: "তে", kg: 40, fraction: 0, rate: 100 }],
        commission_rate: 5,
      }).commission,
    ).toBe(200));
  it("accepts Bengali numeric inputs", () => expect(amount("১০.৮")).toBe(10.8));
  it("rejects invalid fractional weight", () =>
    expect(
      itemSchema.safeParse({ buyer: "নগদ", fish: "তে", kg: 1, fraction: 500, rate: 100 }).success,
    ).toBe(false));
  it("allows a chalan line without a buyer name", () =>
    expect(
      itemSchema.safeParse({ buyer: "", fish: "তে", kg: 1, fraction: 0, rate: 100 }).success,
    ).toBe(true));
  it("adds the manually entered suit charge to expenses and reduces net", () => {
    const totals = chalanTotals({
      items: [{ buyer: "", fish: "তে", kg: 80, fraction: 0, rate: 100 }],
      commission_rate: 4,
      suit: 100,
    });
    expect(totals).toMatchObject({ suit: 100, expenses: 530, net: 7470 });
  });
  it("defaults suit to zero for old chalans", () =>
    expect(
      chalanTotals({
        items: [{ buyer: "", fish: "তে", kg: 80, fraction: 0, rate: 100 }],
        commission_rate: 4,
      }),
    ).toMatchObject({ suit: 0, expenses: 430, net: 7570 }));
});

describe("editable chalan number", () => {
  const base = {
    date: "2026-12-13",
    supplier_name: "S",
    address: "",
    phone: "",
    items: [{ buyer: "", fish: "তে", kg: 40, fraction: 0, rate: 100 }],
    commission_rate: 4,
  };
  it("accepts any whole number from 1 upward, or empty (null)", () => {
    expect(chalanSchema.safeParse({ ...base, number: 57 }).success).toBe(true);
    expect(chalanSchema.safeParse({ ...base, number: null }).success).toBe(true);
    expect(chalanSchema.safeParse(base).success).toBe(true);
  });
  it("has no 10,000 limit", () => {
    for (const number of [10000, 10001, 250000])
      expect(chalanSchema.safeParse({ ...base, number }).success).toBe(true);
  });
  it("rejects zero, negative numbers and fractions", () => {
    for (const number of [0, -1, 1.5])
      expect(chalanSchema.safeParse({ ...base, number }).success).toBe(false);
  });
});
