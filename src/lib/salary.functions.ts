import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { SALARY_SLOTS } from "@/lib/salary";
import { assertCanView } from "./module-access";

const month = z.string().regex(/^\d{4}-\d{2}$/);
const monthEnd = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y ?? 2000, mo ?? 1, 0)).toISOString().slice(0, 10);
};
const slot = z.number().int().min(1).max(SALARY_SLOTS);

export const getSalary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ month }))
  .handler(async ({ context, data }) => {
    await assertCanView(context.supabase, ["advances"], "বেতন দেখার অনুমতি নেই");
    const from = `${data.month}-01`;
    const to = monthEnd(data.month);
    const [staff, entries, attendance] = await Promise.all([
      context.supabase.from("salary_staff").select("slot,name"),
      context.supabase
        .from("salary_entries")
        .select("date,slot,amount")
        .gte("date", from)
        .lte("date", to),
      context.supabase
        .from("salary_attendance")
        .select("date,present,note")
        .gte("date", from)
        .lte("date", to),
    ]);
    if (staff.error || entries.error || attendance.error)
      throw new Error("বেতন দেখার অনুমতি নেই অথবা তথ্য পাওয়া যায়নি");
    return {
      staff: staff.data,
      entries: entries.data.map((e) => ({ ...e, amount: Number(e.amount) })),
      attendance: attendance.data,
    };
  });

const stamp = (userId: string) => ({ updated_by: userId, updated_at: new Date().toISOString() });

export const saveSalaryName = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      slot,
      name: z
        .string()
        .transform((v) => v.trim().replace(/\s+/g, " "))
        .pipe(z.string().max(100)),
    }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("salary_staff")
      .upsert({ ...data, ...stamp(context.userId) }, { onConflict: "slot" });
    if (error) throw new Error("কর্মচারীর নাম সংরক্ষণ হয়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

export const saveSalaryAmount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ date: z.iso.date(), slot, amount: z.number().finite().min(0).max(100000000) }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("salary_entries")
      .upsert({ ...data, ...stamp(context.userId) }, { onConflict: "date,slot" });
    if (error) throw new Error("বেতন সংরক্ষণ হয়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

export const saveSalaryAttendance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z
      .object({
        date: z.iso.date(),
        // Send present, note, or both; only what is sent is changed.
        present: z.number().int().min(0).max(1000).nullable().optional(),
        note: z
          .string()
          .transform((v) => v.trim())
          .pipe(z.string().max(300))
          .optional(),
      })
      .refine((d) => d.present !== undefined || d.note !== undefined, "কিছু লিখুন"),
  )
  .handler(async ({ context, data }) => {
    const { date, present, note } = data;
    const { error } = await context.supabase.from("salary_attendance").upsert(
      {
        date,
        ...(present === undefined ? {} : { present }),
        ...(note === undefined ? {} : { note }),
        ...stamp(context.userId),
      },
      { onConflict: "date" },
    );
    if (error) throw new Error("অ্যাটেনডেন্স সংরক্ষণ হয়নি অথবা অনুমতি নেই");
    return { ok: true };
  });
