import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ADVANCE_DAY_FIELDS, cleanName, isAdvanceField } from "@/lib/advance";
import type { AdvanceDayField } from "@/lib/advance";
import { managerCashAdditionSchema } from "./chalan-cash";

export const getAdvance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ date: z.iso.date() }))
  .handler(async ({ context, data }) => {
    const [ent, day, cash, additions, additionsTotal, chalans] = await Promise.all([
      context.supabase
        .from("advance_entries")
        .select("supplier,field,amount")
        .eq("date", data.date)
        .order("updated_at"),
      context.supabase.from("advance_day_entries").select("field,amount").eq("date", data.date),
      context.supabase.rpc("chalan_cash_total", { _date: data.date }),
      context.supabase
        .from("advance_cash_additions")
        .select("id,amount,created_at")
        .eq("date", data.date)
        .order("created_at", { ascending: false })
        .limit(20),
      context.supabase.rpc("manager_cash_addition_total", { _date: data.date }),
      context.supabase
        .from("chalans")
        .select("supplier_name,gross,net")
        .eq("date", data.date)
        .eq("deleted", false),
    ]);
    if (ent.error || day.error || cash.error || additions.error || additionsTotal.error)
      throw new Error("অগ্রিম দেখার অনুমতি নেই অথবা তথ্য পাওয়া যায়নি");
    return {
      cashAdditions: additions.data.map((entry) => ({ ...entry, amount: Number(entry.amount) })),
      cashAdditionsTotal: Number(additionsTotal.data),
      chalanCash: Number(cash.data),
      // Users without chalan view permission still get the sheet, just without chalan prices.
      chalans: chalans.error
        ? []
        : chalans.data.map((c) => ({ ...c, gross: Number(c.gross), net: Number(c.net) })),
      manual: ent.data.map((e) => ({ ...e, amount: Number(e.amount) })),
      day: day.data.map((e) => ({ ...e, amount: Number(e.amount) })),
    };
  });

export const saveAdvance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      date: z.iso.date(),
      supplier: z.string().transform(cleanName).pipe(z.string().min(1).max(200)),
      field: z.string().refine(isAdvanceField, "সঠিক ঘর দিন"),
      amount: z.number().finite().min(0).max(100000000),
    }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("advance_entries")
      .upsert(
        { ...data, updated_by: context.userId, updated_at: new Date().toISOString() },
        { onConflict: "date,supplier,field" },
      );
    if (error) throw new Error("সংরক্ষণ করা যায়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

export const saveAdvanceDay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      date: z.iso.date(),
      field: z
        .string()
        .refine(
          (field): field is AdvanceDayField => ADVANCE_DAY_FIELDS.some(([key]) => key === field),
          "সঠিক ঘর দিন",
        ),
      amount: z.number().finite().min(0).max(100000000),
    }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("advance_day_entries")
      .upsert(
        { ...data, updated_by: context.userId, updated_at: new Date().toISOString() },
        { onConflict: "date,field" },
      );
    if (error) throw new Error("দিনের হিসাব সংরক্ষণ করা যায়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

export const addManagerCash = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(managerCashAdditionSchema)
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("advance_cash_additions")
      .upsert(
        { ...data, created_by: context.userId },
        { onConflict: "id", ignoreDuplicates: true },
      );
    if (error) throw new Error("নতুন হাতে ক্যাশ যোগ হয়নি। আবার চেষ্টা করুন");
    return { ok: true };
  });
