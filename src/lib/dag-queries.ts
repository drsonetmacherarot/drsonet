import { queryOptions } from "@tanstack/react-query";
import { getDag, getDagLines } from "./dag.functions";
export const dagOptions = (date: string) =>
  queryOptions({ queryKey: ["dag", date], queryFn: () => getDag({ data: { date } }) });
export const dagLinesOptions = (buyerId: string, from: string, to: string) =>
  queryOptions({
    queryKey: ["dag", "lines", buyerId, from, to],
    queryFn: () => getDagLines({ data: { buyerId, from, to } }),
  });
