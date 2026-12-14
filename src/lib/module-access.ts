import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type AppModule =
  "chalans" | "dues" | "buyers" | "supplier-invoices" | "suppliers" | "expenses" | "advances";

/** Throws `message` unless the signed-in user may view any of `modules` (admins always may). */
export async function assertCanView(
  supabase: SupabaseClient<Database>,
  modules: AppModule[],
  message: string,
) {
  for (const module of modules) {
    const { data } = await supabase.rpc("has_module_permission", {
      _module: module,
      _action: "view",
    });
    if (data) return;
  }
  throw new Error(message);
}
