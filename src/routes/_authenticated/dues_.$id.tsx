import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, BookOpen, MapPin, Phone, Printer } from "lucide-react";
import { money } from "@/lib/dag";
import { Button } from "@/components/ui/button";
import { BuyerDetailsEditor } from "@/components/buyer-details-editor";
import { PaymentEditor } from "@/components/payment-editor";
import { Workspace } from "@/components/workspace";
import { buyerOptions } from "@/lib/buyer-queries";
import { chalanHead } from "@/lib/chalan-queries";
import { bn } from "@/lib/chalan-schema";
import { printPage } from "@/lib/android-bridge";

export const Route = createFileRoute("/_authenticated/dues_/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(buyerOptions(params.id)),
  head: ({ loaderData }) =>
    chalanHead(
      loaderData ? `${loaderData.buyer.name} — খতিয়ান` : "পাইকারের খতিয়ান",
      "পাইকারের তথ্য ও তার নামে সংরক্ষিত সব চালানের হিসাব।",
    ),
  component: BuyerLedger,
});

function BuyerLedger() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(buyerOptions(id));
  const { buyer, entries, payments, nonrefundable, oldDues, edits } = data;
  type LedgerRow = {
    date: string;
    kind: "line" | "old" | "edit" | "pay" | "nonref";
    amount: number;
    label: string;
    /** চালানের সারি only: ওজন (কেজি) and পাইকারের দর. */
    weight?: number;
    rate?: number;
    payment?: { id: string; date: string; amount: number; note: string };
  };
  const ledger: LedgerRow[] = [
    ...entries.map((e) => ({ date: e.date, kind: "line" as const, amount: e.exact, label: `${e.fish} — ${e.supplier_name}`, weight: e.weight, rate: e.rate })),
    ...oldDues.map((o) => ({ date: o.date, kind: "old" as const, amount: o.amount, label: o.note ? `দাগ (হাতে লেখা) — ${o.note}` : "দাগ (হাতে লেখা)" })),
    ...edits.map((e) => ({ date: e.date, kind: "edit" as const, amount: e.amount, label: "দাগ এডিট" })),
    ...payments.map((p) => ({ date: p.date, kind: "pay" as const, amount: -p.amount, label: p.for_date ? `জমা (${bn(Number(p.for_date.slice(8)))}/${bn(Number(p.for_date.slice(5, 7)))} তারিখের দাগ)${p.note ? ` — ${p.note}` : ""}` : p.note || "জমা", payment: p })),
    ...nonrefundable.map((n) => ({ date: n.date, kind: "nonref" as const, amount: -n.amount, label: "অফেরতযোগ্য (দাগ)" })),
  ];
  const rank = { line: 0, old: 1, edit: 2, nonref: 3, pay: 4 };
  ledger.sort((a, b) => a.date.localeCompare(b.date) || rank[a.kind] - rank[b.kind]);
  let running = 0;
  const statement = ledger.map((row) => ({ ...row, balance: (running = Math.round((running + row.amount) * 100) / 100) }));
  const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0);
  const totalAmount = entries.reduce((sum, entry) => sum + entry.exact, 0);

  return (
    <Workspace module="buyers" title={buyer.name} caption="পাইকারের খতিয়ান ও চালানের সব হিসাব">
      <div className="mt-6 flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/dues"><ArrowLeft />খতিয়ানে ফিরুন</Link>
        </Button>
        <BuyerDetailsEditor buyer={buyer} />
      </div>
      <section className="mt-5 grid gap-4 rounded-lg border border-border bg-card p-5 sm:grid-cols-2">
        <div className="flex items-start gap-3">
          <MapPin className="mt-1 size-5 shrink-0 text-primary" />
          <div>
            <div className="text-sm text-muted-foreground">ঠিকানা</div>
            <div className="mt-1">{buyer.address || "ঠিকানা দেওয়া হয়নি"}</div>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Phone className="mt-1 size-5 shrink-0 text-primary" />
          <div>
            <div className="text-sm text-muted-foreground">ফোন</div>
            <div className="mt-1">{buyer.phone || "ফোন দেওয়া হয়নি"}</div>
          </div>
        </div>
      </section>
      <div className="my-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-sm text-muted-foreground">চালানের সারি</div>
          <strong className="mt-1 block text-xl">{bn(entries.length)}টি</strong>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-sm text-muted-foreground">মোট ওজন</div>
          <strong className="mt-1 block text-xl">{bn(totalWeight)} কেজি</strong>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-sm text-muted-foreground">মোট টাকা</div>
          <strong className="mt-1 block text-xl">৳ {money(totalAmount)}</strong>
        </div>
      </div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
        <div>
          <div className="text-sm text-muted-foreground">বর্তমান মোট বকেয়া</div>
          <strong className="text-2xl">৳ {money(running)}</strong>
        </div>
        <Button variant="outline" className="print-hidden" onClick={() => printPage()}>
          <Printer />স্টেটমেন্ট প্রিন্ট
        </Button>
      </div>
      <h2 className="section-head">লেনদেন ও চলতি বাকি</h2>
      <div className="invoice-table-scroll mb-6">
        <table className="data-table min-w-[720px]">
          <thead><tr>{["তারিখ", "বিবরণ", "ওজন", "দর", "বিক্রি", "জমা", "বাকি"].map((l) => <th key={l}>{l}</th>)}<th><span className="sr-only">জমা সম্পাদনা</span></th></tr></thead>
          <tbody>
            {[...statement].reverse().map((row, i) => (
              <tr key={i}>
                <td className="whitespace-nowrap">{new Date(`${row.date}T00:00:00`).toLocaleDateString("bn-BD")}</td>
                <td>{row.label}</td>
                <td className="whitespace-nowrap">{row.weight === undefined ? "" : `${bn(row.weight)} কেজি`}</td>
                <td className="whitespace-nowrap">{row.rate === undefined ? "" : `৳ ${bn(row.rate)}`}</td>
                <td>{row.amount > 0 ? `৳ ${money(row.amount)}` : ""}</td>
                <td>{row.amount < 0 ? `৳ ${money(-row.amount)}` : ""}</td>
                <td className="font-semibold">৳ {money(row.balance)}</td>
                <td className="print-hidden">{row.payment && <PaymentEditor payment={row.payment} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="section-head">চালানের হিসাব</h2>
      {entries.length ? (
        <div className="invoice-table-scroll">
          <table className="data-table min-w-[760px]">
            <thead>
              <tr>
                {["তারিখ", "চালান", "বিক্রেতা", "মাছ", "ওজন", "দর", "মোট"].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => (
                <tr key={`${entry.id}-${index}`}>
                  <td className="whitespace-nowrap">
                    {new Date(`${entry.date}T00:00:00`).toLocaleDateString("bn-BD")}
                  </td>
                  <td>
                    <Link
                      to="/chalans/$id"
                      params={{ id: entry.id }}
                      className="font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      {entry.number === null ? "—" : bn(entry.number)}
                    </Link>
                  </td>
                  <td>{entry.supplier_name}</td>
                  <td>{entry.fish}</td>
                  <td className="whitespace-nowrap">{bn(entry.weight)} কেজি</td>
                  <td>৳ {bn(entry.rate)}</td>
                  <td className="whitespace-nowrap font-semibold">৳ {money(entry.exact)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-section">
          <BookOpen className="size-10" />
          <p>এই পাইকারের নামে এখনও কোনো চালানের তথ্য নেই</p>
        </div>
      )}
    </Workspace>
  );
}
