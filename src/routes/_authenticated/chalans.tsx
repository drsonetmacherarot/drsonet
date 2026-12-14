import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, ReceiptText, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Workspace, useAccess } from "@/components/workspace";
import { chalansOptions, chalanHead } from "@/lib/chalan-queries";
import { bn } from "@/lib/chalan-schema";
import { normalizeDigits } from "@/lib/account-schema";
export const Route = createFileRoute("/_authenticated/chalans")({
  loader: ({ context }) => context.queryClient.ensureQueryData(chalansOptions),
  head: () => chalanHead("চালান তালিকা", "সংরক্ষিত মাছের চালান, বিক্রেতা ও দৈনিক হিসাব।"),
  component: Chalans,
});
function Chalans() {
  const { data } = useSuspenseQuery(chalansOptions);
  const { data: access } = useAccess();
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const filtered = data.filter(
    (row) =>
      (!from || row.date >= from) &&
      (!to || row.date <= to) &&
      normalizeDigits(`${row.number ?? ""} ${row.supplier_name} ${JSON.stringify(row.items)}`)
        .toLowerCase()
        .includes(normalizeDigits(search).toLowerCase()),
  );
  const canCreate =
    access?.isAdmin || access?.permissions.some((p) => p.module === "chalans" && p.can_create);
  return (
    <Workspace title="চালান" module="chalans">
      <div className="mt-6 flex flex-wrap justify-between gap-3">
        <p className="self-center text-muted-foreground">{bn(filtered.length)}টি চালান</p>
        {canCreate && (
          <Button asChild>
            <Link to="/chalans/new">
              <Plus />
              নতুন চালান
            </Link>
          </Button>
        )}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="relative col-span-2 sm:col-span-1">
          <Search className="pointer-events-none absolute right-3 top-3 size-5 text-muted-foreground" />
          <input
            className="simple-input" style={{ paddingRight: 40 }}
            aria-label="চালান খুঁজুন"
            placeholder="নম্বর, বিক্রেতা, ক্রেতা"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <input
          type="date"
          aria-label="শুরুর তারিখ"
          className="simple-input"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <input
          type="date"
          aria-label="শেষের তারিখ"
          className="simple-input"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      <div className="my-5 flex flex-wrap gap-x-6 gap-y-2 border-y border-border py-4 text-sm">
        <span>
          মোট ওজন: <strong>{bn(filtered.reduce((sum, r) => sum + r.weight, 0))} কেজি</strong>
        </span>
        <span>
          মোট কাচা: <strong>৳ {bn(filtered.reduce((sum, r) => sum + r.gross, 0))}</strong>
        </span>
        <span>
          মোট পাকা: <strong>৳ {bn(filtered.reduce((sum, r) => sum + r.net, 0))}</strong>
        </span>
      </div>
      {filtered.length ? (
        <div className="grid gap-3">
          {filtered.map((row) => (
            <Link
              key={row.id}
              to="/chalans/$id"
              params={{ id: row.id }}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-lg border border-border bg-card p-4"
            >
              <div className="min-w-0">
                <div className="font-semibold">
                  চালান {row.number === null ? "(প্রিন্ট হয়নি)" : bn(row.number)} · {row.supplier_name}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">
                  {new Date(`${row.date}T00:00:00`).toLocaleDateString("bn-BD")} · {bn(row.weight)}{" "}
                  কেজি
                </div>
              </div>
              <strong className="self-center">৳ {bn(row.net)}</strong>
            </Link>
          ))}
        </div>
      ) : (
        <div className="empty-section">
          <ReceiptText className="size-10" />
          <p>{data.length ? "কোনো চালান পাওয়া যায়নি" : "এখনও কোনো চালান নেই"}</p>
        </div>
      )}
    </Workspace>
  );
}
