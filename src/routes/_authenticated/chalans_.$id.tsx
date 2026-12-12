import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChalanEditor } from "@/components/chalan-editor";
import { chalanHead, chalanOptions } from "@/lib/chalan-queries";
export const Route = createFileRoute("/_authenticated/chalans_/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(chalanOptions(params.id)),
  head: ({ loaderData }) =>
    chalanHead(
      loaderData ? `চালান ${loaderData.number ?? ""}` : "চালানের তথ্য",
      "মাছের চালানের বিস্তারিত হিসাব ও প্রিন্ট।",
    ),
  component: SavedChalan,
});
function SavedChalan() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(chalanOptions(id));
  return <ChalanEditor key={data.updated_at} saved={data} />;
}
