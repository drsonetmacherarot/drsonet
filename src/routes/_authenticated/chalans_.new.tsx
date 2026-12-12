import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChalanEditor } from "@/components/chalan-editor";
import { chalanHead, chalansOptions } from "@/lib/chalan-queries";
export const Route = createFileRoute("/_authenticated/chalans_/new")({
  loader: ({ context }) => context.queryClient.ensureQueryData(chalansOptions),
  head: () => chalanHead("নতুন চালান", "বিক্রেতা, মাছ, ওজন ও দর দিয়ে নতুন চালান তৈরি করুন।"),
  component: NewChalan,
});
function NewChalan() {
  const { data } = useSuspenseQuery(chalansOptions);
  return <ChalanEditor suggestions={data} />;
}
