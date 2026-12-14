import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { bn } from "@/lib/chalan-schema";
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
  const [date, setDate] = useState("");
  const [userId, setUserId] = useState("");
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["activity", date, userId],
    queryFn: () => fn({ data: { date: date || undefined, userId: userId || undefined } }),
    enabled: !!access?.isAdmin,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const rows = data?.rows ?? [];
  return (
    <Workspace title="কার্যক্রমের ইতিহাস" caption="কে, কখন, কী যোগ / সম্পাদনা / মুছে ফেলেছে">
      {!access?.isAdmin ? (
        <div className="empty-section">প্রবেশের অনুমতি নেই</div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
            <label className="grid gap-1 text-sm">
              তারিখ
              <input
                type="date"
                aria-label="কার্যক্রমের তারিখ"
                className="simple-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-sm">
              ব্যবহারকারী
              <select
                aria-label="ব্যবহারকারী"
                className="simple-input"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
              >
                <option value="">সবাই</option>
                {(data?.users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            {(date || userId) && (
              <button
                type="button"
                className="col-span-2 h-11 rounded-md border border-border px-4 text-sm"
                onClick={() => {
                  setDate("");
                  setUserId("");
                }}
              >
                সব দেখুন
              </button>
            )}
            {isFetching && <span className="text-sm text-muted-foreground">লোড হচ্ছে…</span>}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {date ? "এই দিনের" : "সর্বশেষ"} {bn(rows.length)}টি কার্যক্রম
            {rows.length >= 500 && " (সর্বোচ্চ ৫০০টি দেখানো হয়; তারিখ বেছে নিন)"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            গুগল শিট সিঙ্ক চালু থাকলে ৩০ দিনের পুরনো কার্যক্রম শিটের "কার্যক্রম আর্কাইভ" ট্যাবে চলে
            যায় এবং এখান থেকে মুছে যায়।
          </p>
          {isLoading ? (
            <LoaderCircle className="mt-6 animate-spin" />
          ) : error ? (
            <div className="error-message">কার্যক্রম পাওয়া যায়নি</div>
          ) : rows.length ? (
            <div className="invoice-table-scroll mt-3">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>সময়</th>
                    <th>ব্যবহারকারী</th>
                    <th>কার্যক্রম</th>
                    <th>বিবরণ</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td className="whitespace-nowrap">
                        {new Date(row.created_at).toLocaleString("bn-BD", {
                          timeZone: "Asia/Dhaka",
                        })}
                      </td>
                      <td>{row.profiles?.name ?? "—"}</td>
                      <td className="font-semibold">{row.action}</td>
                      <td className="text-sm">{row.details ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-section">
              <History size={40} />
              কোনো কার্যক্রম নেই
            </div>
          )}
        </>
      )}
    </Workspace>
  );
}
