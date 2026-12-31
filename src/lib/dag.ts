import { normalizeDigits } from "./account-schema";

export const normalizeBuyerName = (name: string) =>
  normalizeDigits(name).trim().replace(/\s+/g, " ").toLowerCase();

export type DagEntry = { buyer_id: string; entry_date: string; charge: number; paid: number };
/** A জমা meant for one day's দাগ (buyer_payments.for_date), paid on `date`. */
export type TargetedPayment = {
  buyer_id: string;
  date: string;
  for_date: string | null;
  amount: number;
};
export type DagRow = {
  buyerId: string;
  fresh: number;
  old: Record<string, number>;
  oldSum: number;
  credit: number;
  paidToday: number;
  /** Part of paidToday meant for one older day's দাগ, by that day. */
  paidOld: Record<string, number>;
  total: number;
  remaining: number;
};
const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Earlier payments settle the oldest unpaid date first, except `targeted` ones, which settle their
 * own day (anything over that day's unpaid amount goes to the oldest date like the rest).
 */
export function computeDag(
  buyerIds: string[],
  entries: DagEntry[],
  date: string,
  targeted: TargetedPayment[] = [],
) {
  const rows: DagRow[] = buyerIds.map((buyerId) => {
    const mine = entries
      .filter((entry) => entry.buyer_id === buyerId)
      .sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    const aimed = targeted.filter((p) => p.buyer_id === buyerId && p.for_date);
    const dues: Array<{ date: string; amount: number }> = [];
    let credit = 0;
    for (const entry of mine.filter((e) => e.entry_date < date)) {
      // A negative charge (অফেরতযোগ্য larger than that day's sales) settles older dues like a payment.
      if (entry.charge > 0) dues.push({ date: entry.entry_date, amount: Number(entry.charge) });
      else credit -= Number(entry.charge);
      credit += Number(entry.paid);
      for (const pay of aimed.filter((p) => p.date === entry.entry_date)) {
        const due = dues.find((d) => d.date === pay.for_date);
        const used = Math.min(due?.amount ?? 0, Number(pay.amount));
        if (due) due.amount = round(due.amount - used);
        credit = round(credit - used);
      }
      for (const due of dues) {
        const used = Math.min(due.amount, credit);
        due.amount = round(due.amount - used);
        credit = round(credit - used);
      }
    }
    const today = mine.find((e) => e.entry_date === date);
    const fresh = round(Number(today?.charge ?? 0));
    const paidToday = round(Number(today?.paid ?? 0));
    const paidOld: Record<string, number> = {};
    for (const pay of aimed.filter((p) => p.date === date))
      paidOld[pay.for_date!] = round((paidOld[pay.for_date!] ?? 0) + Number(pay.amount));
    const old: Record<string, number> = {};
    for (const due of dues) if (due.amount > 0) old[due.date] = due.amount;
    const oldSum = round(Object.values(old).reduce((s, v) => s + v, 0));
    const total = round(fresh + oldSum - credit);
    return {
      buyerId,
      fresh,
      old,
      oldSum,
      credit,
      paidToday,
      paidOld,
      total,
      remaining: round(total - paidToday),
    };
  });
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row.old)))].sort();
  return { rows, columns };
}

/** Reflect a new payment in today's দাগ before the saved data returns. */
export function applyPaymentToEntries(
  entries: DagEntry[],
  buyerId: string,
  date: string,
  paid: number,
) {
  let found = false;
  const next = entries.map((entry) => {
    if (entry.buyer_id !== buyerId || entry.entry_date !== date) return entry;
    found = true;
    return { ...entry, paid: round(Number(entry.paid) + paid) };
  });
  if (!found) next.push({ buyer_id: buyerId, entry_date: date, charge: 0, paid });
  return next;
}

function distance(a: string, b: string) {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0] ?? 0;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j] ?? 0;
      prev[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (prev[j - 1] ?? 0) + 1,
        last + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      last = temp;
    }
  }
  return prev[b.length] ?? 0;
}

/** Returns null when the name already exists, else close existing names. */
export function nearBuyerNames(typed: string, names: string[]) {
  const key = normalizeBuyerName(typed);
  if (!key || names.some((name) => normalizeBuyerName(name) === key)) return null;
  return names
    .map((name) => ({ name, d: distance(key, normalizeBuyerName(name)) }))
    .filter((item) => item.d <= 2)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((item) => item.name);
}

export const money = (value: number) => value.toLocaleString("bn-BD", { maximumFractionDigits: 2 });

export const OLD_SLOTS = 6;
export type OldSlot = { from: string; to: string; amount: number } | null;

/**
 * A buyer's unpaid older dates spread over the দাগ page's পুরাতন ১…৬ columns, oldest first.
 * With more than six dates, the sixth column holds the sum of the sixth and every later one.
 */
export function oldSlots(old: Record<string, number>): OldSlot[] {
  const dates = Object.keys(old)
    .filter((d) => (old[d] ?? 0) > 0)
    .sort();
  return Array.from({ length: OLD_SLOTS }, (_, i) => {
    const group = i < OLD_SLOTS - 1 ? dates.slice(i, i + 1) : dates.slice(i);
    if (!group.length) return null;
    return {
      from: group[0]!,
      to: group[group.length - 1]!,
      amount: round(group.reduce((s, d) => s + (old[d] ?? 0), 0)),
    };
  });
}

/** The day's জমা, one row per buyer in the order they first paid, with each payment under it. */
export function paymentsByBuyer<P extends { buyer_id: string; buyer_name: string; amount: number }>(
  payments: P[],
) {
  const rows = new Map<string, { buyerId: string; name: string; total: number; payments: P[] }>();
  for (const p of payments) {
    const row = rows.get(p.buyer_id) ?? {
      buyerId: p.buyer_id,
      name: p.buyer_name,
      total: 0,
      payments: [],
    };
    row.total = round(row.total + p.amount);
    row.payments.push(p);
    rows.set(p.buyer_id, row);
  }
  const list = [...rows.values()];
  return { rows: list, total: round(list.reduce((s, r) => s + r.total, 0)) };
}

/** One buyer day by day (oldest first): that day's দাগ, জমা and what was still owed at its end. */
export function buyerHistory(entries: DagEntry[], buyerId: string) {
  let due = 0;
  return entries
    .filter((e) => e.buyer_id === buyerId && (Number(e.charge) !== 0 || Number(e.paid) !== 0))
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
    .map((e) => {
      due = round(due + Number(e.charge) - Number(e.paid));
      return {
        date: e.entry_date,
        charge: round(Number(e.charge)),
        paid: round(Number(e.paid)),
        due,
      };
    });
}
