import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { NotebookText } from "lucide-react";
import { Workspace } from "@/components/workspace";
import { chalanHead } from "@/lib/chalan-queries";
import { bn, dhakaDate } from "@/lib/chalan-schema";
import { getAdvanceLedger } from "@/lib/advance.functions";
import { monthStart, splitLedger, type LedgerEntry } from "@/lib/advance-ledger";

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

const showDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("bn-BD");

function LedgerTable({
  title,
  rows,
  total,
  empty,
}: {
  title: string;
  rows: LedgerEntry[];
  total: number;
  empty: string;
}) {
  return (
    <section aria-label={title} className="mt-6 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
      <h2 className="text-xl font-bold text-primary">{title}</h2>
      {rows.length ? (
        <div className="invoice-table-scroll mt-4">
          <table className="data-table min-w-[640px]">
            <thead>
              <tr>
                {["ক্রমিক নং", "নাম", "ঠিকানা", "তারিখ", "টাকার পরিমাণ"].map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <td>{bn(i + 1)}</td>
                  <td className="font-semibold">{r.name}</td>
                  <td>{r.address || "—"}</td>
                  <td className="whitespace-nowrap">{showDate(r.date)}</td>
                  <td>৳ {bn(r.amount)}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td colSpan={4} className="text-right">
                  মোট
                </td>
                <td>৳ {bn(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}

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

  return (
    <Workspace title="অগ্রিম খাতা" caption="ম্যানাজার পেজের অগ্রিম প্রদান ও অগ্রিম আদায়">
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
          />
          <LedgerTable
            title="অগ্রিম আদায়"
            rows={ledger.collected}
            total={ledger.collectedTotal}
            empty="কোনো অগ্রিম আদায় নেই"
          />
        </>
      )}
    </Workspace>
  );
}
