import { z } from "zod";
import { normalizeDigits } from "./account-schema";

export const itemSchema = z
  .object({
    buyer: z.string().trim().max(100),
    fish: z.string().trim().min(1, "মাছের নাম দিন").max(100),
    kg: z.number().finite().min(0).max(1000000),
    fraction: z.number().finite().min(0).lt(1, "গ্রাম ঘরে ০ থেকে ১-এর কম ভগ্নাংশ দিন"),
    rate: z.number().finite().positive("দর দিন").max(10000000),
  })
  .refine((row) => row.kg + row.fraction > 0, "ওজন দিন");
export const chalanSchema = z.object({
  id: z.uuid().optional(),
  // Typed on create or edit; null leaves it unnumbered until first print (a printed number is never cleared).
  number: z
    .number()
    .int("চালান নং পূর্ণ সংখ্যা দিন")
    .min(1, "চালান নং ১ বা তার বেশি দিন")
    // No upper limit beyond the database integer column.
    .max(2147483647, "চালান নং অনেক বড়")
    .nullable()
    .optional(),
  date: z.iso.date(),
  supplier_name: z.string().trim().min(1, "বিক্রেতার নাম দিন").max(100),
  address: z.string().trim().max(300),
  phone: z.string().trim().max(30),
  items: z.array(itemSchema).min(1).max(100),
  commission_rate: z.number().finite().min(0, "আড়ৎ ০-১০০% দিন").max(100, "আড়ৎ ০-১০০% দিন"),
  suit: z.number().finite().min(0, "সুট ০ বা তার বেশি দিন").max(100000000).default(0),
  tax_override: z
    .number()
    .finite()
    .min(0, "খাজনা ০ বা তার বেশি দিন")
    .max(100000000)
    .nullable()
    .default(null),
  labor_override: z
    .number()
    .finite()
    .min(0, "কুলি ০ বা তার বেশি দিন")
    .max(100000000)
    .nullable()
    .default(null),
});
export type ChalanInput = z.infer<typeof chalanSchema>;
export type ChalanItem = z.infer<typeof itemSchema>;
export const amount = (value: string) => Number(normalizeDigits(value) || 0);
export function lineAmount(row: Pick<ChalanItem, "kg" | "fraction" | "rate">) {
  const exact = Number(((row.kg + row.fraction) * row.rate).toFixed(8));
  return { exact, total: Math.floor(exact) };
}
/**
 * পাইকারের দর: the arot sells only at multiples of ৳5 (১১৫, ১২০, ১২৫…). A chalan rate between them
 * (it comes from সুট taken off the supplier) goes up to the next ৫ for the buyer: ১১১–১১৪ → ১১৫,
 * ১১৬–১১৯ → ১২০; ১১৫ stays ১১৫. Same rule as public.buyer_rate in the database.
 */
export function buyerRate(rate: number) {
  if (!Number.isFinite(rate) || rate <= 0) return rate;
  return Math.ceil(Number((rate / 5).toFixed(8))) * 5;
}
/** A chalan line as the buyer pays it (দাগ / খতিয়ান): weight × পাইকারের দর. */
export function buyerLineAmount(row: Pick<ChalanItem, "kg" | "fraction" | "rate">) {
  return lineAmount({ ...row, rate: buyerRate(row.rate) });
}
export const ASSOCIATION_FEE = 30;
export const PER_MAUND_FEE = 20;
export const KG_PER_MAUND = 40;
export const DEFAULT_COMMISSION_RATE = 4;
export function chalanTotals(
  data: Pick<ChalanInput, "items" | "commission_rate"> &
    Partial<Pick<ChalanInput, "suit" | "tax_override" | "labor_override">>,
) {
  const weight = Number(data.items.reduce((sum, row) => sum + row.kg + row.fraction, 0).toFixed(8));
  const gross = data.items.reduce((sum, row) => sum + lineAmount(row).total, 0);
  // Round up to the next 10 taka (25 → 30).
  const perMaund =
    Math.ceil(Number(((weight / KG_PER_MAUND) * PER_MAUND_FEE).toFixed(8)) / 10) * 10;
  // আড়ৎ is always a round figure: up to the next 10 taka (231 → 240).
  const commission = Math.ceil(Number(((gross * data.commission_rate) / 100).toFixed(8)) / 10) * 10;
  const suit = data.suit ?? 0;
  const charges = {
    association: ASSOCIATION_FEE,
    tax: data.tax_override ?? perMaund,
    labor: data.labor_override ?? perMaund,
    commission,
    suit,
  };
  const expenses = charges.association + charges.tax + charges.labor + charges.commission + suit;
  return { weight, gross, ...charges, expenses, net: gross - expenses };
}
export const bn = (value: number) => value.toLocaleString("bn-BD", { maximumFractionDigits: 3 });
export function dhakaDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export const maunds = (weight: number) => Number((weight / KG_PER_MAUND).toFixed(3));
/** Whole maunds and the leftover kilograms, e.g. 192.5 kg → { maund: 4, kg: 32.5 }. */
export function maundParts(weight: number) {
  const maund = Math.floor((weight + 1e-9) / KG_PER_MAUND);
  const kg = Number(Math.max(0, weight - maund * KG_PER_MAUND).toFixed(3));
  return { maund, kg };
}
/** "৪ মণ ৩২.৫ কেজি"; the kilogram part is left out when the weight is whole maunds. */
export function maundText(weight: number) {
  const { maund, kg } = maundParts(weight);
  return kg ? `${bn(maund)} মণ ${bn(kg)} কেজি` : `${bn(maund)} মণ`;
}
