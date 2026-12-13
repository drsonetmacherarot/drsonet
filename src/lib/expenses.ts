/** Columns of the monthly আয় ব্যয় sheet. "chalan" columns are summed from saved chalans; the rest are typed by hand. */
export const CHALAN_COLUMNS = [
  ["weight", "ওজন (কেজি)"],
  ["gross", "কাচা দাম"],
  ["net", "পাকা দাম"],
  ["commission", "আড়ৎ"],
  ["tax", "খাজনা"],
  ["labor", "কুলি"],
  ["association", "সমিতি"],
  ["expenses", "মোট খরচ"],
] as const;
export const MANUAL_COLUMNS = [
  ["surplus", "উদ্বৃত্ত"],
  ["salary", "বেতন"],
  ["ap", "A.P"],
  ["app", "A.P.P"],
  ["boxys", "বক্সিস"],
  ["breakfast", "নাস্তা"],
  ["van", "ভ্যান"],
  ["link", "লিংক"],
  ["oil", "তেল"],
  ["cb", "C/B"],
  ["donation", "দান"],
  ["extra", "সুট"],
  ["offer", "অফের"],
  ["op", "ও পি"],
  ["rent", "Rent"],
  ["ebill", "E BILL"],
  ["water", "পানি"],
  ["rp", "R.P"],
  ["rpp", "R.P.P"],
  ["ndp", "N.D.P"],
] as const;
/** Columns shown among the manual ones but summed from chalans (সুট is entered on printed chalans). */
export const CHALAN_FED_COLUMNS: ReadonlySet<string> = new Set(["extra"]);
export type ChalanKey = (typeof CHALAN_COLUMNS)[number][0] | "extra";
type ChalanRow = { date: string; extra?: number | string } & Record<(typeof CHALAN_COLUMNS)[number][0], number | string>;

/** Sums chalan figures per date for a month (YYYY-MM). */
export function chalanDaily(chalans: ChalanRow[], month: string) {
  const out = new Map<string, Record<ChalanKey, number>>();
  for (const c of chalans) {
    if (!c.date.startsWith(month)) continue;
    const d = out.get(c.date) ?? {
      weight: 0,
      gross: 0,
      net: 0,
      commission: 0,
      tax: 0,
      labor: 0,
      association: 0,
      expenses: 0,
      extra: 0,
    };
    for (const [k] of CHALAN_COLUMNS) d[k] += Number(c[k]);
    d.extra += Number(c.extra ?? 0);
    out.set(c.date, d);
  }
  return out;
}

export function monthDays(month: string) {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(y ?? 2000, m ?? 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}
