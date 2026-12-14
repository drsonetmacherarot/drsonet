import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { yearSummary } from "@/lib/expense-dashboard";
import { assertCanView } from "./module-access";

type Client = SupabaseClient<Database>;

const PAGE = 1000;

/** Reads every row of a query, a page at a time (PostgREST returns at most 1000 rows per request). */
export async function fetchAll<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error || !data) throw new Error("আয় ব্যয় দেখার অনুমতি নেই অথবা তথ্য পাওয়া যায়নি");
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** Loads everything the আয় ব্যয় sheet is built from, for dates start..end (inclusive). */
export async function loadExpenseRange(supabase: Client, start: string, end: string) {
  const [exp, ch, adv, day, salary, nonrefundable] = await Promise.all([
    fetchAll((a, b) =>
      supabase
        .from("daily_expenses")
        .select("date,field,amount")
        .gte("date", start)
        .lte("date", end)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("chalans")
        .select("date,weight,gross,net,commission,tax,labor,association,expenses,extra")
        .eq("deleted", false)
        .gte("date", start)
        .lte("date", end)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("advance_entries")
        .select("date,field,amount")
        .gte("date", start)
        .lte("date", end)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) =>
      supabase
        .from("advance_day_entries")
        .select("date,field,amount")
        .in("field", ["surplus", "water"])
        .gte("date", start)
        .lte("date", end)
        .order("id")
        .range(a, b),
    ),
    // ম্যানাজার বেতন: the day's total is the বেতন column.
    fetchAll((a, b) =>
      supabase
        .from("salary_entries")
        .select("date,slot,amount")
        .gte("date", start)
        .lte("date", end)
        .order("id")
        .range(a, b),
    ),
    // দাগ অফেরতযোগ্য: added to অফের alongside the ম্যানাজার অফেরতযোগ্য.
    fetchAll((a, b) =>
      supabase
        .from("buyer_nonrefundable")
        .select("date,amount")
        .gte("date", start)
        .lte("date", end)
        .order("id")
        .range(a, b),
    ),
  ]);
  return {
    manual: exp.map((e) => ({ ...e, amount: Number(e.amount) })),
    chalans: ch,
    advance: [
      ...adv.map((e) => ({ ...e, amount: Number(e.amount) })),
      ...nonrefundable.map((e) => ({
        date: e.date,
        field: "nonrefundable",
        amount: Number(e.amount),
      })),
    ],
    dayClosing: day.map((e) => ({ ...e, amount: Number(e.amount) })),
    salary: salary.map((e) => ({ ...e, amount: Number(e.amount) })),
  };
}

const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);

/** Loads one month (YYYY-MM) of the আয় ব্যয় sheet. */
export function loadExpenseMonth(supabase: Client, month: string) {
  const [y, m] = month.split("-").map(Number);
  return loadExpenseRange(supabase, `${month}-01`, lastDay(y ?? 2000, m ?? 1));
}

/** আয় ব্যয় dashboard: the whole year's summary and each month's. */
export const getExpenseYear = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ year: z.number().int().min(2000).max(2100) }))
  .handler(async ({ context, data }) => {
    await assertCanView(context.supabase, ["expenses"], "আয় ব্যয় দেখার অনুমতি নেই");
    const rows = await loadExpenseRange(
      context.supabase,
      `${data.year}-01-01`,
      lastDay(data.year, 12),
    );
    return yearSummary(rows, data.year);
  });

export const getExpenses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(async ({ context, data }) => {
    await assertCanView(context.supabase, ["expenses"], "আয় ব্যয় দেখার অনুমতি নেই");
    return loadExpenseMonth(context.supabase, data.month);
  });

export const saveExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      date: z.iso.date(),
      field: z.string().min(1).max(30),
      amount: z.number().finite().min(0).max(100000000),
    }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("daily_expenses")
      .upsert(
        { ...data, updated_by: context.userId, updated_at: new Date().toISOString() },
        { onConflict: "date,field" },
      );
    if (error) throw new Error("সংরক্ষণ করা যায়নি অথবা অনুমতি নেই");
    return { ok: true };
  });
