/** Columns of the monthly আয় ব্যয় sheet. "chalan" columns are summed from saved chalans; the rest are typed by hand. */
export const CHALAN_COLUMNS = [
  ["weight", "ওজন (কেজি)"],
  ["gross", "কাচা দাম"],
  ["net", "পাকা দাম"],
  ["commission", "আড়ৎ"],
  ["tax", "খাজনা"],
  ["labor", "কুলি"],
  ["association", "সমিতি"],
  ["expenses", "মোট খরচ"],
] as const;
export const MANUAL_COLUMNS = [
  ["surplus", "উদ্বৃত্ত"],
  ["salary", "বেতন"],
  ["ap", "A.P"],
  ["app", "A.P.P"],
  ["boxys", "বক্সিস"],
  ["breakfast", "নাস্তা"],
  ["van", "ভ্যান"],
  ["link", "লিংক"],
  ["oil", "তেল"],
  ["cb", "C/B"],
  ["donation", "দান"],
  ["extra", "সুট"],
  ["offer", "অফের"],
  ["rent", "Rent"],
  ["ebill", "E BILL"],
  ["water", "পানি"],
  ["rp", "R.P"],
  ["rpp", "R.P.P"],
  ["ndp", "N.D.P"],
] as const;
/** আয় ব্যয় column ← ম্যানাজার বিক্রেতাদের হিসাব বিবিধ field. These columns are summed per day from advance_entries, not typed. */
export const ADVANCE_FED_COLUMNS = {
  boxys: "boxys",
  breakfast: "breakfast",
  ap: "association",
  rp: "tax",
  cb: "cashback",
  van: "grameen",
  link: "link",
  oil: "oil",
  donation: "donation",
  offer: "nonrefundable",
  rent: "rent",
  ebill: "ebill",
} as const satisfies Record<string, string>;
export type AdvanceFedKey = keyof typeof ADVANCE_FED_COLUMNS;
export const isAdvanceFedColumn = (key: string): key is AdvanceFedKey => key in ADVANCE_FED_COLUMNS;

/** Sums the বিক্রেতাদের হিসাব বিবিধ amounts per date into their আয় ব্যয় columns (all বক্সিস entries go to বক্সিস). */
export function advanceDaily(
  entries: Array<{ date: string; field: string; amount: number | string }>,
  month: string,
) {
  const byField = new Map<string, AdvanceFedKey>(
    Object.entries(ADVANCE_FED_COLUMNS).map(([col, field]) => [field, col as AdvanceFedKey]),
  );
  const out = new Map<string, Record<AdvanceFedKey, number>>();
  for (const e of entries) {
    if (!e.date.startsWith(month)) continue;
    const col = e.field.startsWith("boxys:") ? "boxys" : byField.get(e.field);
    if (!col || e.field === "boxys") continue;
    const d =
      out.get(e.date) ??
      (Object.fromEntries(Object.keys(ADVANCE_FED_COLUMNS).map((k) => [k, 0])) as Record<
        AdvanceFedKey,
        number
      >);
    d[col] = Math.round((d[col] + Number(e.amount)) * 100) / 100;
    out.set(e.date, d);
  }
  return out;
}

/**
 * N.D.P = (আড়ৎ + খাজনা + কুলি + সমিতি + উদ্বৃত্ত + A.P.P + সুট + পানি + R.P.P)
 *       − (বেতন + A.P + বক্সিস + নাস্তা + ভ্যান/গ্রামীণ + লিংক + তেল + C/B + দান + অফের + Rent + E BILL + R.P),
 * per day, as the owner defined it. Shown read-only.
 */
export const NDP_COLUMN = "ndp";
export const NDP_INCOME = [
  "commission",
  "tax",
  "labor",
  "association",
  "surplus",
  "app",
  "extra",
  "water",
  "rpp",
] as const;
export const NDP_EXPENSE = [
  "salary",
  "ap",
  "boxys",
  "breakfast",
  "van",
  "link",
  "oil",
  "cb",
  "donation",
  "offer",
  "rent",
  "ebill",
  "rp",
] as const;
/** N.D.P for one day, given each column's value that day. */
export function ndp(value: (column: string) => number) {
  const sum = (cols: readonly string[]) => cols.reduce((s, c) => s + value(c), 0);
  return Math.round((sum(NDP_INCOME) - sum(NDP_EXPENSE)) * 100) / 100;
}

/** আয় ব্যয় বেতন column ← ম্যানাজার বেতন section (day's total of all employees), shown read-only. */
export const SALARY_FED_COLUMN = "salary";

/** আয় ব্যয় column ← ম্যানাজার পুরো দিনের হিসাব field (advance_day_entries), shown read-only. */
export const DAY_FED_COLUMNS = { surplus: "surplus", water: "water" } as const;
export type DayFedKey = keyof typeof DAY_FED_COLUMNS;
export const isDayFedColumn = (key: string): key is DayFedKey => key in DAY_FED_COLUMNS;
/** Per-date values of the day-closing fields that feed আয় ব্যয়. */
export function dayClosingDaily(
  entries: Array<{ date: string; field: string; amount: number | string }>,
  month: string,
) {
  const out = new Map<string, Record<DayFedKey, number>>();
  for (const e of entries) {
    if (!e.date.startsWith(month)) continue;
    const col = (Object.keys(DAY_FED_COLUMNS) as DayFedKey[]).find(
      (k) => DAY_FED_COLUMNS[k] === e.field,
    );
    if (!col) continue;
    const d = out.get(e.date) ?? { surplus: 0, water: 0 };
    d[col] = Math.round((d[col] + Number(e.amount)) * 100) / 100;
    out.set(e.date, d);
  }
  return out;
}

/**
 * Remainder columns: chalan charge minus what was deposited.
 * A.P.P = chalan সমিতি − A.P, R.P.P = chalan খাজনা − R.P (per day; negative if more was deposited than collected).
 */
export const REMAINDER_COLUMNS = {
  app: { chalan: "association", paid: "ap" },
  rpp: { chalan: "tax", paid: "rp" },
} as const;
export type RemainderKey = keyof typeof REMAINDER_COLUMNS;
export const isRemainderColumn = (key: string): key is RemainderKey => key in REMAINDER_COLUMNS;
export function remainder(chalanAmount: number, paid: number) {
  return Math.round((chalanAmount - paid) * 100) / 100;
}

/** Columns shown among the manual ones but summed from chalans (সুট is entered on printed chalans). */
export const CHALAN_FED_COLUMNS: ReadonlySet<string> = new Set(["extra"]);
export type ChalanKey = (typeof CHALAN_COLUMNS)[number][0] | "extra";
type ChalanRow = { date: string; extra?: number | string } & Record<
  (typeof CHALAN_COLUMNS)[number][0],
  number | string
>;

/** Sums chalan figures per date for a month (YYYY-MM). */
export function chalanDaily(chalans: ChalanRow[], month: string) {
  const out = new Map<string, Record<ChalanKey, number>>();
  for (const c of chalans) {
    if (!c.date.startsWith(month)) continue;
    const d = out.get(c.date) ?? {
      weight: 0,
      gross: 0,
      net: 0,
      commission: 0,
      tax: 0,
      labor: 0,
      association: 0,
      expenses: 0,
      extra: 0,
    };
    for (const [k] of CHALAN_COLUMNS) d[k] += Number(c[k]);
    d.extra += Number(c.extra ?? 0);
    out.set(c.date, d);
  }
  return out;
}

export function monthDays(month: string) {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(y ?? 2000, m ?? 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

/** Per-date salary totals for the আয় ব্যয় বেতন column (ম্যানাজার বেতন). */
export function salaryDaily(
  entries: Array<{ date: string; amount: number | string }>,
  month: string,
) {
  const out = new Map<string, number>();
  for (const e of entries) {
    if (!e.date.startsWith(month)) continue;
    out.set(e.date, Math.round(((out.get(e.date) ?? 0) + Number(e.amount)) * 100) / 100);
  }
  return out;
}

/** Everything the আয় ব্যয় sheet needs for one month (see loadExpenseMonth). */
export type ExpenseMonthData = {
  manual: Array<{ date: string; field: string; amount: number }>;
  chalans: Array<
    { date: string; extra?: number | string } & Record<ChalanColumnKey, number | string>
  >;
  advance: Array<{ date: string; field: string; amount: number | string }>;
  dayClosing: Array<{ date: string; field: string; amount: number | string }>;
  salary: Array<{ date: string; amount: number | string }>;
};
type ChalanColumnKey = (typeof CHALAN_COLUMNS)[number][0];

/** Value of any আয় ব্যয় column on a day: chalan-summed, manager-fed, salary, remainder, N.D.P or typed. */
export function expenseCells(data: ExpenseMonthData, month: string) {
  const daily = chalanDaily(data.chalans, month);
  const fromAdvance = advanceDaily(data.advance, month);
  const fromDay = dayClosingDaily(data.dayClosing, month);
  const fromSalary = salaryDaily(data.salary, month);
  const manual = new Map(data.manual.map((e) => [`${e.date}|${e.field}`, e.amount]));
  const cell = (k: string, d: string): number =>
    k === NDP_COLUMN
      ? ndp((c) => cell(c, d))
      : isRemainderColumn(k)
        ? remainder(
            daily.get(d)?.[REMAINDER_COLUMNS[k].chalan] ?? 0,
            cell(REMAINDER_COLUMNS[k].paid, d),
          )
        : CHALAN_FED_COLUMNS.has(k) || CHALAN_COLUMNS.some(([c]) => c === k)
          ? (daily.get(d)?.[k as ChalanColumnKey] ?? 0)
          : isAdvanceFedColumn(k)
            ? (fromAdvance.get(d)?.[k] ?? 0)
            : isDayFedColumn(k)
              ? (fromDay.get(d)?.[k] ?? 0)
              : k === SALARY_FED_COLUMN
                ? (fromSalary.get(d) ?? 0)
                : (manual.get(`${d}|${k}`) ?? 0);
  return { cell, daily, manual };
}

/** The month's আয় and ব্যয় as the আয় ব্যয় sheet defines them for N.D.P (income − expense columns). */
export function monthIncomeExpense(data: ExpenseMonthData, month: string) {
  const { cell } = expenseCells(data, month);
  const total = (cols: readonly string[]) =>
    Math.round(
      monthDays(month).reduce((s, d) => s + cols.reduce((t, c) => t + cell(c, d), 0), 0) * 100,
    ) / 100;
  const income = total(NDP_INCOME);
  const expense = total(NDP_EXPENSE);
  return { income, expense, ndp: Math.round((income - expense) * 100) / 100 };
}
