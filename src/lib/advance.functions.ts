import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  ADVANCE_DAY_FIELDS,
  cleanName,
  isAdvanceField,
  isNamedAdvanceEntry,
  isNamedAdvanceField,
} from "@/lib/advance";
import type { AdvanceDayField } from "@/lib/advance";
import { managerCashAdditionSchema, splitDagPayments, sumCashAdditions } from "./chalan-cash";
import { assertCanView } from "./module-access";

export const getAdvance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ date: z.iso.date() }))
  .handler(async ({ context, data }) => {
    await assertCanView(context.supabase, ["advances"], "ম্যানাজার পেজ দেখার অনুমতি নেই");
    const [ent, day, cash, additions, additionsTotal, names, salary] = await Promise.all([
      context.supabase
        .from("advance_entries")
        .select("supplier,field,amount,party")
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
      context.supabase.rpc("advance_name_suggestions", { _date: data.date }),
      context.supabase.from("salary_entries").select("amount").eq("date", data.date),
    ]);
    // পুর্বের জের আদায় = that day's দাগ জমা (payments not made on a chalan). Read with the service
    // role: a manager may see the ম্যানাজার page without the দাগ permission.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [dagPayments, dagNonrefundable] = await Promise.all([
      supabaseAdmin
        .from("buyer_payments")
        .select("buyer_id,amount,note")
        .eq("date", data.date)
        .is("chalan_id", null)
        .limit(10000),
      supabaseAdmin
        .from("buyer_nonrefundable")
        .select("amount")
        .eq("date", data.date)
        .gt("amount", 0)
        .limit(10000),
    ]);
    if (dagPayments.error || dagNonrefundable.error) throw new Error("দাগের জমা পাওয়া যায়নি");
    if (
      ent.error ||
      day.error ||
      cash.error ||
      additions.error ||
      additionsTotal.error ||
      salary.error
    )
      throw new Error("অগ্রিম দেখার অনুমতি নেই অথবা তথ্য পাওয়া যায়নি");
    return {
      cashAdditions: additions.data.map((entry) => ({ ...entry, amount: Number(entry.amount) })),
      cashAdditionsTotal: Number(additionsTotal.data),
      chalanCash: Number(cash.data),
      // Ticked নগদ বিক্রি → আজকের নগদ বিক্রি; the rest → পুর্বের জের আদায়.
      ...splitDagPayments(dagPayments.data.map((p) => ({ ...p, amount: Number(p.amount) }))),
      // Typed on the দাগ page; added to the বিবিধ অফেরতযোগ্য.
      dagNonrefundable: {
        amount: sumCashAdditions(dagNonrefundable.data.map((n) => ({ amount: Number(n.amount) }))),
        buyers: dagNonrefundable.data.length,
      },
      // The বেতন section's total for the day; shown in বিবিধ and part of মোট বিবিধ.
      salaryTotal: sumCashAdditions(salary.data.map((e) => ({ amount: Number(e.amount) }))),
      // Supplier names for the অগ্রিম প্রদান / আদায় name boxes, with the advance still outstanding.
      names: names.error
        ? []
        : names.data.map((n) => ({ name: n.name, balance: Number(n.balance) })),
      manual: ent.data.map((e) => ({ ...e, amount: Number(e.amount) })),
      day: day.data.map((e) => ({ ...e, amount: Number(e.amount) })),
    };
  });

export const saveAdvance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({
        date: z.iso.date(),
        supplier: z.string().transform(cleanName).pipe(z.string().min(1).max(200)),
        field: z.string().refine(isAdvanceField, "সঠিক ঘর দিন"),
        // Send amount, party (name), or both; only what is sent is changed.
        amount: z.number().finite().min(0).max(100000000).optional(),
        party: z
          .string()
          .transform(cleanName)
          .pipe(z.string().max(200))
          .transform((v) => v || null)
          .nullable()
          .optional(),
      })
      .refine((d) => d.amount !== undefined || d.party !== undefined, "কিছু লিখুন")
      .refine(
        (d) => d.party === undefined || isNamedAdvanceField(d.field),
        "এই ঘরে নাম রাখা যায় না",
      )
      .refine(
        (d) => !isNamedAdvanceEntry(d.field) || (Boolean(d.party) && (d.amount ?? 0) > 0),
        "টাকা ও সাপ্লাইয়ারের নাম দুটোই লিখুন",
      ),
  )
  .handler(async ({ context, data }) => {
    const { amount, party, ...key } = data;
    const { error } = await context.supabase.from("advance_entries").upsert(
      {
        ...key,
        ...(amount === undefined ? {} : { amount }),
        ...(party === undefined ? {} : { party }),
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "date,supplier,field" },
    );
    if (error) throw new Error("সংরক্ষণ করা যায়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

/** Removes an অগ্রিম প্রদান / আদায় line from the ম্যানাজার sheet (amount 0: gone from the sheet and the অগ্রিম খাতা). */
export const removeAdvanceLine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      date: z.iso.date(),
      supplier: z.string().transform(cleanName).pipe(z.string().min(1).max(200)),
      field: z.string().refine(isNamedAdvanceEntry, "সঠিক ঘর দিন"),
    }),
  )
  .handler(async ({ context, data }) => {
    const { data: updated, error } = await context.supabase
      .from("advance_entries")
      .update({ amount: 0, updated_by: context.userId, updated_at: new Date().toISOString() })
      .eq("date", data.date)
      .eq("supplier", data.supplier)
      .eq("field", data.field)
      .select("id");
    if (error || !updated?.length) throw new Error("মুছে ফেলা যায়নি অথবা অনুমতি নেই");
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

export const getAdvanceLedger = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({ from: z.iso.date(), to: z.iso.date() })
      .refine((d) => d.from <= d.to, "শুরুর তারিখ শেষের তারিখের আগে দিন"),
  )
  .handler(async ({ context, data }) => {
    await assertCanView(context.supabase, ["advances"], "অগ্রিম খাতা দেখার অনুমতি নেই");
    const { data: rows, error } = await context.supabase.rpc("advance_ledger", {
      _from: data.from,
      _to: data.to,
    });
    if (error) throw new Error("অগ্রিম খাতা দেখার অনুমতি নেই অথবা তথ্য পাওয়া যায়নি");
    return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
  });

/** অগ্রিম খাতা: fix a wrong অগ্রিম প্রদান / আদায় line (amount and supplier name). */
export const updateAdvanceLedgerEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.uuid(),
      amount: z.number().finite().positive("টাকার পরিমাণ শূন্যের বেশি দিন").max(100000000),
      party: z
        .string()
        .transform(cleanName)
        .pipe(z.string().min(1, "সাপ্লাইয়ারের নাম লিখুন").max(200)),
    }),
  )
  .handler(async ({ context, data }) => {
    const { data: found, error: readError } = await context.supabase
      .from("advance_entries")
      .select("field")
      .eq("id", data.id)
      .maybeSingle();
    if (readError || !found || !isNamedAdvanceField(found.field))
      throw new Error("লেনদেনটি পাওয়া যায়নি");
    const { data: updated, error } = await context.supabase
      .from("advance_entries")
      .update({
        amount: data.amount,
        party: data.party,
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .select("id");
    if (error || !updated?.length) throw new Error("এডিট সংরক্ষণ হয়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

const EDIT_SECTIONS = {
  "বিক্রেতাদের হিসাব": "advance_entries",
  "পুরো দিনের হিসাব": "advance_day_entries",
  বেতন: "salary_entries",
} as const;
export type EditSection = keyof typeof EDIT_SECTIONS;

/** কার্যক্রম line for a ম্যানাজার section's "এডিট" / "সংরক্ষণ" press. */
export const logSectionEdit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      section: z.enum(Object.keys(EDIT_SECTIONS) as [EditSection, ...EditSection[]]),
      // The day shown, or the বেতন month.
      period: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
      step: z.enum(["edit", "save"]),
      changes: z.number().int().min(0).max(100000),
    }),
  )
  .handler(async ({ context, data }) => {
    await assertCanView(context.supabase, ["advances"], "ম্যানাজার পেজ দেখার অনুমতি নেই");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const changed =
      data.changes > 0 ? `${data.changes}টি ঘর বদলানো হয়েছে` : "কোনো ঘর বদলানো হয়নি";
    const { error } = await supabaseAdmin.from("activity_log").insert({
      user_id: context.userId,
      action: `${data.section} ${data.step === "edit" ? "এডিট শুরু" : "সংরক্ষণ"}`,
      table_name: EDIT_SECTIONS[data.section],
      details: data.step === "edit" ? data.period : `${data.period} — ${changed}`,
    });
    if (error) throw new Error("কার্যক্রমে লেখা যায়নি");
    return { ok: true };
  });
