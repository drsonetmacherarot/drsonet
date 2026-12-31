import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, MapPin, Pencil, Phone, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Workspace, useAccess } from "@/components/workspace";
import { updateSupplier } from "@/lib/suppliers.functions";
import { hiddenSuppliersOptions, savedSuppliersOptions } from "@/lib/supplier-queries";
import { chalanHead, chalansOptions } from "@/lib/chalan-queries";
import { bn } from "@/lib/chalan-schema";
import { supplierKey, suppliersFrom } from "@/lib/supplier";
import { printPage } from "@/lib/android-bridge";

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
  const { data: saved = [] } = useQuery(savedSuppliersOptions);
  const s = suppliersFrom(
    rows,
    saved.filter((r) => supplierKey(r.name) === supplierKey(name)),
  )[0];
  const { data: access } = useAccess();
  const canEdit =
    !!access?.isAdmin || !!access?.permissions.some((p) => p.module === "chalans" && p.can_edit);
  const [editing, setEditing] = useState(false);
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
        {canEdit && s && !editing && (
          <Button variant="outline" className="print-hidden" onClick={() => setEditing(true)}>
            <Pencil />
            এডিট
          </Button>
        )}
      </div>
      {editing && s && (
        <SupplierEditor supplier={s} chalans={rows.length} onClose={() => setEditing(false)} />
      )}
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

/** Change the supplier's নাম / ঠিকানা / ফোন on all of its chalans. */
function SupplierEditor({
  supplier,
  chalans,
  onClose,
}: {
  supplier: { name: string; address: string; phone: string };
  chalans: number;
  onClose: () => void;
}) {
  const save = useServerFn(updateSupplier);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState(supplier.name);
  const [address, setAddress] = useState(supplier.address);
  const [phone, setPhone] = useState(supplier.phone);
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return void toast.error("সাপ্লাইয়ারের নাম দিন");
    setBusy(true);
    try {
      const result = await save({ data: { oldName: supplier.name, name, address, phone } });
      await cache.invalidateQueries({ queryKey: ["chalans"] });
      await cache.invalidateQueries({ queryKey: ["saved-suppliers"] });
      void cache.invalidateQueries({ queryKey: ["chalan"] });
      void cache.invalidateQueries({ queryKey: ["advance"] });
      toast.success(
        result.chalans
          ? `সাপ্লাইয়ারের তথ্য সংরক্ষণ হয়েছে (${bn(result.chalans)}টি চালানে)`
          : "সাপ্লাইয়ারের তথ্য সংরক্ষণ হয়েছে",
      );
      if (result.recalculated > 0)
        toast.warning(
          `${bn(result.recalculated)}টি পুরনো চালানের পাকা টাকা বর্তমান নিয়মে নতুন করে হিসাব হয়েছে`,
          { duration: 15000 },
        );
      onClose();
      if (result.name !== supplier.name)
        void navigate({
          to: "/supplier-ledger/$name",
          params: { name: result.name },
          replace: true,
        });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "সংরক্ষণ হয়নি");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      className="print-hidden mt-5 grid gap-3 rounded-lg border border-primary/40 bg-card p-5 sm:grid-cols-3"
    >
      <label className="grid gap-1 text-sm">
        নাম
        <input
          className="simple-input"
          aria-label="সাপ্লাইয়ারের নাম"
          maxLength={100}
          value={name}
          disabled={busy}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="grid gap-1 text-sm">
        ঠিকানা
        <input
          className="simple-input"
          aria-label="সাপ্লাইয়ারের ঠিকানা"
          maxLength={300}
          value={address}
          disabled={busy}
          onChange={(e) => setAddress(e.target.value)}
        />
      </label>
      <label className="grid gap-1 text-sm">
        ফোন
        <input
          className="simple-input"
          aria-label="সাপ্লাইয়ারের ফোন"
          inputMode="tel"
          maxLength={30}
          value={phone}
          disabled={busy}
          onChange={(e) => setPhone(e.target.value)}
        />
      </label>
      <p className="text-xs text-muted-foreground sm:col-span-3">
        এই সাপ্লাইয়ারের {bn(chalans)}টি চালানেই নাম, ঠিকানা ও ফোন বদলে যাবে; টাকার হিসাব একই থাকবে।
        অন্য সাপ্লাইয়ারের নাম দিলে দুজন এক খতিয়ানে চলে যাবে।
      </p>
      <div className="flex gap-2 sm:col-span-3">
        <Button type="submit" disabled={busy}>
          {busy ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ"}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          বাতিল
        </Button>
      </div>
    </form>
  );
}
