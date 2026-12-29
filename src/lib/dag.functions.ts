import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Reads every row, 1000 at a time (the API never returns more than 1000 in one go). */
async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<{ data: T[]; error: unknown }> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + 999);
    if (error) return { data: rows, error };
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return { data: rows, error: null };
  }
}

const dateInput = z.object({ date: z.iso.date() });

export const getDag = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(dateInput)
  .handler(async ({ context, data }) => {
    const [buyers, entries, payments, nonrefundable, targeted, edits] = await Promise.all([
      context.supabase
        .from("buyers")
        .select("id,name,address,phone,active")
        .is("hidden_at", null)
        .order("name"),
      allRows((a, b) =>
        context.supabase
          .rpc("dag_entries", { _until: data.date })
          .order("buyer_id")
          .order("entry_date")
          .range(a, b),
      ),
      context.supabase
        .from("buyer_payments")
        .select("id,buyer_id,amount,note,created_at,for_date,chalan_id,buyers(name)")
        .eq("date", data.date)
        .order("created_at"),
      context.supabase.from("buyer_nonrefundable").select("buyer_id,amount").eq("date", data.date),
      allRows((a, b) =>
        context.supabase
          .from("buyer_payments")
          .select("buyer_id,date,for_date,amount")
          .not("for_date", "is", null)
          .lte("date", data.date)
          .order("id")
          .range(a, b),
      ),
      allRows((a, b) =>
        context.supabase
          .from("buyer_dag_edits")
          .select("buyer_id,date,amount")
          .neq("amount", 0)
          .lte("date", data.date)
          .order("id")
          .range(a, b),
      ),
    ]);
    if (
      buyers.error ||
      entries.error ||
      payments.error ||
      nonrefundable.error ||
      targeted.error ||
      edits.error
    )
      throw new Error("দাগ দেখার অনুমতি নেই অথবা তথ্য পাওয়া যায়নি");
    return {
      buyers: buyers.data,
      entries: entries.data.map((e) => ({ ...e, charge: Number(e.charge), paid: Number(e.paid) })),
      payments: payments.data.map(({ buyers: buyer, ...p }) => ({
        ...p,
        amount: Number(p.amount),
        // Also for a deleted (hidden) buyer, who is not in `buyers`.
        buyer_name: buyer?.name ?? "মুছে ফেলা পাইকার",
      })),
      /** জমা meant for one day's দাগ. */
      targeted: targeted.data.map((p) => ({ ...p, amount: Number(p.amount) })),
      /** দাগ edits: signed difference added to that day's দাগ. Chalans are never changed. */
      edits: edits.data.map((e) => ({ ...e, amount: Number(e.amount) })),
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
      /** The older দাগ day this জমা settles; left out = oldest due first. */
      forDate: z.iso.date().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    if (data.forDate && data.forDate >= data.date)
      throw new Error("শুধু আগের দিনের দাগে আলাদা জমা দেওয়া যায়");
    const { error } = await context.supabase.from("buyer_payments").insert({
      buyer_id: data.buyerId,
      date: data.date,
      amount: data.amount,
      note: data.note,
      for_date: data.forDate ?? null,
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

/** Adds (or, with id, edits) a hand-typed পুরাতন দাগ. Kept apart from chalans. */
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

/**
 * Edits a day's দাগ for one buyer without touching any chalan: `amount` is the whole difference from
 * what the chalans and hand-typed দাগ add up to (0 = back to that).
 */
export const saveDagEdit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      buyerId: z.uuid(),
      date: z.iso.date(),
      amount: z.number().finite().min(-100000000).max(100000000),
    }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("buyer_dag_edits").upsert(
      {
        buyer_id: data.buyerId,
        date: data.date,
        amount: data.amount,
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "buyer_id,date" },
    );
    if (error) throw new Error("দাগ এডিট করা যায়নি অথবা অনুমতি নেই");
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
