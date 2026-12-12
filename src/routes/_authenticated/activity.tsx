import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Workspace, useAccess } from "@/components/workspace";
import { getActivity } from "@/lib/accounts.functions";
import { History, LoaderCircle } from "lucide-react";
export const Route = createFileRoute("/_authenticated/activity")({
  head: () => ({
    meta: [
      { title: "কার্যক্রম | ডাঃ সনেট মাছের আড়ৎ" },
      { name: "description", content: "ব্যবহারকারীর হিসাব পরিবর্তনের কার্যক্রম।" },
      { property: "og:title", content: "কার্যক্রমের ইতিহাস" },
      { property: "og:description", content: "ব্যবহারকারীর পরিবর্তনের নিরাপদ ইতিহাস।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: Activity,
});
function Activity() {
  const { data: access } = useAccess();
  const fn = useServerFn(getActivity);
  const { data, isLoading, error } = useQuery({
    queryKey: ["activity"],
    queryFn: () => fn(),
    enabled: !!access?.isAdmin,
    retry: false,
  });
  return (
    <Workspace title="কার্যক্রমের ইতিহাস" caption="সাম্প্রতিক পরিবর্তন">
      {!access?.isAdmin ? (
        <div className="empty-section">প্রবেশের অনুমতি নেই</div>
      ) : isLoading ? (
        <LoaderCircle className="mt-6 animate-spin" />
      ) : error ? (
        <div className="error-message">কার্যক্রম পাওয়া যায়নি</div>
      ) : data?.length ? (
        <div className="mt-6 overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>সময়</th>
                <th>ব্যবহারকারী</th>
                <th>কার্যক্রম</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.id}>
                  <td>
                    {new Date(row.created_at).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka" })}
                  </td>
                  <td>{row.profiles?.name ?? "—"}</td>
                  <td>{row.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-section">
          <History size={40} />
          এখনও কোনো কার্যক্রম নেই
        </div>
      )}
    </Workspace>
  );
}
