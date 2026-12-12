/** অগ্রিম sheet: per supplier per day, every amount typed by hand (no chalan data). */
export const ADVANCE_FIELDS = [
  ["gross", "কাঁচা দাম"], ["net", "পাকা দাম"],
  ["advance_paid", "অগ্রিম প্রদান"], ["misc", "বিবিধ"], ["cash_today", "আজকের নগদ"],
  ["old_collect", "পুর্বের জের আদায়"], ["advance_collect", "অগ্রিম আদায়"], ["op", "O/P"], ["av", "A/V"],
] as const;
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

export function calculateAdvanceDay(values: AdvanceDayValues, chalanCash = 0) {
  const cashSales = round(values.cash_sales + chalanCash);
  const collections = round(values.opening_cash + cashSales + values.old_collect);
  const withAdvance = round(collections + values.advance_collect);
  const afterDebt = round(withAdvance - values.debt_payment);
  const cashBeforeExtras = round(afterDebt - values.purchase - values.misc);
  const cashInHand = round(cashBeforeExtras + values.extra_1 + values.extra_2 + values.surplus + values.water);
  return { cashSales, collections, withAdvance, afterDebt, cashBeforeExtras, cashInHand, grandTotal: round(cashInHand + values.total_due) };
}

export function parseAdvanceAmount(raw: string) {
  const normalized = raw.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit))).replace(/,/g, "").trim();
  const value = normalized === "" ? 0 : Number(normalized);
  return Number.isFinite(value) && value >= 0 && value <= 100000000 ? value : null;
}
