import { z } from "zod";

export const chalanCashSchema = z.object({
  id: z.uuid(),
  buyerId: z.uuid(),
  amount: z.number().finite().min(0, "নগদ ০ বা তার বেশি দিন").max(100000000, "নগদের অঙ্ক বেশি হয়েছে"),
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