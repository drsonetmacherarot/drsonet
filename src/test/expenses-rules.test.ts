import { describe, expect, it } from "vitest";
import {
  ADVANCE_FED_COLUMNS,
  DAY_FED_COLUMNS,
  dayClosingDaily,
  CHALAN_COLUMNS,
  CHALAN_FED_COLUMNS,
  MANUAL_COLUMNS,
  REMAINDER_COLUMNS,
  advanceDaily,
  chalanDaily,
  remainder,
} from "@/lib/expenses";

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
    // ও পি was removed at the owner's request too.
    expect(MANUAL_COLUMNS.map(([key]) => key as string)).not.toContain("op");
    expect(MANUAL_COLUMNS.map(([, label]) => label as string)).not.toContain("ও পি");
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
      ["link", "লিংক"],
      ["oil", "তেল"],
      ["donation", "দান"],
      ["nonrefundable", "অফের"],
      ["rent", "Rent"],
      ["ebill", "E BILL"],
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
        { date: "2026-12-12", field: "link", amount: 40 },
        { date: "2026-12-12", field: "oil", amount: 60 },
        { date: "2026-12-12", field: "donation", amount: 25 },
        { date: "2026-12-12", field: "nonrefundable", amount: 300 },
        { date: "2026-12-12", field: "rent", amount: 2000 },
        { date: "2026-12-12", field: "ebill", amount: 450 },
        { date: "2026-12-12", field: "advance_paid", amount: 1000 },
        { date: "2026-12-12", field: "cash_today", amount: 700 },
        { date: "2026-11-30", field: "breakfast", amount: 99 },
      ],
      "2026-12",
    );
    expect(daily.get("2026-12-12")).toEqual({
      boxys: 80,
      breakfast: 20,
      ap: 15,
      rp: 10,
      cb: 7,
      van: 10,
      link: 40,
      oil: 60,
      donation: 25,
      offer: 300,
      rent: 2000,
      ebill: 450,
    });
    expect(daily.has("2026-11-30")).toBe(false);
  });
});

describe("A.P.P ও R.P.P (অবশিষ্ট)", () => {
  it("A.P.P = চালানের সমিতি − A.P, R.P.P = চালানের খাজনা − R.P (owner's example: 500 − 300 = 200)", () => {
    const chalan = { ...row, association: 500, tax: 500 };
    const day = chalanDaily([chalan], "2026-12").get("2026-12-12")!;
    const paid = advanceDaily(
      [
        { date: "2026-12-12", field: "association", amount: 300 },
        { date: "2026-12-12", field: "tax", amount: 300 },
      ],
      "2026-12",
    ).get("2026-12-12")!;
    expect(REMAINDER_COLUMNS).toEqual({
      app: { chalan: "association", paid: "ap" },
      rpp: { chalan: "tax", paid: "rp" },
    });
    expect(remainder(day[REMAINDER_COLUMNS.app.chalan], paid[REMAINDER_COLUMNS.app.paid])).toBe(
      200,
    );
    expect(remainder(day[REMAINDER_COLUMNS.rpp.chalan], paid[REMAINDER_COLUMNS.rpp.paid])).toBe(
      200,
    );
  });
  it("is the full chalan amount when nothing is deposited, and negative if more is deposited", () => {
    expect(remainder(500, 0)).toBe(500);
    expect(remainder(500, 600)).toBe(-100);
  });
});

describe("উদ্বৃত্ত ও পানি ← পুরো দিনের হিসাব", () => {
  it("fills the আয় ব্যয় উদ্বৃত্ত and পানি columns from the day closing, per date", () => {
    const label = (k: string) => MANUAL_COLUMNS.find(([key]) => key === k)?.[1];
    expect(Object.keys(DAY_FED_COLUMNS).map(label)).toEqual(["উদ্বৃত্ত", "পানি"]);
    const daily = dayClosingDaily(
      [
        { date: "2026-12-12", field: "surplus", amount: 150 },
        { date: "2026-12-12", field: "water", amount: "50" },
        { date: "2026-12-12", field: "purchase", amount: 999 },
        { date: "2026-12-13", field: "water", amount: 20 },
        { date: "2026-11-30", field: "surplus", amount: 7 },
      ],
      "2026-12",
    );
    expect(daily.get("2026-12-12")).toEqual({ surplus: 150, water: 50 });
    expect(daily.get("2026-12-13")).toEqual({ surplus: 0, water: 20 });
    expect(daily.has("2026-11-30")).toBe(false);
  });
});

describe("N.D.P", () => {
  it("adds the income columns and subtracts the expense columns", async () => {
    const { ndp, NDP_INCOME, NDP_EXPENSE, MANUAL_COLUMNS, CHALAN_COLUMNS } =
      await import("@/lib/expenses");
    const label = (k: string) =>
      [...CHALAN_COLUMNS, ...MANUAL_COLUMNS].find(([key]) => key === k)?.[1];
    expect(NDP_INCOME.map(label)).toEqual([
      "আড়ৎ",
      "খাজনা",
      "কুলি",
      "সমিতি",
      "উদ্বৃত্ত",
      "A.P.P",
      "সুট",
      "পানি",
      "R.P.P",
    ]);
    expect(NDP_EXPENSE.map(label)).toEqual([
      "বেতন",
      "A.P",
      "বক্সিস",
      "নাস্তা",
      "ভ্যান",
      "লিংক",
      "তেল",
      "C/B",
      "দান",
      "অফের",
      "Rent",
      "E BILL",
      "R.P",
    ]);
    const values: Record<string, number> = {
      commission: 1000,
      tax: 500,
      labor: 200,
      association: 500,
      surplus: 100,
      app: 200,
      extra: 50,
      water: 30,
      rpp: 300,
      salary: 800,
      ap: 300,
      boxys: 40,
      breakfast: 60,
      van: 20,
      link: 10,
      oil: 15,
      cb: 5,
      donation: 25,
      offer: 35,
      rent: 100,
      ebill: 45,
      rp: 200,
      gross: 99999,
      weight: 99999,
    };
    // আয় 2880 − ব্যয় 1655
    expect(ndp((c) => values[c] ?? 0)).toBe(1225);
  });
});

describe("ড্যাশবোর্ড: এই মাসের আয় ও ব্যয়", () => {
  it("sums the month's income and expense columns like the আয় ব্যয় sheet", async () => {
    const { monthIncomeExpense } = await import("@/lib/expenses");
    const chalan = (date: string) => ({
      date,
      weight: 0,
      gross: 0,
      net: 0,
      commission: 1000,
      tax: 500,
      labor: 200,
      association: 500,
      expenses: 2200,
      extra: 50,
    });
    const r = monthIncomeExpense(
      {
        manual: [],
        chalans: [chalan("2026-12-01"), chalan("2026-12-02"), chalan("2026-11-30")],
        advance: [
          { date: "2026-12-01", field: "association", amount: 300 }, // A.P
          { date: "2026-12-01", field: "tax", amount: 200 }, // R.P
          { date: "2026-12-02", field: "rent", amount: 1000 },
          { date: "2026-12-02", field: "advance_paid:00mj4abc12", amount: 9999 }, // not a column
        ],
        dayClosing: [{ date: "2026-12-01", field: "surplus", amount: 100 }],
        salary: [
          { date: "2026-12-01", amount: 800 },
          { date: "2026-11-30", amount: 5000 },
        ],
      },
      "2026-12",
    );
    // Day 1 আয়: 1000+500+200+500+100 + A.P.P 200 + সুট 50 + R.P.P 300 = 2850
    // Day 2 আয়: 1000+500+200+500 + 0 + A.P.P 500 + 50 + R.P.P 500 = 3250
    // ব্যয়: বেতন 800 + A.P 300 + R.P 200 + Rent 1000 = 2300
    expect(r).toEqual({ income: 6100, expense: 2300, ndp: 3800 });
  });
});
