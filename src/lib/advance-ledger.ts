import { normalizeBuyerName } from "./dag";

/** One অগ্রিম প্রদান / অগ্রিম আদায় line from the ম্যানাজার sheet. */
export type LedgerEntry = {
  id: string;
  date: string;
  field: string;
  name: string;
  address: string;
  amount: number;
};

const round = (n: number) => Math.round(n * 100) / 100;

/** Splits the ledger into প্রদান and আদায় lists (optionally only names matching search) with totals. */
export function splitLedger(entries: LedgerEntry[], search = "") {
  const q = normalizeBuyerName(search);
  const shown = q ? entries.filter((e) => normalizeBuyerName(e.name).includes(q)) : entries;
  const paid = shown.filter((e) => e.field.split(":")[0] === "advance_paid");
  const collected = shown.filter((e) => e.field.split(":")[0] === "advance_collect");
  const sum = (list: LedgerEntry[]) => round(list.reduce((s, e) => s + e.amount, 0));
  const paidTotal = sum(paid);
  const collectedTotal = sum(collected);
  return { paid, collected, paidTotal, collectedTotal, balance: round(paidTotal - collectedTotal) };
}

/** First day of the month of an ISO date. */
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
