import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const dateInput = z.object({ date: z.iso.date() });

export const getDag = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(dateInput)
  .handler(async ({ context, data }) => {
    const [buyers, entries, payments, nonrefundable] = await Promise.all([
      context.supabase
        .from("buyers")
        .select("id,name,address,phone,active")
        .is("hidden_at", null)
        .order("name"),
      context.supabase.rpc("dag_entries", { _until: data.date }),
      context.supabase
        .from("buyer_payments")
        .select("id,buyer_id,amount,note,created_at")
        .eq("date", data.date)
        .order("created_at"),
      context.supabase.from("buyer_nonrefundable").select("buyer_id,amount").eq("date", data.date),
    ]);
    if (buyers.error || entries.error || payments.error || nonrefundable.error)
      throw new Error("দাগ দেখার অনুমতি নেই অথবা তথ্য পাওয়া যায়নি");
    return {
      buyers: buyers.data,
      entries: entries.data.map((e) => ({ ...e, charge: Number(e.charge), paid: Number(e.paid) })),
      payments: payments.data.map((p) => ({ ...p, amount: Number(p.amount) })),
      /** অফেরতযোগ্য per buyer for this date (already subtracted from নতুন by dag_entries; also আয় ব্যয় অফের). */
      nonrefundable: Object.fromEntries(
        nonrefundable.data.map((n) => [n.buyer_id, Number(n.amount)]),
      ) as Record<string, number>,
    };
  });

/** Sets a buyer's অফেরতযোগ্য for a day (0 clears it). Subtracted from that day's নতুন (the buyer's dues) and fed to আয় ব্যয় অফের. */
export const saveNonrefundable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      buyerId: z.uuid(),
      date: z.iso.date(),
      amount: z.number().finite().min(0, "টাকার অঙ্ক দিন").max(100000000),
    }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("buyer_nonrefundable").upsert(
      {
        buyer_id: data.buyerId,
        date: data.date,
        amount: data.amount,
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "date,buyer_id" },
    );
    if (error) throw new Error("অফেরতযোগ্য সংরক্ষণ করা যায়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

export const getDagLines = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ buyerId: z.uuid(), from: z.iso.date(), to: z.iso.date() }))
  .handler(async ({ context, data }) => {
    const { data: lines, error } = await context.supabase.rpc("dag_lines", {
      _buyer: data.buyerId,
      _from: data.from,
      _to: data.to,
    });
    if (error) throw new Error("চালানের সারি পাওয়া যায়নি");
    return lines.map((l) => ({
      ...l,
      weight: Number(l.weight),
      rate: Number(l.rate),
      exact: Number(l.exact),
    }));
  });

export const addPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      buyerId: z.uuid(),
      date: z.iso.date(),
      amount: z.number().finite().positive("টাকার অঙ্ক দিন").max(100000000),
      note: z.string().trim().max(200),
    }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("buyer_payments").insert({
      buyer_id: data.buyerId,
      date: data.date,
      amount: data.amount,
      note: data.note,
      created_by: context.userId,
    });
    if (error) throw new Error("জমা যোগ করা যায়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

export const updatePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.uuid(),
      date: z.iso.date(),
      amount: z.number().finite().positive("টাকার অঙ্ক দিন").max(100000000),
      note: z.string().trim().max(200),
    }),
  )
  .handler(async ({ context, data }) => {
    const result = await context.supabase
      .from("buyer_payments")
      .update({ date: data.date, amount: data.amount, note: data.note })
      .eq("id", data.id)
      .select("id");
    if (result.error || !result.data.length)
      throw new Error("জমা সংশোধন করা যায়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

export const deletePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase
      .from("buyer_payments")
      .delete()
      .eq("id", data.id)
      .select("id");
    if (error || !rows.length) throw new Error("শুধু মালিক জমা মুছতে পারবেন");
    return { ok: true };
  });

export const mergeBuyers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ keep: z.uuid(), drop: z.uuid() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("merge_buyers", {
      _keep: data.keep,
      _drop: data.drop,
    });
    if (error) throw new Error("পাইকার একত্র করা যায়নি (শুধু মালিক পারবেন)");
    return { ok: true };
  });

/** পুরাতন দাগ typed by hand for one buyer, between two dates (both included). */
export const listOldDues = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ buyerId: z.uuid(), from: z.iso.date(), to: z.iso.date() }))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase
      .from("buyer_old_dues")
      .select("id,date,amount,note")
      .eq("buyer_id", data.buyerId)
      .gte("date", data.from)
      .lte("date", data.to)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw new Error("পুরাতন দাগ পাওয়া যায়নি");
    return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
  });

const oldDueInput = z.object({
  id: z.uuid().optional(),
  buyerId: z.uuid(),
  date: z.iso.date(),
  amount: z.number().finite().positive("টাকার অঙ্ক দিন").max(100000000),
  note: z.string().trim().max(200).default(""),
});

/** Adds (or, with id, edits) a hand-typed পুরাতন দাগ. It must be before the দাগ day it is added on. */
export const saveOldDue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(oldDueInput)
  .handler(async ({ context, data }) => {
    const today = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);
    if (data.date > today) throw new Error("ভবিষ্যতের তারিখে পুরাতন দাগ দেওয়া যাবে না");
    const row = { buyer_id: data.buyerId, date: data.date, amount: data.amount, note: data.note };
    const { error } = data.id
      ? await context.supabase
          .from("buyer_old_dues")
          .update({ ...row, updated_at: new Date().toISOString() })
          .eq("id", data.id)
      : await context.supabase
          .from("buyer_old_dues")
          .insert({ ...row, created_by: context.userId });
    if (error) throw new Error("পুরাতন দাগ সংরক্ষণ করা যায়নি অথবা অনুমতি নেই");
    return { ok: true };
  });

/** Owner only: removes a hand-typed পুরাতন দাগ. */
export const removeOldDue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ context, data }) => {
    const { error, count } = await context.supabase
      .from("buyer_old_dues")
      .delete({ count: "exact" })
      .eq("id", data.id);
    if (error || !count) throw new Error("মুছে ফেলা যায়নি — শুধু মালিক মুছতে পারেন");
    return { ok: true };
  });
