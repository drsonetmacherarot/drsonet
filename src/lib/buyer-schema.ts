import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { buyerLineAmount, buyerRate, itemSchema } from "./chalan-schema";
import { normalizeBuyerName } from "./dag";

export const buyerSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "পাইকারের নাম দিন").max(100),
  address: z.string().trim().max(300),
  phone: z.string().trim().max(30),
});
export type BuyerInput = z.infer<typeof buyerSchema>;
type Buyer = Database["public"]["Tables"]["buyers"]["Row"];
type Chalan = Database["public"]["Tables"]["chalans"]["Row"];
export type BuyerChalan = Pick<Chalan, "id" | "number" | "date" | "supplier_name" | "items">;

export function activeBuyerNames(buyers: Array<Pick<Buyer, "name" | "active">>) {
  return [...new Set(buyers.filter((buyer) => buyer.active).map((buyer) => buyer.name))];
}

export function buyerChalanEntries(buyerName: string, chalans: BuyerChalan[]) {
  return chalans.flatMap((chalan) => {
    const parsed = itemSchema.array().safeParse(chalan.items);
    if (!parsed.success) return [];
    return parsed.data
      .filter((item) => normalizeBuyerName(item.buyer) === normalizeBuyerName(buyerName))
      .map((item) => ({
        id: chalan.id,
        number: chalan.number,
        date: chalan.date,
        supplier_name: chalan.supplier_name,
        ...item,
        // The buyer pays the চালান দর rounded up to the next ৫ (buyerRate).
        chalanRate: item.rate,
        rate: buyerRate(item.rate),
        weight: Number((item.kg + item.fraction).toFixed(8)),
        total: buyerLineAmount(item).total,
        exact: buyerLineAmount(item).exact,
      }));
  });
}
