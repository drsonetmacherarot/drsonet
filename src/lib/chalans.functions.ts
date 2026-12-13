import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chalanSchema, lineAmount } from "./chalan-schema";

export const listChalans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed } = await context.supabase.rpc("has_module_permission", {
      _module: "chalans",
      _action: "view",
    });
    if (!allowed) throw new Error("চালান দেখার অনুমতি নেই");
    const { data, error } = await context.supabase
      .from("chalans")
      .select("*")
      .eq("deleted", false)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw new Error("চালান পাওয়া যায়নি। আবার চেষ্টা করুন");
    return data ?? [];
  });
export const getChalan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ context, data }) => {
    const result = await context.supabase
      .from("chalans")
      .select("*")
      .eq("id", data.id)
      .eq("deleted", false)
      .single();
    if (result.error) throw new Error("চালান পাওয়া যায়নি অথবা অনুমতি নেই");
    return result.data;
  });
export const saveChalan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(chalanSchema)
  .handler(async ({ context, data }) => {
    const { data: allowed } = await context.supabase.rpc("has_module_permission", {
      _module: "chalans",
      _action: data.id ? "edit" : "create",
    });
    if (!allowed) throw new Error("চালান সংরক্ষণের অনুমতি নেই");
    const { id, suit, number, ...input } = data;
    const payload = {
      ...input,
      extra: suit,
      items: data.items.map((row) => ({ ...row, ...lineAmount(row) })),
    };
    const result = id
      ? await context.supabase
          .from("chalans")
          .update(number === undefined ? payload : { ...payload, number })
          .eq("id", id)
          .eq("deleted", false)
          .select("*")
          .single()
      : await context.supabase
          .from("chalans")
          .insert({ ...payload, number: number ?? null, created_by: context.userId })
          .select("*")
          .single();
    if (result.error)
      throw new Error(
        result.error.code === "23505"
          ? "এই চালান নম্বর ইতোমধ্যে ব্যবহৃত হয়েছে"
          : "চালান সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন",
      );
    return result.data;
  });
export const assignChalanNumber = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ context, data }) => {
    const { data: number, error } = await context.supabase.rpc("assign_chalan_number", {
      _id: data.id,
    });
    if (error || typeof number !== "number") throw new Error("চালান নম্বর দেওয়া যায়নি");
    return { number };
  });
export const deleteChalan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase
      .from("chalans")
      .update({ deleted: true })
      .eq("id", data.id)
      .eq("deleted", false)
      .select("id");
    if (error || !rows.length) throw new Error("শুধু মালিক চালান মুছতে পারবেন");
    return { ok: true };
  });
