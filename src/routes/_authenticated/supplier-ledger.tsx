import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { ContactRound, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Workspace, useAccess } from "@/components/workspace";
import { chalanHead, chalansOptions } from "@/lib/chalan-queries";
import { bn } from "@/lib/chalan-schema";
import { supplierKey, suppliersFrom } from "@/lib/supplier";
import { hideSupplier } from "@/lib/suppliers.functions";
import { hiddenSuppliersOptions, savedSuppliersOptions } from "@/lib/supplier-queries";
import { askConfirm } from "@/components/confirm-dialog";

export const Route = createFileRoute("/_authenticated/supplier-ledger")({
  loader: ({ context }) => context.queryClient.ensureQueryData(chalansOptions),
  head: () => chalanHead("সাপ্লাইয়ার খতিয়ান", "সব সাপ্লাইয়ারের নাম, ঠিকানা ও মোট হিসাব।"),
  component: SupplierDirectory,
});

/** Owner only: removes a supplier from this list after a warning; its chalans stay untouched. */
function DeleteSupplierButton({ name }: { name: string }) {
  const hide = useServerFn(hideSupplier);
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function run() {
    if (
      !(await askConfirm({
        title: `সতর্কতা: আপনি "${name}" সাপ্লাইয়ারকে ডিলিট করছেন`,
        description:
          "সাপ্লাইয়ার খতিয়ান থেকে এই নাম আর দেখা যাবে না। তার চালান ও সব হিসাব অক্ষত থাকবে, কোনো টাকা কমবে না। নতুন চালানে এই নাম লিখলে আবার দেখা যাবে।",
        confirmLabel: "হ্যাঁ, ডিলিট করুন",
      }))
    )
      return;
    setBusy(true);
    try {
      await hide({ data: { name } });
      await cache.invalidateQueries({ queryKey: ["hidden-suppliers"] });
      toast.success(`${name}-কে ডিলিট করা হয়েছে`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "ডিলিট করা যায়নি");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="text-destructive"
      disabled={busy}
      aria-label={`${name} ডিলিট`}
      onClick={() => void run()}
    >
      <Trash2 />
      ডিলিট
    </Button>
  );
}

function SupplierDirectory() {
  const { data } = useSuspenseQuery(chalansOptions);
  const { data: hidden = [] } = useQuery(hiddenSuppliersOptions);
  const { data: saved } = useQuery(savedSuppliersOptions);
  const { data: access } = useAccess();
  const isAdmin = !!access?.isAdmin;
  const [query, setQuery] = useState("");
  const gone = new Set(hidden);
  const list = suppliersFrom(data, saved)
    .filter((s) => !gone.has(s.key))
    .filter((s) => `${s.key} ${s.address} ${s.phone}`.includes(supplierKey(query)));
  const headers = ["নাম", "ঠিকানা", "ফোন", "চালান", "মোট পাকা", ...(isAdmin ? [""] : [])];
  return (
    <Workspace
      module="suppliers"
      title="সাপ্লাইয়ার খতিয়ান"
      caption="নামে ক্লিক করে সাপ্লাইয়ারের সব চালান দেখুন"
    >
      <label className="relative mt-6 block w-full max-w-md">
        <input
          className="simple-input pr-10"
          aria-label="সাপ্লাইয়ার খুঁজুন"
          placeholder="নাম, ঠিকানা বা ফোন"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Search className="absolute right-3 top-3 size-5 text-muted-foreground" />
      </label>
      <div className="my-5 border-y border-border py-3 text-sm text-muted-foreground">
        মোট {bn(list.length)} জন সাপ্লাইয়ার
      </div>
      {list.length ? (
        <div className="invoice-table-scroll">
          <table className="data-table min-w-[620px]">
            <thead>
              <tr>
                {headers.map((l, i) => (
                  <th key={i}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.key}>
                  <td>
                    <Link
                      to="/supplier-ledger/$name"
                      params={{ name: s.name }}
                      className="font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      {s.name}
                    </Link>
                  </td>
                  <td>{s.address || "—"}</td>
                  <td>{s.phone || "—"}</td>
                  <td>{bn(s.count)}টি</td>
                  <td className="font-semibold">৳ {bn(s.net)}</td>
                  {isAdmin && (
                    <td className="text-right">
                      <DeleteSupplierButton name={s.name} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-section">
          <ContactRound className="size-10" />
          <p>কোনো সাপ্লাইয়ার পাওয়া যায়নি</p>
        </div>
      )}
    </Workspace>
  );
}
