import { z } from "zod";
import { bn } from "./chalan-schema";

export const chalanCashSchema = z.object({
  id: z.uuid(),
  buyerId: z.uuid(),
  amount: z
    .number()
    .finite()
    .min(0, "নগদ ০ বা তার বেশি দিন")
    .max(100000000, "নগদের অঙ্ক বেশি হয়েছে"),
});

export function cashWithCollections(base: number, collections: number) {
  return Math.round((base + collections) * 100) / 100;
}

/** A ম্যানাজার box cannot go below the part that came from another page. */
export const belowAutoMessage = (from: string, amount: number) =>
  `${from} থেকে ৳${bn(amount)} এসেছে, তার কম লেখা যাবে না। কমাতে হলে ${from} পেজে বদলান`;

export const managerCashAdditionSchema = z.object({
  id: z.uuid(),
  date: z.iso.date(),
  amount: z.number().finite().positive("টাকার অঙ্ক দিন").max(100000000),
});

export function sumCashAdditions(additions: Array<{ amount: number }>) {
  return Math.round(additions.reduce((sum, addition) => sum + addition.amount, 0) * 100) / 100;
}
/**
 * A দাগ জমা ticked "নগদ বিক্রি" carries this note: it counts as আজকের নগদ বিক্রি in পুরো দিনের
 * হিসাব instead of পুর্বের জের আদায়.
 */
export const CASH_SALE_NOTE = "নগদ বিক্রি";
export const isCashSale = (note: string | null | undefined) =>
  (note ?? "").trim() === CASH_SALE_NOTE;

/** The day's দাগ জমা (not on a chalan): ticked নগদ বিক্রি ones and the rest (পুর্বের জের আদায়). */
export function splitDagPayments(
  payments: Array<{ buyer_id: string; amount: number; note: string }>,
) {
  const part = (list: typeof payments) => ({
    amount: Math.round(list.reduce((s, p) => s + p.amount, 0) * 100) / 100,
    buyers: new Set(list.map((p) => p.buyer_id)).size,
  });
  return {
    dagCash: part(payments.filter((p) => isCashSale(p.note))),
    dagCollect: part(payments.filter((p) => !isCashSale(p.note))),
  };
}
