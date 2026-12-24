import { ADVANCE_DAY_FIELDS, ADVANCE_MISC_FIELDS, ADVANCE_NAMED_FIELDS } from "./advance";
import { MANUAL_COLUMNS } from "./expenses";

/**
 * One-way copy of the business tables to the owner's Google Sheet (see /api/sheet-sync and
 * google-sheet/sync.gs). Each table becomes one tab; the first column is the row key.
 */
type RowField =
  | "id"
  | "number"
  | "date"
  | "supplier_name"
  | "address"
  | "phone"
  | "items"
  | "weight"
  | "gross"
  | "commission"
  | "tax"
  | "labor"
  | "association"
  | "extra"
  | "expenses"
  | "net"
  | "deleted"
  | "updated_at"
  | "created_at"
  | "name"
  | "active"
  | "buyer_id"
  | "amount"
  | "note"
  | "field"
  | "party"
  | "slot"
  | "present";
export type Row = Partial<Record<RowField, unknown>> & Record<string, unknown>;
export type Lookups = { buyers: Map<string, string>; staff: Map<number, string> };
type Column = [header: string, value: (row: Row, lookups: Lookups) => unknown];
export type SheetTable = { table: string; title: string; key: string; columns: Column[] };

const FIELD_LABELS = new Map<string, string>([
  ...ADVANCE_NAMED_FIELDS,
  ...ADVANCE_MISC_FIELDS,
  ...ADVANCE_DAY_FIELDS,
  ...MANUAL_COLUMNS,
]);
/** "advance_paid:<id>" → অগ্রিম প্রদান, "boxys:<id>" → বক্সিস. */
export const fieldLabel = (field: unknown) => {
  const key = String(field ?? "");
  return FIELD_LABELS.get(key.split(":")[0] ?? "") ?? key;
};

const num = (v: unknown) => (v === null || v === undefined || v === "" ? "" : Number(v));
const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const time = (v: unknown) =>
  v ? new Date(String(v)).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) : "";

type Item = { buyer?: string; fish?: string; kg?: number; fraction?: number; rate?: number };
/** "রুই — করিম: 41.5 কেজি × 320; …" */
export function itemsText(items: unknown) {
  if (!Array.isArray(items)) return "";
  return (items as Item[])
    .map((i) => {
      const kg = Math.round((Number(i.kg ?? 0) + Number(i.fraction ?? 0)) * 1000) / 1000;
      return `${i.fish ?? ""}${i.buyer ? ` — ${i.buyer}` : ""}: ${kg} কেজি × ${i.rate ?? ""}`;
    })
    .join("; ");
}

const buyer = (r: Row, l: Lookups) => l.buyers.get(text(r.buyer_id)) ?? text(r.buyer_id);
const staff = (r: Row, l: Lookups) => l.staff.get(Number(r.slot)) || `কর্মচারী ${text(r.slot)}`;

export const SHEET_TABLES: SheetTable[] = [
  {
    table: "chalans",
    title: "ডাটা - চালান",
    key: "id",
    columns: [
      ["চালান নং", (r) => num(r.number)],
      ["তারিখ", (r) => text(r.date)],
      ["বিক্রেতা", (r) => text(r.supplier_name)],
      ["ঠিকানা", (r) => text(r.address)],
      ["ফোন", (r) => text(r.phone)],
      ["মাছ — পাইকার: ওজন × দর", (r) => itemsText(r.items)],
      ["ওজন (কেজি)", (r) => num(r.weight)],
      ["কাচা দাম", (r) => num(r.gross)],
      ["আড়ৎ", (r) => num(r.commission)],
      ["খাজনা", (r) => num(r.tax)],
      ["কুলি", (r) => num(r.labor)],
      ["সমিতি", (r) => num(r.association)],
      ["সুট", (r) => num(r.extra)],
      ["মোট খরচ", (r) => num(r.expenses)],
      ["পাকা দাম", (r) => num(r.net)],
      ["মুছে ফেলা", (r) => (r.deleted ? "হ্যাঁ" : "")],
      ["শেষ পরিবর্তন", (r) => time(r.updated_at)],
    ],
  },
  {
    table: "buyers",
    title: "ডাটা - পাইকার",
    key: "id",
    columns: [
      ["নাম", (r) => text(r.name)],
      ["ঠিকানা", (r) => text(r.address)],
      ["ফোন", (r) => text(r.phone)],
      ["সক্রিয়", (r) => (r.active === false ? "না" : "হ্যাঁ")],
    ],
  },
  {
    table: "buyer_payments",
    title: "ডাটা - জমা",
    key: "id",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["পাইকার", buyer],
      ["টাকা", (r) => num(r.amount)],
      ["নোট", (r) => text(r.note)],
      ["সময়", (r) => time(r.created_at)],
    ],
  },
  {
    table: "buyer_nonrefundable",
    title: "ডাটা - দাগ অফেরতযোগ্য",
    key: "id",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["পাইকার", buyer],
      ["টাকা", (r) => num(r.amount)],
    ],
  },
  {
    table: "buyer_old_dues",
    title: "ডাটা - পুরাতন দাগ (হাতে লেখা)",
    key: "id",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["পাইকার", buyer],
      ["টাকা", (r) => num(r.amount)],
      ["নোট", (r) => text(r.note)],
      ["সময়", (r) => time(r.created_at)],
    ],
  },
  {
    table: "buyer_dag_edits",
    title: "ডাটা - দাগ এডিট",
    key: "id",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["পাইকার", buyer],
      ["কম/বেশি টাকা", (r) => num(r.amount)],
      ["সময়", (r) => time(r.updated_at)],
    ],
  },
  {
    table: "advance_entries",
    title: "ডাটা - বিক্রেতাদের হিসাব",
    key: "id",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["ঘর", (r) => fieldLabel(r.field)],
      ["নাম", (r) => text(r.party)],
      ["টাকা", (r) => num(r.amount)],
    ],
  },
  {
    table: "advance_day_entries",
    title: "ডাটা - পুরো দিনের হিসাব",
    key: "id",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["ঘর", (r) => fieldLabel(r.field)],
      ["টাকা", (r) => num(r.amount)],
    ],
  },
  {
    table: "advance_cash_additions",
    title: "ডাটা - নতুন হাতে ক্যাশ",
    key: "id",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["টাকা", (r) => num(r.amount)],
      ["সময়", (r) => time(r.created_at)],
    ],
  },
  {
    table: "daily_expenses",
    title: "ডাটা - আয় ব্যয়",
    key: "id",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["ঘর", (r) => fieldLabel(r.field)],
      ["টাকা", (r) => num(r.amount)],
    ],
  },
  {
    table: "salary_staff",
    title: "ডাটা - কর্মচারী",
    key: "slot",
    columns: [
      ["ক্রম", (r) => num(r.slot)],
      ["নাম", (r) => text(r.name)],
    ],
  },
  {
    table: "salary_entries",
    title: "ডাটা - বেতন",
    key: "id",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["কর্মচারী", staff],
      ["টাকা", (r) => num(r.amount)],
    ],
  },
  {
    table: "salary_attendance",
    title: "ডাটা - অ্যাটেনডেন্স",
    key: "date",
    columns: [
      ["তারিখ", (r) => text(r.date)],
      ["উপস্থিত", (r) => num(r.present)],
      ["নোট", (r) => text(r.note)],
    ],
  },
];

export const ARCHIVE_TITLE = "কার্যক্রম আর্কাইভ";
export const ARCHIVE_HEADERS = ["সময়", "ব্যবহারকারী", "কার্যক্রম", "বিবরণ"];
/** কার্যক্রম older than this many days moves to the sheet (after the sheet confirms it). */
export const ARCHIVE_AFTER_DAYS = 30;

export const sheetRow = (def: SheetTable, row: Row, lookups: Lookups) => [
  text(row[def.key]),
  ...def.columns.map(([, value]) => value(row, lookups)),
];

/** Compares the sync token without leaking where it differs. */
export function sameToken(given: string, expected: string) {
  if (!expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
