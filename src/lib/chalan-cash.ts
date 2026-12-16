import { z } from "zod";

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

export const managerCashAdditionSchema = z.object({
  id: z.uuid(),
  date: z.iso.date(),
  amount: z.number().finite().positive("টাকার অঙ্ক দিন").max(100000000),
});

export function sumCashAdditions(additions: Array<{ amount: number }>) {
  return Math.round(additions.reduce((sum, addition) => sum + addition.amount, 0) * 100) / 100;
}
type DayCharge = { buyer_id: string; charge: number };
type DayPayment = { buyer_id: string; amount: number; chalan_id: string | null };
const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * Splits one day's দাগ জমা (payments not made on a chalan) for পুরো দিনের হিসাব: a buyer who took
 * fish that day and pays that day pays for it in cash, so the payment up to that day's unpaid
 * মাছের দাম (after what was paid on the chalan) is আজকের নগদ বিক্রি; the rest — and every payment
 * of a buyer who took no fish that day — is পুর্বের জের আদায়.
 */
export function splitDagPayments(charges: DayCharge[], payments: DayPayment[]) {
  const buyers = new Map<string, { charge: number; onChalan: number; dag: number }>();
  const of = (id: string) => {
    let b = buyers.get(id);
    if (!b) buyers.set(id, (b = { charge: 0, onChalan: 0, dag: 0 }));
    return b;
  };
  for (const c of charges) of(c.buyer_id).charge += c.charge;
  for (const p of payments) {
    if (p.chalan_id === null) of(p.buyer_id).dag += p.amount;
    else of(p.buyer_id).onChalan += p.amount;
  }
  const cash = { amount: 0, buyers: 0 };
  const old = { amount: 0, buyers: 0 };
  for (const b of buyers.values()) {
    if (b.dag <= 0) continue;
    const toCash = Math.min(b.dag, Math.max(0, b.charge - b.onChalan));
    if (toCash > 0) {
      cash.amount += toCash;
      cash.buyers += 1;
    }
    if (b.dag - toCash > 0) {
      old.amount += b.dag - toCash;
      old.buyers += 1;
    }
  }
  return {
    dagCash: { amount: cents(cash.amount), buyers: cash.buyers },
    dagCollect: { amount: cents(old.amount), buyers: old.buyers },
  };
}
