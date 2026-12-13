import { describe, expect, it } from "vitest";
import { CHALAN_COLUMNS, CHALAN_FED_COLUMNS, MANUAL_COLUMNS, chalanDaily } from "@/lib/expenses";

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

describe("আয় ব্যয়ের সুট", () => {
  it("keeps the সুট column in place but fills it from chalans, not by hand", () => {
    expect(MANUAL_COLUMNS).toContainEqual(["extra", "সুট"]);
    expect(CHALAN_FED_COLUMNS.has("extra")).toBe(true);
  });
  it("sums chalan সুট per day", () => {
    const daily = chalanDaily([{ ...row, extra: 100 }, { ...row, extra: "50" }, row], "2026-12");
    expect(daily.get("2026-12-12")?.extra).toBe(150);
  });
  it("no longer has an অগমেন্ট column", () => {
    expect(MANUAL_COLUMNS.map(([key]) => key as string)).not.toContain("augment");
    expect(MANUAL_COLUMNS.map(([, label]) => label as string)).not.toContain("অগমেন্ট");
  });
  it("shows and sums chalan মোট খরচ as the owner income source", () => {
    expect(CHALAN_COLUMNS).toContainEqual(["expenses", "মোট খরচ"]);
    const daily = chalanDaily([row, row], "2026-12");
    expect(daily.get("2026-12-12")?.expenses).toBe(540);
  });
});
