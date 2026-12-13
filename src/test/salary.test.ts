import { describe, expect, it } from "vitest";
import { buildSalaryMonth, parseAttendance, salaryDaily, salarySlots } from "@/lib/salary";
import { SALARY_FED_COLUMN, MANUAL_COLUMNS } from "@/lib/expenses";

describe("ম্যানাজার বেতন", () => {
  const entries = [
    { date: "2026-12-01", slot: 1, amount: 500 },
    { date: "2026-12-01", slot: 22, amount: "300" },
    { date: "2026-12-02", slot: 1, amount: 450.5 },
    { date: "2026-11-30", slot: 1, amount: 999 },
  ];
  const attendance = [{ date: "2026-12-01", present: 18, note: "করিম ছুটি" }];

  it("has 22 employee columns", () => {
    expect(salarySlots).toHaveLength(22);
    expect(salarySlots[0]).toBe(1);
    expect(salarySlots[21]).toBe(22);
  });

  it("makes one row per day with totals per day, per employee and for the month", () => {
    const m = buildSalaryMonth("2026-12", entries, attendance);
    expect(m.days).toHaveLength(31);
    expect(m.days[0]).toMatchObject({
      date: "2026-12-01",
      total: 800,
      present: 18,
      note: "করিম ছুটি",
    });
    expect(m.days[1]).toMatchObject({ total: 450.5, present: null, note: "" });
    expect(m.slotTotals[1]).toBe(950.5);
    expect(m.slotTotals[22]).toBe(300);
    expect(m.total).toBe(1250.5);
  });

  it("feeds the day's total to the আয় ব্যয় বেতন column", () => {
    expect(MANUAL_COLUMNS).toContainEqual([SALARY_FED_COLUMN, "বেতন"]);
    const daily = salaryDaily(entries, "2026-12");
    expect(daily.get("2026-12-01")).toBe(800);
    expect(daily.get("2026-12-02")).toBe(450.5);
    expect(daily.has("2026-11-30")).toBe(false);
  });

  it("reads the attendance count, Bengali digits included", () => {
    expect(parseAttendance("১৮")).toBe(18);
    expect(parseAttendance(" 20 ")).toBe(20);
    expect(parseAttendance("")).toBeNull();
    expect(parseAttendance("abc")).toBeUndefined();
    expect(parseAttendance("2000")).toBeUndefined();
  });
});
