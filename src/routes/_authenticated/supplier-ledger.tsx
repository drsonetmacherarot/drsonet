import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ContactRound, Search } from "lucide-react";
import { Workspace } from "@/components/workspace";
import { chalanHead, chalansOptions } from "@/lib/chalan-queries";
import { bn } from "@/lib/chalan-schema";
import { supplierKey, suppliersFrom } from "@/lib/supplier";

export const Route = createFileRoute("/_authenticated/supplier-ledger")({
  loader: ({ context }) => context.queryClient.ensureQueryData(chalansOptions),
  head: () => chalanHead("সাপ্লাইয়ার খতিয়ান", "সব সাপ্লাইয়ারের নাম, ঠিকানা ও মোট হিসাব।"),
  component: SupplierDirectory,
});

function SupplierDirectory() {
  const { data } = useSuspenseQuery(chalansOptions);
  const [query, setQuery] = useState("");
  const list = suppliersFrom(data).filter((s) => `${s.key} ${s.address} ${s.phone}`.includes(supplierKey(query)));
  return (
    <Workspace module="suppliers" title="সাপ্লাইয়ার খতিয়ান" caption="নামে ক্লিক করে সাপ্লাইয়ারের সব চালান দেখুন">
      <label className="relative mt-6 block w-full max-w-md">
        <input className="simple-input pr-10" aria-label="সাপ্লাইয়ার খুঁজুন" placeholder="নাম, ঠিকানা বা ফোন" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Search className="absolute right-3 top-3 size-5 text-muted-foreground" />
      </label>
      <div className="my-5 border-y border-border py-3 text-sm text-muted-foreground">মোট {bn(list.length)} জন সাপ্লাইয়ার</div>
      {list.length ? (
        <div className="invoice-table-scroll">
          <table className="data-table min-w-[620px]">
            <thead><tr>{["নাম", "ঠিকানা", "ফোন", "চালান", "মোট পাকা"].map((l) => <th key={l}>{l}</th>)}</tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.key}>
                  <td><Link to="/supplier-ledger/$name" params={{ name: s.name }} className="font-semibold text-primary underline-offset-4 hover:underline">{s.name}</Link></td>
                  <td>{s.address || "—"}</td>
                  <td>{s.phone || "—"}</td>
                  <td>{bn(s.count)}টি</td>
                  <td className="font-semibold">৳ {bn(s.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-section"><ContactRound className="size-10" /><p>কোনো সাপ্লাইয়ার পাওয়া যায়নি</p></div>
      )}
    </Workspace>
  );
}
