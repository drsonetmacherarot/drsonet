import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, MapPin, Phone, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Workspace } from "@/components/workspace";
import { chalanHead, chalansOptions } from "@/lib/chalan-queries";
import { bn } from "@/lib/chalan-schema";
import { supplierKey, suppliersFrom } from "@/lib/supplier";
import { printPage } from "@/lib/android-bridge";
import { hiddenSuppliersOptions } from "@/lib/supplier-queries";

export const Route = createFileRoute("/_authenticated/supplier-ledger_/$name")({
  loader: ({ context }) => context.queryClient.ensureQueryData(chalansOptions),
  head: ({ params }) =>
    chalanHead(`${params.name} — সাপ্লাইয়ার খতিয়ান`, "সাপ্লাইয়ারের সব চালানের হিসাব।"),
  component: SupplierLedger,
});

function SupplierLedger() {
  const { name } = Route.useParams();
  const { data } = useSuspenseQuery(chalansOptions);
  const rows = data.filter((r) => supplierKey(r.supplier_name) === supplierKey(name));
  const s = suppliersFrom(rows)[0];
  const { data: hidden = [] } = useQuery(hiddenSuppliersOptions);
  if (hidden.includes(supplierKey(name)))
    return (
      <Workspace module="suppliers" title={s?.name ?? name} caption="সাপ্লাইয়ারের খতিয়ান">
        <div className="mt-6">
          <Button asChild variant="outline">
            <Link to="/supplier-ledger">
              <ArrowLeft />
              খতিয়ানে ফিরুন
            </Link>
          </Button>
        </div>
        <div className="empty-section mt-6">
          <p className="font-semibold">এই সাপ্লাইয়ারকে মুছে ফেলা হয়েছে</p>
          <p className="text-sm text-muted-foreground">তার চালান ও হিসাব ডাটাবেসে অক্ষত আছে।</p>
        </div>
      </Workspace>
    );
  return (
    <Workspace module="suppliers" title={s?.name ?? name} caption="সাপ্লাইয়ারের খতিয়ান">
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link to="/supplier-ledger">
            <ArrowLeft />
            খতিয়ানে ফিরুন
          </Link>
        </Button>
        <Button variant="outline" className="print-hidden" onClick={() => printPage()}>
          <Printer />
          প্রিন্ট
        </Button>
      </div>
      <section className="mt-5 grid gap-4 rounded-lg border border-border bg-card p-5 sm:grid-cols-2">
        <div className="flex gap-3">
          <MapPin className="size-5 shrink-0 text-primary" />
          {s?.address || "ঠিকানা নেই"}
        </div>
        <div className="flex gap-3">
          <Phone className="size-5 shrink-0 text-primary" />
          {s?.phone || "ফোন নেই"}
        </div>
      </section>
      <div className="my-5 grid gap-3 sm:grid-cols-4">
        {(
          [
            ["চালান", `${bn(s?.count ?? 0)}টি`],
            ["মোট ওজন", `${bn(s?.weight ?? 0)} কেজি`],
            ["মোট খরচ", `৳ ${bn(s?.expenses ?? 0)}`],
            ["মোট পাকা", `৳ ${bn(s?.net ?? 0)}`],
          ] as const
        ).map(([l, v]) => (
          <div key={l} className="rounded-lg border border-border bg-card p-4">
            <div className="text-sm text-muted-foreground">{l}</div>
            <strong className="mt-1 block text-xl">{v}</strong>
          </div>
        ))}
      </div>
      <div className="invoice-table-scroll">
        <table className="data-table min-w-[620px]">
          <thead>
            <tr>
              {["তারিখ", "চালান", "ওজন", "কাচা", "খরচ", "পাকা"].map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">
                  {new Date(`${r.date}T00:00:00`).toLocaleDateString("bn-BD")}
                </td>
                <td>
                  <Link
                    to="/chalans/$id"
                    params={{ id: r.id }}
                    className="font-semibold text-primary underline"
                  >
                    {r.number === null ? "খুলুন" : bn(r.number)}
                  </Link>
                </td>
                <td className="whitespace-nowrap">{bn(Number(r.weight))} কেজি</td>
                <td>৳ {bn(Number(r.gross))}</td>
                <td>৳ {bn(Number(r.expenses))}</td>
                <td className="font-semibold">৳ {bn(Number(r.net))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Workspace>
  );
}
