import { describe, expect, it } from "vitest";
import { CHALAN_COLUMNS, MANUAL_COLUMNS, chalanDaily } from "@/lib/expenses";

describe("আয় ব্যয়ের সুট", () => {
  it("keeps suit as a manual daily input, not a chalan-derived column", () => {
    expect(MANUAL_COLUMNS).toContainEqual(["extra", "সুট"]);
    expect(CHALAN_COLUMNS.map(([key]) => key as string)).not.toContain("extra");
  });
  it("shows and sums chalan মোট খরচ as the owner income source", () => {
    expect(CHALAN_COLUMNS).toContainEqual(["expenses", "মোট খরচ"]);
    const row = {
      date: "2026-12-12",
      weight: 40,
      gross: 5000,
      net: 4800,
      commission: 200,
      tax: 20,
      labor: 20,
      association: 30,
      expenses: 270,
    };
    const daily = chalanDaily([row, row], "2026-12");
    expect(daily.get("2026-12-12")?.expenses).toBe(540);
  });
});
