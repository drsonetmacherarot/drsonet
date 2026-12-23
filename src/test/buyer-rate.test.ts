import { describe, expect, it } from "vitest";
import { buyerLineAmount, buyerRate } from "@/lib/chalan-schema";
import { buyerChalanEntries } from "@/lib/buyer-schema";

describe("পাইকারের দর (next ৳5)", () => {
  it("rounds a chalan rate up to the next multiple of 5", () => {
    expect([110, 111, 114, 114.5, 115, 115.01, 116, 119, 120].map(buyerRate)).toEqual([
      110, 115, 115, 115, 115, 120, 120, 120, 120,
    ]);
    expect(buyerRate(0)).toBe(0);
  });
  it("charges the buyer weight × that rate", () => {
    expect(buyerLineAmount({ kg: 10, fraction: 0, rate: 114 })).toEqual({
      exact: 1150,
      total: 1150,
    });
    expect(buyerLineAmount({ kg: 2, fraction: 0.5, rate: 117 })).toEqual({
      exact: 300,
      total: 300,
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
