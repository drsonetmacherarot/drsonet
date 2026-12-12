import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chalanCashSchema } from "./chalan-cash";

export const getChalanCash = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.uuid() }))
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("get_chalan_cash", { _id: data.id });
    if (result.error) throw new Error("চালানের নগদ পাওয়া যায়নি");
    return result.data.map((row) => ({ ...row, amount: Number(row.amount) }));
  });

export const saveChalanCash = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(chalanCashSchema)
  .handler(async ({ context, data }) => {
    const result = await context.supabase.rpc("save_chalan_cash", { _id: data.id, _buyer: data.buyerId, _amount: data.amount });
    if (result.error) throw new Error(data.amount === 0 ? "নগদ মুছতে শুধু মালিক পারবেন" : "নগদ সংরক্ষণ হয়নি। প্রিন্ট করা চালান ও সম্পাদনার অনুমতি প্রয়োজন");
    return { ok: true };
  });