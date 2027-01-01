import { describe, expect, it } from "vitest";
import { buyerLineAmount, buyerRate } from "@/lib/chalan-schema";
import { buyerChalanEntries } from "@/lib/buyer-schema";

describe("পাইকারের দর (চালান দর + ৳1)", () => {
  it("is always one taka more than the chalan rate", () => {
    expect([123, 120, 119, 114.5, 115.01].map(buyerRate)).toEqual([124, 121, 120, 115.5, 116.01]);
    expect(buyerRate(0)).toBe(0);
  });
  it("charges the buyer weight × that rate", () => {
    expect(buyerLineAmount({ kg: 10, fraction: 0, rate: 123 })).toEqual({
      exact: 1240,
      total: 1240,
    });
    expect(buyerLineAmount({ kg: 2, fraction: 0.5, rate: 117 })).toEqual({
      exact: 295,
      total: 295,
    });
  });
  it("shows the buyer's rate and amount on the খতিয়ান", () => {
    const [entry] = buyerChalanEntries("করিম", [
      {
        id: "c1",
        number: 1,
        date: "2026-12-23",
        supplier_name: "মন্টু",
        items: [{ buyer: "করিম", fish: "তে", kg: 10, fraction: 0, rate: 114 }],
      },
    ]);
    expect(entry).toMatchObject({ rate: 115, chalanRate: 114, exact: 1150, total: 1150 });
  });
});
