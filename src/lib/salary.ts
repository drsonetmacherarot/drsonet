import { monthDays } from "./expenses";

/** ম্যানাজার বেতন: 22 employee columns; names are typed once and shared by every month. */
export const SALARY_SLOTS = 22;
export const salarySlots = Array.from({ length: SALARY_SLOTS }, (_, i) => i + 1);

type SalaryEntry = { date: string; slot: number; amount: number | string };
type Attendance = { date: string; present: number | null; note: string };

const round = (n: number) => Math.round(n * 100) / 100;

export type SalaryDay = {
  date: string;
  amounts: Record<number, number>;
  total: number;
  present: number | null;
  note: string;
};

/** One row per day of the month with each employee's pay, the day's total and attendance. */
export function buildSalaryMonth(month: string, entries: SalaryEntry[], attendance: Attendance[]) {
  const byDate = new Map<string, Record<number, number>>();
  for (const e of entries) {
    if (!e.date.startsWith(month)) continue;
    const d = byDate.get(e.date) ?? {};
    d[e.slot] = round((d[e.slot] ?? 0) + Number(e.amount));
    byDate.set(e.date, d);
  }
  const att = new Map(attendance.map((a) => [a.date, a]));
  const days: SalaryDay[] = monthDays(month).map((date) => {
    const amounts = byDate.get(date) ?? {};
    return {
      date,
      amounts,
      total: round(Object.values(amounts).reduce((s, v) => s + v, 0)),
      present: att.get(date)?.present ?? null,
      note: att.get(date)?.note ?? "",
    };
  });
  const slotTotals: Record<number, number> = {};
  for (const slot of salarySlots)
    slotTotals[slot] = round(days.reduce((s, d) => s + (d.amounts[slot] ?? 0), 0));
  return { days, slotTotals, total: round(days.reduce((s, d) => s + d.total, 0)) };
}

/** Per-date salary totals for the আয় ব্যয় বেতন column. */
export function salaryDaily(entries: SalaryEntry[], month: string) {
  const out = new Map<string, number>();
  for (const e of entries) {
    if (!e.date.startsWith(month)) continue;
    out.set(e.date, round((out.get(e.date) ?? 0) + Number(e.amount)));
  }
  return out;
}

/** Attendance count typed by hand: empty = not given; otherwise a whole number 0–1000. */
export function parseAttendance(value: string): number | null | undefined {
  const v = value.trim().replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  if (!v) return null;
  if (!/^\d{1,4}$/.test(v)) return undefined;
  const n = Number(v);
  return n <= 1000 ? n : undefined;
}
