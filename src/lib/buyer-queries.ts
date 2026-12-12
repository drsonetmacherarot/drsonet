import { queryOptions } from "@tanstack/react-query";
import { getBuyer, listBuyers } from "./buyers.functions";

export const buyersOptions = queryOptions({ queryKey: ["buyers"], queryFn: () => listBuyers() });
export const buyerOptions = (id: string) =>
  queryOptions({ queryKey: ["buyers", id], queryFn: () => getBuyer({ data: { id } }) });
