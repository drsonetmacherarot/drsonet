import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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
