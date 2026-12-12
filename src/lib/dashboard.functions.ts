import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { summarizeOwnerDashboard } from "./dashboard";

export const getOwnerDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("মালিকের ড্যাশবোর্ড দেখার অনুমতি নেই");

    const [summary, advance] = await Promise.all([
      context.supabase.rpc("owner_dashboard_summary").single(),
      context.supabase.rpc("owner_dashboard_advance_summary").single(),
    ]);
    if (summary.error || advance.error || !summary.data || !advance.data)
      throw new Error("ড্যাশবোর্ডের হিসাব পাওয়া যায়নি। আবার চেষ্টা করুন");
    return summarizeOwnerDashboard({ ...summary.data, ...advance.data });
  });
