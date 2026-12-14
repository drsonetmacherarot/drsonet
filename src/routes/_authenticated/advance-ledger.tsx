import { createFileRoute } from "@tanstack/react-router";
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { NotebookText } from "lucide-react";
import { Workspace } from "@/components/workspace";
import { chalanHead } from "@/lib/chalan-queries";
import { bn, dhakaDate } from "@/lib/chalan-schema";
import { LEDGER_NAMES_LIST, LedgerTable } from "@/components/advance-ledger-table";
import { getAdvanceLedger, updateAdvanceLedgerEntry } from "@/lib/advance.functions";
import { monthStart, splitLedger } from "@/lib/advance-ledger";

const ledgerOptions = (from: string, to: string) =>
  queryOptions({
    queryKey: ["advance-ledger", from, to],
    queryFn: () => getAdvanceLedger({ data: { from, to } }),
    placeholderData: keepPreviousData,
  });

export const Route = createFileRoute("/_authenticated/advance-ledger")({
  loader: ({ context }) => {
    const today = dhakaDate();
    return context.queryClient.ensureQueryData(ledgerOptions(monthStart(today), today));
  },
  head: () => chalanHead("অগ্রিম খাতা", "ম্যানাজার পেজের অগ্রিম প্রদান ও অগ্রিম আদায়ের তালিকা।"),
  component: AdvanceLedger,
});

function AdvanceLedger() {
  const today = dhakaDate();
  const [from, setFrom] = useState(monthStart(today));
  const [to, setTo] = useState(today);
  const [search, setSearch] = useState("");
  const valid = from && to && from <= to;
  const {
    data = [],
    error,
    isFetching,
  } = useQuery({
    ...ledgerOptions(from, to),
    enabled: Boolean(valid),
  });
  const ledger = splitLedger(data, search);
  const names = [...new Set(data.map((r) => r.name))].sort((a, b) => a.localeCompare(b, "bn"));
  const qc = useQueryClient();
  const update = useServerFn(updateAdvanceLedgerEntry);
  const editMut = useMutation({
    mutationFn: update,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["advance-ledger"] });
      // The ম্যানাজার sheet lists the same lines; the owner dashboard sums them.
      void qc.invalidateQueries({ queryKey: ["advance"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "owner"], refetchType: "none" });
    },
  });
  const onEdit = (id: string, amount: number, party: string) =>
    editMut.mutateAsync({ data: { id, amount, party } });

  return (
    <Workspace module="advances" title="অগ্রিম খাতা" caption="ম্যানাজার পেজের অগ্রিম প্রদান ও অগ্রিম আদায়">
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          শুরু
          <input
            type="date"
            aria-label="শুরুর তারিখ"
            className="simple-input w-auto"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          শেষ
          <input
            type="date"
            aria-label="শেষের তারিখ"
            className="simple-input w-auto"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          নাম খুঁজুন
          <input
            type="search"
            aria-label="নাম খুঁজুন"
            className="simple-input w-48"
            placeholder="সাপ্লাইয়ারের নাম"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {isFetching && <span className="text-sm text-muted-foreground">লোড হচ্ছে…</span>}
      </div>
      {!valid && <p className="mt-3 text-destructive">শুরুর তারিখ শেষের তারিখের আগে দিন।</p>}
      {error && <p className="mt-3 text-destructive">{error.message}</p>}

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {(
          [
            ["মোট অগ্রিম প্রদান", ledger.paidTotal],
            ["মোট অগ্রিম আদায়", ledger.collectedTotal],
            ["অগ্রিম বাকি (এই সময়ের)", ledger.balance],
          ] as const
        ).map(([l, v]) => (
          <div key={l} className="rounded-lg border border-border bg-card p-4">
            <div className="text-sm text-muted-foreground">{l}</div>
            <strong className="mt-1 block text-xl">৳ {bn(v)}</strong>
          </div>
        ))}
      </div>

      {data.length === 0 && valid && !error && !isFetching ? (
        <div className="empty-section">
          <NotebookText className="size-10" />
          <p>এই সময়ে কোনো অগ্রিম প্রদান বা আদায় নেই</p>
        </div>
      ) : (
        <>
          <LedgerTable
            title="অগ্রিম প্রদান"
            rows={ledger.paid}
            total={ledger.paidTotal}
            empty="কোনো অগ্রিম প্রদান নেই"
            onEdit={onEdit}
          />
          <LedgerTable
            title="অগ্রিম আদায়"
            rows={ledger.collected}
            total={ledger.collectedTotal}
            empty="কোনো অগ্রিম আদায় নেই"
            onEdit={onEdit}
          />
        </>
      )}
      <datalist id={LEDGER_NAMES_LIST}>
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </Workspace>
  );
}
