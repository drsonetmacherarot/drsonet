/**
 * The Google Sheet's page tabs (আয় ব্যয়, ম্যানাজার, অগ্রিম খাতা, দাগ, দাগ খতিয়ান, সাপ্লাইয়ার,
 * সাপ্লাইয়ার খতিয়ান): the same figures the website pages show, built from the whole history with
 * the pages' own helpers. Each tab is rewritten whole whenever something changed.
 */
import {
  ADVANCE_COLLECT_FIELD,
  ADVANCE_DAY_FIELDS,
  ADVANCE_MISC_FIELDS,
  ADVANCE_PAID_FIELD,
  type AdvanceDayValues,
  buildDaySheetRow,
  DAY_SHEET_SUPPLIER,
  calculateAdvanceDay,
} from "./advance";
import { cashWithCollections, isCashSale } from "./chalan-cash";
import { computeDag, type DagEntry, normalizeBuyerName, oldSlots, OLD_SLOTS } from "./dag";
import { CHALAN_COLUMNS, type ExpenseMonthData, expenseCells, MANUAL_COLUMNS } from "./expenses";
import { suppliersFrom, weightParts } from "./supplier";

export type Cell = string | number;
export type Report = { title: string; headers: string[]; rows: Cell[][] };

type Num = number | string;
export type ReportChalan = {
  id: string;
  number: number | null;
  date: string;
  supplier_name: string;
  address: string;
  phone: string;
  weight: Num;
  gross: Num;
  net: Num;
  commission: Num;
  tax: Num;
  labor: Num;
  association: Num;
  expenses: Num;
  extra: Num | null;
};
export type ReportData = {
  today: string;
  chalans: ReportChalan[];
  dailyExpenses: Array<{ date: string; field: string; amount: Num }>;
  advanceEntries: Array<{
    date: string;
    supplier: string;
    field: string;
    amount: Num;
    party: string | null;
  }>;
  dayEntries: Array<{ date: string; field: string; amount: Num }>;
  cashAdditions: Array<{ date: string; amount: Num }>;
  /** Payments taken on chalans (চালান থেকে নগদ), the ম্যানাজার page's নগদ বিক্রি. */
  chalanCash: Array<{ date: string; amount: Num }>;
  /** দাগ জমা (not on a chalan): ticked নগদ বিক্রি → নগদ বিক্রি, the rest → পুর্বের জের আদায়. */
  dagCollect: Array<{ date: string; amount: Num; note?: string | null }>;
  salary: Array<{ date: string; amount: Num }>;
  buyers: Array<{
    id: string;
    name: string;
    address: string;
    phone: string;
    active: boolean;
    hidden_at?: string | null;
  }>;
  /** dag_entries for every date (charge already has অফেরতযোগ্য taken off). */
  dagEntries: Array<{ buyer_id: string; entry_date: string; charge: Num; paid: Num }>;
  /** জমা meant for one day's দাগ. */
  targeted?: Array<{ buyer_id: string; date: string; for_date: string | null; amount: Num }>;
  nonrefundable: Array<{ buyer_id: string; date: string; amount: Num }>;
  /** advance_ledger rows (অগ্রিম প্রদান / আদায় lines), oldest first. */
  ledger: Array<{ date: string; field: string; name: string; address: string; amount: Num }>;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const n = (v: Num | null | undefined) => Number(v ?? 0) || 0;
/** Dates are shown day/month/year, as on the website. */
export const showDate = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const groupBy = <T>(list: T[], key: (item: T) => string) => {
  const out = new Map<string, T[]>();
  for (const item of list) {
    const k = key(item);
    const bucket = out.get(k);
    if (bucket) bucket.push(item);
    else out.set(k, [item]);
  }
  return out;
};
const sumOf = <T>(list: T[], pick: (item: T) => number) =>
  r2(list.reduce((s, x) => s + pick(x), 0));
const newestFirst = (dates: Iterable<string>) => [...new Set(dates)].sort().reverse();

/** আয় ব্যয়: one row per day that has any figure (newest first), each month opened by its মোট row. */
export function expenseReport(d: ReportData): Report {
  const columns = [...CHALAN_COLUMNS, ...MANUAL_COLUMNS];
  const data: ExpenseMonthData = {
    manual: d.dailyExpenses.map((e) => ({ ...e, amount: n(e.amount) })),
    chalans: d.chalans.map((c) => ({ ...c, extra: c.extra ?? 0 })),
    advance: [
      ...d.advanceEntries,
      // দাগ অফেরতযোগ্য goes to অফের alongside the ম্যানাজার অফেরতযোগ্য.
      ...d.nonrefundable.map((e) => ({ date: e.date, field: "nonrefundable", amount: e.amount })),
    ],
    dayClosing: d.dayEntries.filter((e) => e.field === "surplus" || e.field === "water"),
    salary: d.salary,
  };
  const month = (iso: string) => iso.slice(0, 7);
  const byMonth = {
    manual: groupBy(data.manual, (e) => month(e.date)),
    chalans: groupBy(data.chalans, (e) => month(e.date)),
    advance: groupBy(data.advance, (e) => month(e.date)),
    dayClosing: groupBy(data.dayClosing, (e) => month(e.date)),
    salary: groupBy(data.salary, (e) => month(e.date)),
  };
  const months = newestFirst(Object.values(byMonth).flatMap((m) => [...m.keys()]));
  const rows: Cell[][] = [];
  for (const m of months) {
    const part: ExpenseMonthData = {
      manual: byMonth.manual.get(m) ?? [],
      chalans: byMonth.chalans.get(m) ?? [],
      advance: byMonth.advance.get(m) ?? [],
      dayClosing: byMonth.dayClosing.get(m) ?? [],
      salary: byMonth.salary.get(m) ?? [],
    };
    const { cell } = expenseCells(part, m);
    const days = newestFirst(
      [part.manual, part.chalans, part.advance, part.dayClosing, part.salary].flatMap((list) =>
        list.map((e) => e.date),
      ),
    );
    const dayRows = days
      .map((day) => ({ day, values: columns.map(([k]) => r2(cell(k, day))) }))
      .filter((row) => row.values.some((v) => v !== 0));
    if (!dayRows.length) continue;
    const total = columns.map((_, i) => sumOf(dayRows, (row) => row.values[i] ?? 0));
    rows.push([`${m.slice(5, 7)}/${m.slice(0, 4)} মাসের মোট`, ...total]);
    for (const row of dayRows) rows.push([showDate(row.day), ...row.values]);
  }
  return { title: "আয় ব্যয়", headers: ["তারিখ", ...columns.map(([, label]) => label)], rows };
}

/** ম্যানাজার: one row per day — বিক্রেতাদের হিসাব, পুরো দিনের হিসাব and the day's বেতন. */
export function managerReport(d: ReportData): Report {
  // দাগ অফেরতযোগ্য shows in the বিবিধ অফেরতযোগ্য with the typed one, but not in মোট বিবিধ.
  const entries = groupBy(
    [
      ...d.advanceEntries,
      ...d.nonrefundable
        .filter((e) => n(e.amount) > 0)
        .map((e) => ({
          date: e.date,
          supplier: DAY_SHEET_SUPPLIER,
          field: "nonrefundable",
          amount: e.amount,
          party: null,
        })),
    ],
    (e) => e.date,
  );
  const dagNonref = groupBy(d.nonrefundable, (e) => e.date);
  const day = groupBy(d.dayEntries, (e) => e.date);
  const additions = groupBy(d.cashAdditions, (e) => e.date);
  const cash = groupBy(d.chalanCash, (e) => e.date);
  const dagCollect = groupBy(d.dagCollect, (e) => e.date);
  const salary = groupBy(d.salary, (e) => e.date);
  const dates = newestFirst([
    ...entries.keys(),
    ...day.keys(),
    ...additions.keys(),
    ...cash.keys(),
    ...dagCollect.keys(),
    ...salary.keys(),
  ]);
  const misc = ADVANCE_MISC_FIELDS;
  const label = (field: string) => ADVANCE_DAY_FIELDS.find(([k]) => k === field)?.[1] ?? field;
  const headers = [
    "তারিখ",
    ADVANCE_PAID_FIELD[1],
    `${ADVANCE_PAID_FIELD[1]} — নাম`,
    ADVANCE_COLLECT_FIELD[1],
    `${ADVANCE_COLLECT_FIELD[1]} — নাম`,
    ...misc.map(([, l]) => l),
    "বেতন",
    "মোট বিবিধ",
    label("opening_cash"),
    label("cash_sales"),
    label("old_collect"),
    `${ADVANCE_PAID_FIELD[1]} (দিনের হিসাব)`,
    "মোট",
    `${label("advance_collect")} (দিনের হিসাব)`,
    "অগ্রিম আদায়সহ মোট",
    label("debt_payment"),
    "ধার পরিশোধের পর",
    label("purchase"),
    label("misc"),
    "হাতে ক্যাশ (অতিরিক্তের আগে)",
    label("extra_1"),
    label("extra_2"),
    label("surplus"),
    label("water"),
    "নতুন হাতে ক্যাশ",
    "হাতে ক্যাশ",
    label("total_due"),
    "সর্বমোট (হাতে ক্যাশ + মোট বাকি)",
  ];
  const rows = dates.map((date) => {
    const sheet = buildDaySheetRow(
      (entries.get(date) ?? []).map((e) => ({ ...e, amount: n(e.amount) })),
    );
    const names = (list: Array<{ party: string; amount: number }>) =>
      list.map((a) => `${a.party} ৳${a.amount}`).join(", ");
    const values = Object.fromEntries(ADVANCE_DAY_FIELDS.map(([k]) => [k, 0])) as AdvanceDayValues;
    for (const e of day.get(date) ?? []) {
      if (e.field in values) values[e.field as keyof AdvanceDayValues] = n(e.amount);
    }
    // আজকের বিবিধ is the বিক্রেতাদের হিসাব মোট বিবিধ: its typed boxes plus the day's
    // বেতন, without the দাগ অফেরতযোগ্য.
    const salaryTotal = sumOf(salary.get(date) ?? [], (e) => n(e.amount));
    values.misc = cashWithCollections(
      sheet.miscTotal,
      salaryTotal - sumOf(dagNonref.get(date) ?? [], (e) => n(e.amount)),
    );
    // পুর্বের জের আদায় is the typed amount plus the day's দাগ জমা.
    values.advance_collect = r2(sheet.values["advance_collect"] ?? 0);
    const dagDay = dagCollect.get(date) ?? [];
    values.old_collect = cashWithCollections(
      values.old_collect,
      sumOf(
        dagDay.filter((e) => !isCashSale(e.note)),
        (e) => n(e.amount),
      ),
    );
    const advancePaid = r2(sheet.values["advance_paid"] ?? 0);
    const totals = calculateAdvanceDay(
      values,
      sumOf(cash.get(date) ?? [], (e) => n(e.amount)) +
        sumOf(
          dagDay.filter((e) => isCashSale(e.note)),
          (e) => n(e.amount),
        ),
      advancePaid,
    );
    const added = sumOf(additions.get(date) ?? [], (e) => n(e.amount));
    const inHand = cashWithCollections(totals.cashInHand, added);
    return [
      showDate(date),
      r2(sheet.values["advance_paid"] ?? 0),
      names(sheet.advances.advance_paid),
      r2(sheet.values["advance_collect"] ?? 0),
      names(sheet.advances.advance_collect),
      ...misc.map(([k]) =>
        k === "boxys" ? sumOf(sheet.boxys, (b) => b.amount) : r2(sheet.values[k] ?? 0),
      ),
      salaryTotal,
      values.misc,
      values.opening_cash,
      totals.cashSales,
      values.old_collect,
      advancePaid,
      totals.collections,
      values.advance_collect,
      totals.withAdvance,
      values.debt_payment,
      totals.afterDebt,
      values.purchase,
      values.misc,
      totals.cashBeforeExtras,
      values.extra_1,
      values.extra_2,
      values.surplus,
      values.water,
      added,
      inHand,
      values.total_due,
      cashWithCollections(inHand, values.total_due),
    ];
  });
  return { title: "ম্যানাজার", headers, rows };
}

/** অগ্রিম খাতা: every অগ্রিম প্রদান / আদায় line (newest first) with that name's balance after it. */
export function ledgerReport(d: ReportData): Report {
  const balance = new Map<string, number>();
  let paid = 0;
  let collected = 0;
  const lines = d.ledger.map((e) => {
    const key = normalizeBuyerName(e.name);
    const isPaid = e.field === ADVANCE_PAID_FIELD[0];
    const amount = n(e.amount);
    if (isPaid) paid += amount;
    else collected += amount;
    const after = r2((balance.get(key) ?? 0) + (isPaid ? amount : -amount));
    balance.set(key, after);
    return [showDate(e.date), e.name, e.address, isPaid ? amount : "", isPaid ? "" : amount, after];
  });
  return {
    title: "অগ্রিম খাতা",
    headers: ["তারিখ", "নাম", "ঠিকানা", "অগ্রিম প্রদান", "অগ্রিম আদায়", "এই নামের বাকি"],
    rows: [["সব মোট", "", "", r2(paid), r2(collected), r2(paid - collected)], ...lines.reverse()],
  };
}

const dagEntries = (d: ReportData): DagEntry[] =>
  d.dagEntries.map((e) => ({ ...e, charge: n(e.charge), paid: n(e.paid) }));

/** দাগ for today: every active buyer with something owed, paid or অফেরতযোগ্য today. */
export function dagReport(d: ReportData): Report {
  const active = d.buyers
    .filter((b) => b.active && !b.hidden_at)
    .sort((a, b) => a.name.localeCompare(b.name, "bn"));
  const { rows } = computeDag(
    active.map((b) => b.id),
    dagEntries(d),
    d.today,
    (d.targeted ?? []).map((p) => ({ ...p, amount: n(p.amount) })),
  );
  const nonref = new Map(
    d.nonrefundable.filter((e) => e.date === d.today).map((e) => [e.buyer_id, n(e.amount)]),
  );
  const byId = new Map(active.map((b) => [b.id, b]));
  const shown = rows.filter(
    (r) => r.total !== 0 || r.paidToday !== 0 || (nonref.get(r.buyerId) ?? 0) !== 0,
  );
  const short = (iso: string) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
  const out: Cell[][] = shown.map((r) => {
    const buyer = byId.get(r.buyerId);
    const slots = oldSlots(r.old);
    return [
      buyer?.name ?? "",
      buyer?.address ?? "",
      buyer?.phone ?? "",
      r.fresh,
      ...slots.map((s) => s?.amount ?? ""),
      slots
        .filter((s) => s)
        .map((s) => (s!.from === s!.to ? short(s!.from) : `${short(s!.from)}–${short(s!.to)}`))
        .join(", "),
      r.total,
      r.paidToday,
      r.remaining,
      nonref.get(r.buyerId) ?? 0,
    ];
  });
  const total = (pick: (row: (typeof shown)[number]) => number) => sumOf(shown, pick);
  return {
    title: "দাগ",
    headers: [
      "নাম",
      "ঠিকানা",
      "ফোন",
      "নতুন",
      ...Array.from({ length: OLD_SLOTS }, (_, i) => `পুরাতন ${"১২৩৪৫৬"[i]}`),
      "পুরাতনের তারিখ",
      "মোট",
      "জমা",
      "অবশিষ্ট",
      "অফেরতযোগ্য",
    ],
    rows: [
      [
        `মোট — ${showDate(d.today)}`,
        "",
        "",
        total((r) => r.fresh),
        ...Array.from({ length: OLD_SLOTS }, (_, i) =>
          total((r) => oldSlots(r.old)[i]?.amount ?? 0),
        ),
        "",
        total((r) => r.total),
        total((r) => r.paidToday),
        total((r) => r.remaining),
        total((r) => nonref.get(r.buyerId) ?? 0),
      ],
      ...out,
    ],
  };
}

/** দাগ খতিয়ান: each buyer's days (oldest first) with বিক্রি, জমা, অফেরতযোগ্য and the running বাকি. */
export function dagLedgerReport(d: ReportData): Report {
  const nonref = new Map(d.nonrefundable.map((e) => [`${e.buyer_id}|${e.date}`, n(e.amount)]));
  const byBuyer = groupBy(dagEntries(d), (e) => e.buyer_id);
  const buyers = [...d.buyers].sort((a, b) => a.name.localeCompare(b.name, "bn"));
  const rows: Cell[][] = [];
  for (const buyer of buyers) {
    const days = (byBuyer.get(buyer.id) ?? []).sort((a, b) =>
      a.entry_date.localeCompare(b.entry_date),
    );
    let due = 0;
    for (const e of days) {
      const off = nonref.get(`${buyer.id}|${e.entry_date}`) ?? 0;
      const sales = r2(e.charge + off);
      if (sales === 0 && e.paid === 0 && off === 0) continue;
      due = r2(due + e.charge - e.paid);
      rows.push([
        buyer.hidden_at ? `${buyer.name} (মুছে ফেলা)` : buyer.name,
        showDate(e.entry_date),
        sales,
        r2(e.paid),
        off,
        due,
      ]);
    }
  }
  return {
    title: "দাগ খতিয়ান",
    headers: ["পাইকার", "তারিখ", "বিক্রি", "জমা", "অফেরতযোগ্য", "বাকি"],
    rows,
  };
}

/** সাপ্লাইয়ার: every chalan (newest first) with weight and কাচা / খরচ / পাকা. */
export function supplierReport(d: ReportData): Report {
  const list = [...d.chalans].sort(
    (a, b) => b.date.localeCompare(a.date) || (b.number ?? 0) - (a.number ?? 0),
  );
  const rows: Cell[][] = list.map((c) => {
    const w = weightParts(n(c.weight));
    return [
      showDate(c.date),
      c.number ?? "",
      c.supplier_name,
      c.address,
      c.phone,
      w.kg,
      w.grams,
      n(c.gross),
      n(c.expenses),
      n(c.net),
    ];
  });
  return {
    title: "সাপ্লাইয়ার",
    headers: [
      "তারিখ",
      "চালান নং",
      "নাম",
      "ঠিকানা",
      "ফোন",
      "মোট কেজি",
      "মোট গ্রাম",
      "মোট কাচা",
      "মোট খরচ",
      "মোট পাকা",
    ],
    rows: [
      [
        "সব মোট",
        "",
        "",
        "",
        "",
        "",
        "",
        sumOf(list, (c) => n(c.gross)),
        sumOf(list, (c) => n(c.expenses)),
        sumOf(list, (c) => n(c.net)),
      ],
      ...rows,
    ],
  };
}

/** সাপ্লাইয়ার খতিয়ান: each supplier's chalans (oldest first) followed by that supplier's মোট. */
export function supplierLedgerReport(d: ReportData): Report {
  const chalans = d.chalans.map((c) => ({
    ...c,
    weight: n(c.weight),
    gross: n(c.gross),
    expenses: n(c.expenses),
    net: n(c.net),
  }));
  const byKey = groupBy(chalans, (c) => normalizeBuyerName(c.supplier_name));
  const rows: Cell[][] = [];
  for (const s of suppliersFrom(chalans)) {
    const list = (byKey.get(s.key) ?? []).sort(
      (a, b) => a.date.localeCompare(b.date) || (a.number ?? 0) - (b.number ?? 0),
    );
    for (const c of list)
      rows.push([
        s.name,
        s.address,
        s.phone,
        showDate(c.date),
        c.number ?? "",
        r2(c.weight),
        c.gross,
        c.expenses,
        c.net,
      ]);
    rows.push([
      `${s.name} — মোট (${s.count}টি চালান)`,
      "",
      "",
      "",
      "",
      r2(s.weight),
      r2(s.gross),
      r2(s.expenses),
      r2(s.net),
    ]);
  }
  return {
    title: "সাপ্লাইয়ার খতিয়ান",
    headers: [
      "সাপ্লাইয়ার",
      "ঠিকানা",
      "ফোন",
      "তারিখ",
      "চালান নং",
      "ওজন (কেজি)",
      "কাচা",
      "খরচ",
      "পাকা",
    ],
    rows,
  };
}

export function buildReports(d: ReportData): Report[] {
  return [
    expenseReport(d),
    managerReport(d),
    ledgerReport(d),
    dagReport(d),
    dagLedgerReport(d),
    supplierReport(d),
    supplierLedgerReport(d),
  ];
}
