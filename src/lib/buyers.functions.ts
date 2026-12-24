import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buyerChalanEntries, buyerSchema } from "./buyer-schema";

export const listBuyers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed } = await context.supabase.rpc("has_module_permission", {
      _module: "buyers",
      _action: "view",
    });
    if (!allowed) throw new Error("খতিয়ান দেখার অনুমতি নেই");
    const { data, error } = await context.supabase
      .from("buyers")
      .select("*")
      // A buyer the owner deleted is hidden (its records stay).
      .is("hidden_at", null)
      .order("name", { ascending: true });
    if (error) throw new Error("পাইকারদের তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন");
    return data ?? [];
  });

export const saveBuyer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(buyerSchema)
  .handler(async ({ context, data }) => {
    const { data: allowed } = await context.supabase.rpc("has_module_permission", {
      _module: "buyers",
      _action: data.id ? "edit" : "create",
    });
    if (!allowed) throw new Error("পাইকারের তথ্য সংরক্ষণের অনুমতি নেই");
    const { id, ...input } = data;
    const result = id
      ? await context.supabase.from("buyers").update(input).eq("id", id).select("*").single()
      : await context.supabase
          .from("buyers")
          .insert({ ...input, created_by: context.userId })
          .select("*")
          .single();
    if (result.error)
      throw new Error(
        result.error.code === "23505"
          ? "এই নামের পাইকার ইতোমধ্যে খতিয়ানে আছেন"
          : "পাইকারের তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন",
      );
    return result.data;
  });

export const getBuyer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ context, data }) => {
    const { data: allowed } = await context.supabase.rpc("has_module_permission", {
      _module: "buyers",
      _action: "view",
    });
    if (!allowed) throw new Error("খতিয়ান দেখার অনুমতি নেই");
    const buyerResult = await context.supabase
      .from("buyers")
      .select("*")
      .eq("id", data.id)
      .single();
    if (buyerResult.error) throw new Error("পাইকারের তথ্য পাওয়া যায়নি অথবা অনুমতি নেই");
    if (buyerResult.data.hidden_at) throw new Error("এই পাইকারকে মুছে ফেলা হয়েছে");
    const chalanResult = await context.supabase
      .from("chalans")
      .select("id,number,date,supplier_name,items")
      .eq("deleted", false)
      .order("date", { ascending: false })
      .order("number", { ascending: false });
    if (chalanResult.error) throw new Error("পাইকারের চালানের তথ্য পাওয়া যায়নি");
    const payments = await context.supabase
      .from("buyer_payments")
      .select("id,date,amount,note,for_date")
      .eq("buyer_id", data.id)
      .order("date", { ascending: false });
    // দাগ অফেরতযোগ্য comes off the buyer's dues like a payment.
    const nonrefundable = await context.supabase
      .from("buyer_nonrefundable")
      .select("id,date,amount")
      .eq("buyer_id", data.id)
      .gt("amount", 0)
      .order("date", { ascending: false });
    // পুরাতন দাগ typed by hand on the দাগ page: a charge like a chalan line.
    const oldDues = await context.supabase
      .from("buyer_old_dues")
      .select("id,date,amount,note")
      .eq("buyer_id", data.id)
      .order("date", { ascending: false });
    // দাগ edits: a signed difference on a day (chalans unchanged), never taking the day below zero.
    const edits = await context.supabase
      .from("buyer_dag_edits")
      .select("id,date,amount")
      .eq("buyer_id", data.id)
      .neq("amount", 0);
    if (payments.error || nonrefundable.error || oldDues.error || edits.error)
      throw new Error("পাইকারের জমা ও দাগের তথ্য পাওয়া যায়নি");
    const entries = buyerChalanEntries(buyerResult.data.name, chalanResult.data ?? []);
    const dayTotal = (date: string) =>
      entries.filter((e) => e.date === date).reduce((s, e) => s + e.exact, 0) +
      (oldDues.data ?? [])
        .filter((o) => o.date === date)
        .reduce((s, o) => s + Number(o.amount), 0);
    return {
      edits: (edits.data ?? []).map((e) => ({
        ...e,
        amount: Math.max(Number(e.amount), -dayTotal(e.date)),
      })),
      oldDues: (oldDues.data ?? []).map((o) => ({ ...o, amount: Number(o.amount) })),
      payments: (payments.data ?? []).map((p) => ({ ...p, amount: Number(p.amount) })),
      nonrefundable: (nonrefundable.data ?? []).map((n) => ({ ...n, amount: Number(n.amount) })),
      buyer: buyerResult.data,
      entries,
    };
  });

/** দাগ: the owner deletes a buyer. Only hidden: its chalans, জমা and অফেরতযোগ্য all stay. */
export const hideBuyer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("hide_buyer", { _id: data.id });
    if (error) throw new Error("পাইকার মুছে ফেলা যায়নি (শুধু মালিক পারবেন)");
    return { ok: true };
  });
