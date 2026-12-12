import { queryOptions } from "@tanstack/react-query";
import { getChalan, listChalans } from "./chalans.functions";
export const chalansOptions = queryOptions({ queryKey: ["chalans"], queryFn: () => listChalans() });
export const chalanOptions = (id: string) =>
  queryOptions({ queryKey: ["chalans", id], queryFn: () => getChalan({ data: { id } }) });
export const chalanHead = (title: string, description: string) => ({
  meta: [
    { title: `${title} | ডাঃ সনেট মাছের আড়ৎ` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} | ডাঃ সনেট মাছের আড়ৎ` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex,nofollow" },
  ],
});
