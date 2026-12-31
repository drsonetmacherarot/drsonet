import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeBuyerName } from "./dag";

const clean = (value: string) => value.trim().replace(/\s+/g, " ");

/**
 * সাপ্লাইয়ার খতিয়ান: change a supplier's নাম / ঠিকানা / ফোন. Suppliers have no table of their own —
 * the details live on their chalans and, for names kept after a reset, in saved_suppliers — so every
 * chalan of that supplier and the saved row are updated. Amounts are not
 * touched. Needs the চালান edit permission (or the owner), as editing a chalan does.
 */
export const updateSupplier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      oldName: z.string().trim().min(1).max(200),
      name: z.string().transform(clean).pipe(z.string().min(1, "সাপ্লাইয়ারের নাম দিন").max(100)),
      address: z.string().transform(clean).pipe(z.string().max(300)),
      phone: z.string().transform(clean).pipe(z.string().max(30)),
    }),
  )
  .handler(async ({ context, data }) => {
    const key = normalizeBuyerName(data.oldName);
    const ids: string[] = [];
    const netBefore = new Map<string, number>();
    for (let from = 0; ; from += 1000) {
      const page = await context.supabase
        .from("chalans")
        .select("id,supplier_name,net")
        .order("id")
        .range(from, from + 999);
      if (page.error) throw new Error("চালান পাওয়া যায়নি অথবা অনুমতি নেই");
      for (const c of page.data)
        if (normalizeBuyerName(c.supplier_name) === key) {
          ids.push(c.id);
          netBefore.set(c.id, Number(c.net));
        }
      if (page.data.length < 1000) break;
    }
    let updated = 0;
    // Saving a chalan makes the database work its charges out again; a chalan saved under an older
    // rule could change. Count any whose পাকা moved so the page can say so.
    let recalculated = 0;
    for (let i = 0; i < ids.length; i += 200) {
      const { data: rows, error } = await context.supabase
        .from("chalans")
        .update({ supplier_name: data.name, address: data.address, phone: data.phone })
        .in("id", ids.slice(i, i + 200))
        .select("id,net");
      if (error) throw new Error("সাপ্লাইয়ারের তথ্য সংরক্ষণ হয়নি অথবা চালান এডিটের অনুমতি নেই");
      updated += rows.length;
      for (const row of rows) if (Number(row.net) !== netBefore.get(row.id)) recalculated += 1;
    }
    if (updated < ids.length) throw new Error("চালান এডিটের অনুমতি নেই");
    const saved = await context.supabase.rpc("update_saved_supplier", {
      _old: data.oldName,
      _name: data.name,
      _address: data.address,
      _phone: data.phone,
    });
    if (saved.error)
      throw new Error("সাপ্লাইয়ারের তথ্য সংরক্ষণ হয়নি অথবা চালান এডিটের অনুমতি নেই");
    if (!ids.length && !saved.data) throw new Error("এই সাপ্লাইয়ারকে পাওয়া যায়নি");
    return { name: data.name, chalans: updated, recalculated };
  });

/** Suppliers kept by name after the owner's reset, with or without chalans. */
export const listSavedSuppliers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("saved_suppliers")
      .select("name,address,phone")
      .order("name");
    if (error) throw new Error("সাপ্লাইয়ারের তালিকা পাওয়া যায়নি");
    return data;
  });

/** Normalized keys of suppliers the owner deleted from সাপ্লাইয়ার খতিয়ান. */
export const listHiddenSuppliers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("hidden_suppliers").select("key");
    if (error) throw new Error("সাপ্লাইয়ারের তালিকা পাওয়া যায়নি");
    return data.map((row) => row.key);
  });

/** The owner deletes a supplier: only hidden; the supplier's chalans and totals all stay. */
export const hideSupplier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ name: z.string().trim().min(1).max(200) }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("hide_supplier", { _name: data.name });
    if (error) throw new Error("সাপ্লাইয়ার ডিলিট করা যায়নি (শুধু মালিক পারবেন)");
    return { ok: true };
  });
