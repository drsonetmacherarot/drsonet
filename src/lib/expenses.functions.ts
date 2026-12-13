import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type Client = SupabaseClient<Database>;

/** Loads one month (YYYY-MM) of everything the আয় ব্যয় sheet is built from. */
export async function loadExpenseMonth(supabase: Client, month: string) {
  const [y, m] = month.split("-").map(Number);
  const start = `${month}-01`;
  const end = new Date(Date.UTC(y ?? 2000, m ?? 1, 0)).toISOString().slice(0, 10);
  const [exp, ch, adv, day, salary] = await Promise.all([
    supabase.from("daily_expenses").select("date,field,amount").gte("date", start).lte("date", end),
    supabase
      .from("chalans")
      .select("date,weight,gross,net,commission,tax,labor,association,expenses,extra")
      .eq("deleted", false)
      .gte("date", start)
      .lte("date", end),
    supabase
      .from("advance_entries")
      .select("date,field,amount")
      .gte("date", start)
      .lte("date", end),
    supabase
      .from("advance_day_entries")
      .select("date,field,amount")
      .in("field", ["surplus", "water"])
      .gte("date", start)
      .lte("date", end),
    // ম্যানাজার বেতন: the day's total is the বেতন column.
    supabase.from("salary_entries").select("date,slot,amount").gte("date", start).lte("date", end),
  ]);
  if (exp.error || ch.error || adv.error || day.error || salary.error)
    throw new Error("আয় ব্যয় দেখার অনুমতি নেই অথবা তথ্য পাওয়া যায়নি");
  return {
    manual: exp.data.map((e) => ({ ...e, amount: Number(e.amount) })),
    chalans: ch.data,
    advance: adv.data.map((e) => ({ ...e, amount: Number(e.amount) })),
    dayClosing: day.data.map((e) => ({ ...e, amount: Number(e.amount) })),
    salary: salary.data.map((e) => ({ ...e, amount: Number(e.amount) })),
  };
}

export const getExpenses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(({ context, data }) => loadExpenseMonth(context.supabase, data.month));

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
