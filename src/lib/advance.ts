import { normalizeBuyerName } from "./dag";

/** বিক্রেতার অগ্রিম sheet: one row per supplier per day (from that day's chalans); the rest is typed. */
export const ADVANCE_PAID_FIELD = ["advance_paid", "অগ্রিম প্রদান"] as const;
/** বিবিধ sub-columns. বক্সিস is repeatable: each addition is its own entry "boxys:<id>". */
export const ADVANCE_MISC_FIELDS = [
  ["boxys", "বক্সিস"],
  ["breakfast", "নাস্তা"],
  ["association", "সমিতি"],
  ["tax", "খাজনা"],
  ["cashback", "ক্যাশব্যাক"],
  ["grameen", "গ্রামীণ"],
  ["link", "লিংক"],
  ["oil", "তেল"],
  ["donation", "দান"],
  ["nonrefundable", "অফেরতযোগ্য"],
  ["rent", "Rent"],
  ["ebill", "E-BILL"],
] as const;
/**
 * অগ্রিম আদায় sits next to অগ্রিম প্রদান. Both are added one at a time with the ইনপুট button, each as
 * its own entry "advance_paid:<id>" / "advance_collect:<id>" carrying the supplier's name (party).
 * The older single "advance_paid" / "advance_collect" entries stay valid.
 */
export const ADVANCE_COLLECT_FIELD = ["advance_collect", "অগ্রিম আদায়"] as const;
export const ADVANCE_NAMED_FIELDS = [ADVANCE_PAID_FIELD, ADVANCE_COLLECT_FIELD] as const;
export type NamedAdvanceBase = (typeof ADVANCE_NAMED_FIELDS)[number][0];
const NAMED_ENTRY_PATTERN = /^(advance_paid|advance_collect):[a-z0-9]{6,16}$/;
/** An entry added with the ইনপুট button (name required). */
export const isNamedAdvanceEntry = (field: string) => NAMED_ENTRY_PATTERN.test(field);
/** "advance_paid" for both the old single field and its ইনপুট entries; null for other fields. */
export const namedAdvanceBase = (field: string): NamedAdvanceBase | null => {
  const base = field.split(":")[0];
  return (base === ADVANCE_PAID_FIELD[0] || base === ADVANCE_COLLECT_FIELD[0]) &&
    (field === base || isNamedAdvanceEntry(field))
    ? base
    : null;
};
export const isNamedAdvanceField = (field: string) => namedAdvanceBase(field) !== null;
const SINGLE_FIELDS: ReadonlySet<string> = new Set([
  ADVANCE_PAID_FIELD[0],
  ADVANCE_COLLECT_FIELD[0],
  ...ADVANCE_MISC_FIELDS.filter(([k]) => k !== "boxys").map(([k]) => k),
]);
const BOXYS_PATTERN = /^boxys:[a-z0-9]{6,16}$/;
export const isBoxysField = (field: string) => BOXYS_PATTERN.test(field);
export const isAdvanceField = (field: string) =>
  SINGLE_FIELDS.has(field) || isBoxysField(field) || isNamedAdvanceEntry(field);
/** Sortable key for a new repeatable entry (time first, so entries keep the order they were added). */
export const newEntryField = (prefix: string, now = Date.now(), rand = Math.random()) =>
  `${prefix}:${now.toString(36).padStart(9, "0")}${Math.floor(rand * 1296)
    .toString(36)
    .padStart(2, "0")}`;
export const newBoxysField = (now = Date.now(), rand = Math.random()) =>
  newEntryField("boxys", now, rand);

type SheetChalan = { supplier_name: string; gross: number | string; net: number | string };
type SheetEntry = { supplier: string; field: string; amount: number; party?: string | null };
export type SupplierRow = {
  supplier: string;
  gross: number;
  net: number;
  values: Record<string, number>;
  /** অগ্রিম প্রদান / অগ্রিম আদায় lines added that day, in the order they were added. */
  advances: Record<NamedAdvanceBase, Array<{ field: string; amount: number; party: string }>>;
  boxys: Array<{ field: string; amount: number }>;
  miscTotal: number;
};

/** Builds the day's supplier rows: every supplier with a chalan that day, plus any supplier that already has typed entries. */
export function buildSupplierRows(chalans: SheetChalan[], entries: SheetEntry[]): SupplierRow[] {
  const rows = new Map<string, SupplierRow>();
  const row = (name: string) => {
    const key = normalizeBuyerName(name);
    let r = rows.get(key);
    if (!r) {
      r = {
        supplier: cleanName(name),
        gross: 0,
        net: 0,
        values: {},
        advances: { advance_paid: [], advance_collect: [] },
        boxys: [],
        miscTotal: 0,
      };
      rows.set(key, r);
    }
    return r;
  };
  for (const c of chalans) {
    const r = row(c.supplier_name);
    r.gross += Number(c.gross);
    r.net += Number(c.net);
  }
  for (const e of entries) {
    if (!isAdvanceField(e.field)) continue;
    const r = row(e.supplier);
    const base = namedAdvanceBase(e.field);
    if (isBoxysField(e.field)) {
      if (e.amount > 0) r.boxys.push({ field: e.field, amount: e.amount });
    } else if (base) {
      r.values[base] = (r.values[base] ?? 0) + e.amount;
      if (e.amount > 0)
        r.advances[base].push({ field: e.field, amount: e.amount, party: e.party || r.supplier });
    } else r.values[e.field] = (r.values[e.field] ?? 0) + e.amount;
  }
  for (const r of rows.values()) {
    r.boxys.sort((a, b) => a.field.localeCompare(b.field));
    for (const list of Object.values(r.advances))
      list.sort((a, b) => a.field.localeCompare(b.field));
    r.miscTotal = round(
      r.boxys.reduce((s, b) => s + b.amount, 0) +
        ADVANCE_MISC_FIELDS.reduce((s, [k]) => s + (k === "boxys" ? 0 : (r.values[k] ?? 0)), 0),
    );
  }
  return [...rows.values()].sort((a, b) => a.supplier.localeCompare(b.supplier, "bn"));
}

/** বিক্রেতাদের হিসাব is one row per day; every entry is stored under this supplier key. */
export const DAY_SHEET_SUPPLIER = "দৈনিক";

/** The day's single row: all of that day's entries together. */
export function buildDaySheetRow(entries: SheetEntry[]): SupplierRow {
  return buildSupplierRows(
    [{ supplier_name: DAY_SHEET_SUPPLIER, gross: 0, net: 0 }],
    entries.map((e) => ({ ...e, supplier: DAY_SHEET_SUPPLIER })),
  )[0]!;
}

/** Column totals for the sheet's মোট row. */
export function supplierSheetTotals(rows: SupplierRow[]) {
  const sum = (pick: (r: SupplierRow) => number) => round(rows.reduce((s, r) => s + pick(r), 0));
  const fields: Record<string, number> = {};
  for (const [k] of [...ADVANCE_NAMED_FIELDS, ...ADVANCE_MISC_FIELDS])
    fields[k] =
      k === "boxys"
        ? sum((r) => r.boxys.reduce((s, b) => s + b.amount, 0))
        : sum((r) => r.values[k] ?? 0);
  return {
    gross: sum((r) => r.gross),
    net: sum((r) => r.net),
    misc: sum((r) => r.miscTotal),
    fields,
  };
}

export const cleanName = (name: string) => name.trim().replace(/\s+/g, " ");

export const ADVANCE_DAY_FIELDS = [
  ["opening_cash", "আজকের হাতে ক্যাস"],
  ["cash_sales", "আজকের নগদ বিক্রি"],
  ["old_collect", "পুর্বের জের আদায়"],
  ["advance_collect", "অগ্রিম আদায়"],
  ["debt_payment", "ধার পরিশোধ"],
  ["purchase", "আজকের ক্রয় মূল্য"],
  ["misc", "আজকের বিবিধ"],
  ["extra_1", "হাতে ক্যাশের অতিরিক্ত ১"],
  ["extra_2", "হাতে ক্যাশের অতিরিক্ত ২"],
  ["surplus", "উদ্বৃত্ত"],
  ["water", "পানি"],
  ["total_due", "মোট বাকি"],
] as const;

export type AdvanceDayField = (typeof ADVANCE_DAY_FIELDS)[number][0];
export type AdvanceDayValues = Record<AdvanceDayField, number>;
const round = (value: number) => Math.round(value * 100) / 100;

/** `advancePaid` (the day's বিক্রেতাদের হিসাব অগ্রিম প্রদান) comes off the first মোট. */
export function calculateAdvanceDay(values: AdvanceDayValues, chalanCash = 0, advancePaid = 0) {
  const cashSales = round(values.cash_sales + chalanCash);
  const collections = round(values.opening_cash + cashSales + values.old_collect - advancePaid);
  const withAdvance = round(collections + values.advance_collect);
  const afterDebt = round(withAdvance - values.debt_payment);
  const cashBeforeExtras = round(afterDebt - values.purchase - values.misc);
  const cashInHand = round(
    cashBeforeExtras + values.extra_1 + values.extra_2 + values.surplus + values.water,
  );
  return {
    cashSales,
    collections,
    withAdvance,
    afterDebt,
    cashBeforeExtras,
    cashInHand,
    grandTotal: round(cashInHand + values.total_due),
  };
}

export function parseAdvanceAmount(raw: string) {
  const normalized = raw
    .replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)))
    .replace(/,/g, "")
    .trim();
  const value = normalized === "" ? 0 : Number(normalized);
  return Number.isFinite(value) && value >= 0 && value <= 100000000 ? value : null;
}
