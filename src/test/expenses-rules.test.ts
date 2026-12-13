import { describe, expect, it } from "vitest";
import { ADVANCE_FED_COLUMNS, CHALAN_COLUMNS, CHALAN_FED_COLUMNS, MANUAL_COLUMNS, advanceDaily, chalanDaily } from "@/lib/expenses";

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

describe("ম্যানাজারের বিবিধ → আয় ব্যয়", () => {
  it("maps each বিবিধ field to the requested আয় ব্যয় column", () => {
    const label = (k: string) => MANUAL_COLUMNS.find(([key]) => key === k)?.[1];
    expect(Object.entries(ADVANCE_FED_COLUMNS).map(([col, field]) => [field, label(col)])).toEqual([
      ["boxys", "বক্সিস"],
      ["breakfast", "নাস্তা"],
      ["association", "A.P"],
      ["tax", "R.P"],
      ["cashback", "C/B"],
      ["grameen", "ভ্যান"],
    ]);
  });
  it("sums all suppliers' amounts per day, every বক্সিস entry included", () => {
    const daily = advanceDaily(
      [
        { date: "2026-12-12", field: "boxys:00mj4abc12", amount: 50 },
        { date: "2026-12-12", field: "boxys:00mj4abc99", amount: 30 },
        { date: "2026-12-12", field: "breakfast", amount: 20 },
        { date: "2026-12-12", field: "association", amount: "15" },
        { date: "2026-12-12", field: "tax", amount: 10 },
        { date: "2026-12-12", field: "cashback", amount: 7 },
        { date: "2026-12-12", field: "grameen", amount: 5 },
        { date: "2026-12-12", field: "grameen", amount: 5 },
        { date: "2026-12-12", field: "advance_paid", amount: 1000 },
        { date: "2026-12-12", field: "cash_today", amount: 700 },
        { date: "2026-11-30", field: "breakfast", amount: 99 },
      ],
      "2026-12",
    );
    expect(daily.get("2026-12-12")).toEqual({ boxys: 80, breakfast: 20, ap: 15, rp: 10, cb: 7, van: 10 });
    expect(daily.has("2026-11-30")).toBe(false);
  });
});
