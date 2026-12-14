import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Truck } from "lucide-react";
import { Workspace } from "@/components/workspace";
import { chalanHead, chalansOptions } from "@/lib/chalan-queries";
import { bn, dhakaDate } from "@/lib/chalan-schema";
import { weightParts } from "@/lib/supplier";

export const Route = createFileRoute("/_authenticated/suppliers")({
  loader: ({ context }) => context.queryClient.ensureQueryData(chalansOptions),
  head: () => chalanHead("সাপ্লাইয়ার", "দিনভিত্তিক সাপ্লাইয়ারদের চালান ও পাকা দাম।"),
  component: Suppliers,
});

function Suppliers() {
  const { data } = useSuspenseQuery(chalansOptions);
  const [date, setDate] = useState(dhakaDate());
  const rows = data.filter((r) => !date || r.date === date);
  const total = (k: "weight" | "gross" | "expenses" | "net") => rows.reduce((s, r) => s + Number(r[k]), 0);
  return (
    <Workspace module="supplier-invoices" title="সাপ্লাইয়ার" caption="চালান থেকে সাপ্লাইয়ারদের দৈনিক হিসাব">
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input type="date" aria-label="তারিখ" className="simple-input w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
        <button type="button" className="text-sm text-primary underline" onClick={() => setDate("")}>সব তারিখ</button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {([["মোট কাচা", total("gross")], ["মোট খরচ", total("expenses")], ["সাপ্লাইয়ারকে দেয় (পাকা)", total("net")]] as const).map(([l, v]) => (
          <div key={l} className="rounded-lg border border-border bg-card p-4">
            <div className="text-sm text-muted-foreground">{l}</div>
            <strong className="mt-1 block text-xl">৳ {bn(v)}</strong>
          </div>
        ))}
      </div>
      {rows.length ? (
        <div className="invoice-table-scroll mt-5">
          <table className="data-table min-w-[1080px]">
            <thead><tr>{["তারিখ", "নাম", "ঠিকানা", "ফোন", "মোট কেজি", "মোট গ্রাম", "মোট কাচা", "মোট খরচ", "মোট পাকা"].map((l) => <th key={l}>{l}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => {
                const weight = weightParts(Number(r.weight));
                return (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap">{new Date(`${r.date}T00:00:00`).toLocaleDateString("bn-BD")}</td>
                    <td><Link to="/supplier-ledger/$name" params={{ name: r.supplier_name.trim() }} className="font-semibold text-primary underline-offset-4 hover:underline">{r.supplier_name}</Link></td>
                    <td>{r.address || "—"}</td>
                    <td className="whitespace-nowrap">{r.phone || "—"}</td>
                    <td>{bn(weight.kg)}</td>
                    <td>{bn(weight.grams)}</td>
                    <td>৳ {bn(Number(r.gross))}</td>
                    <td>৳ {bn(Number(r.expenses))}</td>
                    <td className="font-semibold">৳ {bn(Number(r.net))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-section"><Truck className="size-10" /><p>এই তারিখে কোনো চালান নেই</p></div>
      )}
    </Workspace>
  );
}
