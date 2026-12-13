import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dhakaDate } from "./chalan-schema";
import { summarizeOwnerDashboard } from "./dashboard";
import { loadExpenseMonth } from "./expenses.functions";
import { monthIncomeExpense } from "./expenses";

export const getOwnerDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("মালিকের ড্যাশবোর্ড দেখার অনুমতি নেই");

    const month = dhakaDate().slice(0, 7);
    const [summary, advance, monthData] = await Promise.all([
      context.supabase.rpc("owner_dashboard_summary").single(),
      context.supabase.rpc("owner_dashboard_advance_summary").single(),
      loadExpenseMonth(context.supabase, month),
    ]);
    if (summary.error || advance.error || !summary.data || !advance.data)
      throw new Error("ড্যাশবোর্ডের হিসাব পাওয়া যায়নি। আবার চেষ্টা করুন");
    // This month's আয় / ব্যয় exactly as the আয় ব্যয় sheet counts them for N.D.P.
    const thisMonth = monthIncomeExpense(monthData, month);
    return {
      ...summarizeOwnerDashboard({ ...summary.data, ...advance.data }),
      month,
      monthIncome: thisMonth.income,
      monthExpenses: thisMonth.expense,
    };
  });
