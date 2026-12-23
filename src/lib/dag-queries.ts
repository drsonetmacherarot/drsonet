import { queryOptions } from "@tanstack/react-query";
import { getDag, getDagLines, listOldDues } from "./dag.functions";
export const dagOptions = (date: string) =>
  queryOptions({ queryKey: ["dag", date], queryFn: () => getDag({ data: { date } }) });
export const dagLinesOptions = (buyerId: string, from: string, to: string) =>
  queryOptions({
    queryKey: ["dag", "lines", buyerId, from, to],
    queryFn: () => getDagLines({ data: { buyerId, from, to } }),
  });
export const oldDuesOptions = (buyerId: string, from: string, to: string) =>
  queryOptions({
    queryKey: ["dag", "old-dues", buyerId, from, to],
    queryFn: () => listOldDues({ data: { buyerId, from, to } }),
  });
