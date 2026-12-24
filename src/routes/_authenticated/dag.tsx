import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState, type FormEvent, type Ref } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BuyerDetailsEditor } from "@/components/buyer-details-editor";
import { PaymentEditor } from "@/components/payment-editor";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Workspace, useAccess } from "@/components/workspace";
import { chalanHead } from "@/lib/chalan-queries";
import { amount, bn, dhakaDate } from "@/lib/chalan-schema";
import {
  OLD_SLOTS,
  oldSlots,
  applyPaymentToEntries,
  computeDag,
  money,
  normalizeBuyerName,
  type DagRow,
} from "@/lib/dag";
import { dagLinesOptions, dagOptions, oldDuesOptions } from "@/lib/dag-queries";
import { CASH_SALE_NOTE } from "@/lib/chalan-cash";
import {
  addPayment,
  deletePayment,
  getDag,
  removeOldDue,
  saveNonrefundable,
  saveOldDue,
} from "@/lib/dag.functions";
import { hideBuyer } from "@/lib/buyers.functions";
import { askConfirm } from "@/components/confirm-dialog";
import { androidBridge, dataUriBase64 } from "@/lib/android-bridge";

type DagQueryData = Awaited<ReturnType<typeof getDag>>;

export const Route = createFileRoute("/_authenticated/dag")({
  validateSearch: (search: Record<string, unknown>): { date?: string } =>
    typeof search["date"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(search["date"])
      ? { date: search["date"] }
      : {},
  loaderDeps: ({ search }) => ({ date: search.date }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(dagOptions(deps.date ?? dhakaDate())),
  head: () => chalanHead("দাগ", "পাইকারদের দৈনিক নতুন, পুরাতন, জমা ও অবশিষ্ট হিসাব।"),
  component: DagPage,
});

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const short = (date: string) => bn(Number(date.slice(8))) + "/" + bn(Number(date.slice(5, 7)));

function DagPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const date = search.date ?? dhakaDate();
  const { data } = useSuspenseQuery(dagOptions(date));
  const { data: access } = useAccess();
  const canPay =
    !!access?.isAdmin ||
    !!access?.permissions.some((p) => p.module === "dues" && (p.can_create || p.can_edit));
  const canEditDues =
    !!access?.isAdmin || !!access?.permissions.some((p) => p.module === "dues" && p.can_edit);
  const [query, setQuery] = useState("");
  const [hideZero, setHideZero] = useState(false);
  const [open, setOpen] = useState<{
    buyerId: string;
    view: "row" | "fresh" | "old" | "addOld";
    from?: string;
    to?: string;
  }>();
  const active = data.buyers.filter((b) => b.active);
  const { rows } = computeDag(
    active.map((b) => b.id),
    data.entries,
    date,
  );
  const nameOf = new Map(data.buyers.map((b) => [b.id, b.name]));
  const visible = rows.filter(
    (row) =>
      (!hideZero ||
        row.total !== 0 ||
        row.paidToday !== 0 ||
        (data.nonrefundable[row.buyerId] ?? 0) !== 0) &&
      normalizeBuyerName(nameOf.get(row.buyerId) ?? "").includes(normalizeBuyerName(query)),
  );
  const sum = (pick: (row: DagRow) => number) => visible.reduce((s, r) => s + pick(r), 0);
  const nonrefundableOf = (buyerId: string) => data.nonrefundable[buyerId] ?? 0;
  const go = (next: string) => void navigate({ search: { date: next } });
  const selected = open && rows.find((r) => r.buyerId === open.buyerId);

  return (
    <Workspace title="দাগ" module="dues">
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="আগের দিন"
          onClick={() => go(shift(date, -1))}
        >
          <ChevronLeft />
        </Button>
        <input
          type="date"
          aria-label="তারিখ"
          className="simple-input min-w-0 max-w-[220px] flex-1"
          value={date}
          onChange={(e) => e.target.value && go(e.target.value)}
        />
        <Button
          variant="outline"
          size="icon"
          aria-label="পরের দিন"
          onClick={() => go(shift(date, 1))}
        >
          <ChevronRight />
        </Button>
        {date !== dhakaDate() && (
          <Button variant="ghost" onClick={() => go(dhakaDate())}>
            আজ
          </Button>
        )}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {[
          ["আজকের মোট নতুন", sum((r) => r.fresh)],
          ["মোট জমা", sum((r) => r.paidToday)],
          ["মোট অবশিষ্ট", sum((r) => r.remaining)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-border bg-card p-4">
            <div className="text-sm text-muted-foreground">{label}</div>
            <strong className="mt-1 block text-xl">৳ {money(Number(value))}</strong>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <label className="relative w-full max-w-sm">
          <input
            className="simple-input pr-10"
            aria-label="পাইকার খুঁজুন"
            placeholder="পাইকারের নাম"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Search className="absolute right-3 top-3 size-5 text-muted-foreground" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={hideZero}
            onChange={(e) => setHideZero(e.target.checked)}
          />
          শূন্য সারি লুকান
        </label>
      </div>
      <div className="mt-4 max-h-[70vh] overflow-auto rounded-lg border border-border">
        <table className="w-full min-w-[1250px] border-collapse text-sm" data-stack>
          <thead className="sticky top-0 z-20 bg-muted">
            <tr>
              <th className="sticky left-0 z-30 bg-muted p-3 text-left">নাম</th>
              <th className="p-3 text-right">নতুন</th>
              {Array.from({ length: OLD_SLOTS }, (_, i) => (
                <th
                  key={i}
                  className="whitespace-nowrap p-3 text-right"
                  title={
                    i === OLD_SLOTS - 1
                      ? "এই পাইকারের ষষ্ঠ ও তার পরের সব পুরোনো বাকি"
                      : "এই পাইকারের পুরোনো বাকি, পুরোনো থেকে নতুন ক্রমে"
                  }
                >
                  পুরাতন {bn(i + 1)}
                </th>
              ))}
              <th className="p-3 text-right">মোট</th>
              <th className="p-3 text-right">জমা</th>
              <th className="p-3 text-right">অবশিষ্ট</th>
              <th
                className="p-3 text-right"
                title="নতুন থেকে বিয়োগ হয় এবং আয় ব্যয়ের অফের কলামে যায়"
              >
                অফেরতযোগ্য
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr
                key={row.buyerId}
                className="cursor-pointer border-t border-border hover:bg-muted/50"
                onClick={() => setOpen({ buyerId: row.buyerId, view: "row" })}
              >
                <td className="sticky left-0 z-10 bg-card p-3">
                  <Link
                    to="/dues/$id"
                    params={{ id: row.buyerId }}
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {nameOf.get(row.buyerId)}
                  </Link>
                  {row.paidToday > 0 && (
                    <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">
                      জমা
                    </span>
                  )}
                  {access?.isAdmin && (
                    <DeleteBuyerButton
                      buyerId={row.buyerId}
                      buyerName={nameOf.get(row.buyerId) ?? "পাইকার"}
                      compact
                    />
                  )}
                </td>
                <td className="p-1 text-right">
                  {row.fresh ? (
                    <button
                      type="button"
                      className="min-h-11 w-full px-2 text-right font-semibold text-primary underline-offset-4 hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen({ buyerId: row.buyerId, view: "fresh" });
                      }}
                    >
                      {money(row.fresh)}
                    </button>
                  ) : (
                    <span className="px-2 text-muted-foreground">—</span>
                  )}
                </td>
                {oldSlots(row.old).map((slot, i, slots) => (
                  <td key={i} className="p-1 text-right">
                    {!slot && canPay && slots.indexOf(null) === i ? (
                      <button
                        type="button"
                        className="ml-auto flex size-11 items-center justify-center rounded-md text-primary hover:bg-primary/10"
                        aria-label={`${nameOf.get(row.buyerId)} পুরাতন দাগ যোগ`}
                        title="পুরাতন দাগ হাতে যোগ করুন"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen({ buyerId: row.buyerId, view: "addOld" });
                        }}
                      >
                        <Plus size={18} />
                      </button>
                    ) : slot ? (
                      <button
                        type="button"
                        className="min-h-11 w-full whitespace-nowrap px-2 text-right text-primary underline-offset-4 hover:underline"
                        aria-label={`${nameOf.get(row.buyerId)} পুরাতন ${bn(i + 1)}: ${short(slot.from)}${slot.to !== slot.from ? `–${short(slot.to)}` : ""}, ${money(slot.amount)} টাকা`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen({
                            buyerId: row.buyerId,
                            view: "fresh",
                            from: slot.from,
                            to: slot.to,
                          });
                        }}
                      >
                        <span className="block font-semibold">{money(slot.amount)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {short(slot.from)}
                          {slot.to !== slot.from && ` – ${short(slot.to)}`}
                        </span>
                      </button>
                    ) : (
                      <span className="px-2 text-muted-foreground">—</span>
                    )}
                  </td>
                ))}
                <td className="p-3 text-right font-semibold">{money(row.total)}</td>
                <td className="p-2 text-right">
                  {row.paidToday > 0 && (
                    <div className="mb-1 px-1 font-semibold">{money(row.paidToday)}</div>
                  )}
                  {canPay ? (
                    <QuickPayment
                      buyerId={row.buyerId}
                      buyerName={nameOf.get(row.buyerId) ?? "পাইকার"}
                      date={date}
                    />
                  ) : (
                    !row.paidToday && ""
                  )}
                </td>
                <td className="p-3 text-right font-bold">{money(row.remaining)}</td>
                <td className="p-2 text-right">
                  {canPay ? (
                    <NonrefundableCell
                      buyerId={row.buyerId}
                      buyerName={nameOf.get(row.buyerId) ?? "পাইকার"}
                      date={date}
                      saved={nonrefundableOf(row.buyerId)}
                    />
                  ) : nonrefundableOf(row.buyerId) ? (
                    <span className="px-2 font-semibold">
                      {money(nonrefundableOf(row.buyerId))}
                    </span>
                  ) : (
                    <span className="px-2 text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="sticky bottom-0 z-20 bg-muted font-bold">
            <tr>
              <td className="sticky left-0 z-30 bg-muted p-3">মোট</td>
              <td className="p-3 text-right">{money(sum((r) => r.fresh))}</td>
              {Array.from({ length: OLD_SLOTS }, (_, i) => (
                <td key={i} className="p-3 text-right">
                  {money(sum((r) => oldSlots(r.old)[i]?.amount ?? 0))}
                </td>
              ))}
              <td className="p-3 text-right">{money(sum((r) => r.total))}</td>
              <td className="p-3 text-right">{money(sum((r) => r.paidToday))}</td>
              <td className="p-3 text-right">{money(sum((r) => r.remaining))}</td>
              <td className="p-3 text-right">{money(sum((r) => nonrefundableOf(r.buyerId)))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Sheet open={!!open} onOpenChange={(v) => !v && setOpen(undefined)}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
          {open && selected && (
            <>
              <SheetHeader>
                <SheetTitle>{nameOf.get(open.buyerId)}</SheetTitle>
              </SheetHeader>
              {open.view === "addOld" ? (
                <OldDueForm
                  buyerId={open.buyerId}
                  dagDate={date}
                  onDone={() => setOpen(undefined)}
                />
              ) : open.view === "fresh" ? (
                <FreshLines
                  buyerId={open.buyerId}
                  buyerName={nameOf.get(open.buyerId) ?? "পাইকার"}
                  from={open.from ?? date}
                  to={open.to ?? date}
                  dagDate={date}
                  canEdit={canEditDues}
                  isAdmin={!!access?.isAdmin}
                />
              ) : open.view === "old" ? (
                <OldAccounts
                  row={selected}
                  onPick={(d) => setOpen({ buyerId: open.buyerId, view: "fresh", from: d, to: d })}
                />
              ) : (
                <RowDetail
                  row={selected}
                  buyer={data.buyers.find((b) => b.id === open.buyerId)!}
                  date={date}
                  canPay={canPay}
                  isAdmin={!!access?.isAdmin}
                  payments={data.payments.filter((p) => p.buyer_id === open.buyerId)}
                  onDeleted={() => setOpen(undefined)}
                  onAddOld={() => setOpen({ buyerId: open.buyerId, view: "addOld" })}
                />
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
    </Workspace>
  );
}

/**
 * Owner only: removes a buyer from দাগ and the পাইকার list after a warning. Nothing is deleted from
 * the database (hide_buyer sets hidden_at), so chalans, জমা and আয় ব্যয় stay as they are.
 */
function DeleteBuyerButton({
  buyerId,
  buyerName,
  compact = false,
  onDeleted,
}: {
  buyerId: string;
  buyerName: string;
  compact?: boolean;
  onDeleted?: () => void;
}) {
  const hide = useServerFn(hideBuyer);
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function run() {
    if (
      !(await askConfirm({
        title: `সতর্কতা: আপনি "${buyerName}" পাইকারকে ডিলিট করছেন`,
        description:
          "দাগ পেজ ও পাইকারের প্রোফাইল আর দেখা যাবে না। তার চালান, জমা ও আয় ব্যয়ের হিসাব অক্ষত থাকবে, কোনো টাকা কমবে না।",
        confirmLabel: "হ্যাঁ, ডিলিট করুন",
      }))
    )
      return;
    setBusy(true);
    try {
      await hide({ data: { id: buyerId } });
      onDeleted?.();
      await cache.invalidateQueries({ queryKey: ["dag"] });
      void cache.invalidateQueries({ queryKey: ["buyers"] });
      void cache.invalidateQueries({ queryKey: ["buyer"] });
      toast.success(`${buyerName}-কে ডিলিট করা হয়েছে`);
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
      size={compact ? "sm" : "default"}
      className={`text-destructive ${compact ? "ml-2 h-8 px-2 align-middle" : ""}`}
      disabled={busy}
      aria-label={`${buyerName} ডিলিট`}
      title="পাইকার ডিলিট"
      onClick={(event) => {
        event.stopPropagation();
        void run();
      }}
    >
      <UserX />
      {compact ? "ডিলিট" : "পাইকার ডিলিট"}
    </Button>
  );
}

function QuickPayment({
  buyerId,
  buyerName,
  date,
}: {
  buyerId: string;
  buyerName: string;
  date: string;
}) {
  const add = useServerFn(addPayment);
  const cache = useQueryClient();
  const [value, setValue] = useState("");
  const [cashSale, setCashSale] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const sum = amount(value);
    if (!(sum > 0)) {
      toast.error("টাকার অঙ্ক দিন");
      return;
    }
    setBusy(true);
    // Ticked: the জমা is that day's নগদ বিক্রি on the ম্যানাজার page, not পুর্বের জের আদায়.
    const note = cashSale ? CASH_SALE_NOTE : "";
    const key = dagOptions(date).queryKey;
    await cache.cancelQueries({ queryKey: key, exact: true });
    const previous = cache.getQueryData<DagQueryData>(key);
    const payment = {
      id: `pending-${Date.now()}`,
      buyer_id: buyerId,
      date,
      amount: sum,
      note,
      created_at: new Date().toISOString(),
    };
    cache.setQueryData<DagQueryData>(key, (current) =>
      current
        ? {
            ...current,
            entries: applyPaymentToEntries(current.entries, buyerId, date, sum),
            payments: [...current.payments, payment],
          }
        : current,
    );
    try {
      await add({ data: { buyerId, date, amount: sum, note } });
      setValue("");
      setCashSale(false);
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["dag"] }),
        cache.invalidateQueries({ queryKey: ["buyers"] }),
        cache.invalidateQueries({ queryKey: ["buyer"] }),
        // দাগ জমা feeds পুরো দিনের হিসাব (নগদ বিক্রি or পুর্বের জের আদায়).
        cache.invalidateQueries({ queryKey: ["advance"] }),
      ]);
      toast.success(note ? "জমা যোগ হয়েছে — আজকের নগদ বিক্রিতে যাবে" : "জমা যোগ হয়েছে");
    } catch (err) {
      cache.setQueryData(key, previous);
      toast.error(err instanceof Error ? err.message : "জমা যোগ করা যায়নি");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      onClick={(event) => event.stopPropagation()}
      className="flex items-center justify-end gap-1"
    >
      <div className="w-28 shrink-0">
        <input
          className="simple-input h-9 min-h-9 min-w-0 px-2 py-1 text-right"
          inputMode="decimal"
          aria-label={`${buyerName}-এর জমার টাকা`}
          placeholder="টাকা"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={busy}
        />
      </div>
      <Button
        type="submit"
        size="sm"
        className="h-9 shrink-0 px-3"
        disabled={busy}
        aria-label={`${buyerName}-এর জমা যোগ করুন`}
      >
        {busy ? "হচ্ছে…" : "জমা"}
      </Button>
      <label
        className="flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap text-xs"
        title="টিক দিলে এই জমা ম্যানাজার পেজের আজকের নগদ বিক্রিতে যাবে"
      >
        <input
          type="checkbox"
          className="h-4 w-4 accent-primary"
          aria-label={`${buyerName}-এর জমা নগদ বিক্রি`}
          checked={cashSale}
          disabled={busy}
          onChange={(event) => setCashSale(event.target.checked)}
        />
        নগদ বিক্রি
      </label>
    </form>
  );
}

/** অফেরতযোগ্য for one buyer on one day: saved when the box loses focus or on Enter; empty clears it. */
function NonrefundableCell({
  buyerId,
  buyerName,
  date,
  saved,
}: {
  buyerId: string;
  buyerName: string;
  date: string;
  saved: number;
}) {
  const save = useServerFn(saveNonrefundable);
  const cache = useQueryClient();
  const shown = saved ? String(saved) : "";
  const display = saved ? money(saved) : "";
  const [value, setValue] = useState(shown);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const cancelled = useRef(false);

  async function commit() {
    setEditing(false);
    if (cancelled.current) {
      cancelled.current = false;
      setValue(shown);
      return;
    }
    const next = value.trim() === "" ? 0 : amount(value);
    if (!Number.isFinite(next) || next < 0) {
      toast.error("সঠিক টাকার অঙ্ক দিন");
      setValue(shown);
      return;
    }
    if (next === saved) {
      setValue(shown);
      return;
    }
    setBusy(true);
    const key = dagOptions(date).queryKey;
    const previous = cache.getQueryData<DagQueryData>(key);
    cache.setQueryData<DagQueryData>(key, (current) =>
      current
        ? { ...current, nonrefundable: { ...current.nonrefundable, [buyerId]: next } }
        : current,
    );
    try {
      await save({ data: { buyerId, date, amount: next } });
      setValue(next ? String(next) : "");
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["dag"] }),
        cache.invalidateQueries({ queryKey: ["buyers", buyerId] }),
        cache.invalidateQueries({ queryKey: ["expenses"] }),
        cache.invalidateQueries({ queryKey: ["expense-year"] }),
        cache.invalidateQueries({ queryKey: ["dashboard"], refetchType: "none" }),
      ]);
    } catch (err) {
      cache.setQueryData(key, previous);
      setValue(shown);
      toast.error(err instanceof Error ? err.message : "অফেরতযোগ্য সংরক্ষণ করা যায়নি");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ml-auto w-32" onClick={(event) => event.stopPropagation()}>
      <input
        className="simple-input h-9 min-h-9 min-w-0 px-2 py-1 text-right"
        inputMode="decimal"
        aria-label={`${buyerName}-এর অফেরতযোগ্য`}
        placeholder="টাকা"
        value={editing || busy ? value : display}
        disabled={busy}
        onClick={(event) => event.stopPropagation()}
        onFocus={() => {
          setValue(shown);
          setEditing(true);
        }}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            cancelled.current = true;
            event.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}

function FreshLines({
  buyerId,
  buyerName,
  from,
  to,
  dagDate,
  canEdit,
  isAdmin,
}: {
  buyerId: string;
  buyerName: string;
  from: string;
  to: string;
  dagDate: string;
  canEdit: boolean;
  isAdmin: boolean;
}) {
  const { data, isPending } = useQuery(dagLinesOptions(buyerId, from, to));
  const { data: hand = [] } = useQuery(oldDuesOptions(buyerId, from, to));
  const [busy, setBusy] = useState(false);
  const statement = useRef<HTMLDivElement>(null);
  if (isPending) return <p className="p-4">লোড হচ্ছে…</p>;
  const lines = data ?? [];
  async function downloadPdf() {
    if (!statement.current) return;
    setBusy(true);
    try {
      const { renderStatementPdf } = await import("@/lib/chalan-pdf");
      const pdf = await renderStatementPdf(statement.current);
      // Bengali letters get lost in some browsers' download names, so the name is plain ASCII.
      const fileName = `dag-${from === to ? from : `${from}_${to}`}-${buyerId.slice(0, 6)}.pdf`;
      const app = androidBridge();
      if (app) app.savePdf(dataUriBase64(pdf.output("datauristring")), fileName);
      else {
        const url = URL.createObjectURL(pdf.output("blob"));
        const link = Object.assign(document.createElement("a"), { href: url, download: fileName });
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PDF তৈরি করা যায়নি");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="overflow-x-auto p-4">
      {(lines.length > 0 || hand.length > 0) && (
        <div className="mb-4 flex justify-end">
          <Button variant="outline" disabled={busy} onClick={() => void downloadPdf()}>
            <Download />
            {busy ? "PDF তৈরি হচ্ছে…" : "PDF ডাউনলোড"}
          </Button>
        </div>
      )}
      <div className="invoice-export-stage" aria-hidden="true">
        <DagStatement
          ref={statement}
          buyerName={buyerName}
          from={from}
          to={to}
          lines={lines}
          hand={hand}
        />
      </div>
      {hand.length > 0 && (
        <HandOldDues
          buyerId={buyerId}
          dues={hand}
          dagDate={dagDate}
          canEdit={canEdit}
          isAdmin={isAdmin}
        />
      )}
      {((data ?? []).length > 0 || hand.length === 0) && (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            দর বা নতুন হিসাব বদলাতে চালান খুলে সম্পাদনা করুন।
          </p>
          <table className="data-table min-w-[560px]">
            <thead>
              <tr>
                {["চালান", "বিক্রেতা", "মাছ", "ওজন", "দর", "টাকা"].map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((line, i) => (
                <tr key={`${line.chalan_id}-${i}`}>
                  <td>
                    <Link
                      to="/chalans/$id"
                      params={{ id: line.chalan_id }}
                      className="font-semibold text-primary underline"
                    >
                      {line.number === null ? "খুলুন" : bn(line.number)}
                    </Link>
                  </td>
                  <td>{line.supplier_name}</td>
                  <td>{line.fish}</td>
                  <td>{bn(line.weight)} কেজি</td>
                  <td>৳ {bn(line.rate)}</td>
                  <td className="font-semibold">৳ {money(line.exact)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

function OldAccounts({ row, onPick }: { row: DagRow; onPick: (date: string) => void }) {
  const dates = Object.entries(row.old).sort((a, b) => a[0].localeCompare(b[0]));
  return (
    <div className="space-y-3 p-4">
      <p className="text-sm text-muted-foreground">
        {bn(dates.length)}টি পুরাতন হিসাব — যেকোনো তারিখে ক্লিক করলে সেই তারিখের চালান খুলবে।
      </p>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {dates.map(([d, v]) => (
          <li key={d}>
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 p-3 text-left hover:bg-muted/50"
              onClick={() => onPick(d)}
            >
              <span className="font-semibold">{short(d)}</span>
              <span className="font-semibold text-primary">৳ {money(v)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between rounded-lg bg-muted p-3 font-bold">
        <span>মোট পুরাতন</span>
        <span>৳ {money(row.oldSum)}</span>
      </div>
    </div>
  );
}

function RowDetail({
  row,
  buyer,
  date,
  canPay,
  isAdmin,
  payments,
  onDeleted,
  onAddOld,
}: {
  row: DagRow;
  buyer: { id: string; name: string; address: string; phone: string };
  date: string;
  canPay: boolean;
  isAdmin: boolean;
  payments: Array<{ id: string; amount: number; note: string }>;
  onDeleted: () => void;
  onAddOld: () => void;
}) {
  const add = useServerFn(addPayment);
  const remove = useServerFn(deletePayment);
  const cache = useQueryClient();
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    await cache.invalidateQueries({ queryKey: ["dag"] });
    void cache.invalidateQueries({ queryKey: ["buyers"] });
    void cache.invalidateQueries({ queryKey: ["buyer"] });
    void cache.invalidateQueries({ queryKey: ["chalan-cash"] });
    void cache.invalidateQueries({ queryKey: ["advance"] });
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const sum = amount(value);
    if (!(sum > 0)) {
      toast.error("টাকার অঙ্ক দিন");
      return;
    }
    setBusy(true);
    try {
      await add({ data: { buyerId: row.buyerId, date, amount: sum, note } });
      setValue("");
      setNote("");
      await refresh();
      toast.success("জমা যোগ হয়েছে");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "জমা যোগ করা যায়নি");
    } finally {
      setBusy(false);
    }
  }
  async function del(id: string) {
    try {
      await remove({ data: { id } });
      await refresh();
      toast.success("জমা মুছে ফেলা হয়েছে");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "মুছা যায়নি");
    }
  }
  const lines: Array<[string, number]> = [
    ["নতুন", row.fresh],
    ...Object.entries(row.old)
      .sort()
      .map(([d, v]): [string, number] => [`পুরাতন ${short(d)}`, v]),
    ...(row.credit ? [["আগের অগ্রিম জমা", -row.credit] as [string, number]] : []),
    ["মোট", row.total],
    ["জমা", row.paidToday],
    ["অবশিষ্ট", row.remaining],
  ];
  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">
          {buyer.address || "ঠিকানা দেওয়া হয়নি"}
        </span>
        <span className="flex flex-wrap gap-2">
          <BuyerDetailsEditor buyer={buyer} />
          {canPay && (
            <Button variant="outline" onClick={onAddOld}>
              <Plus />
              পুরাতন দাগ যোগ
            </Button>
          )}
          {isAdmin && (
            <DeleteBuyerButton buyerId={buyer.id} buyerName={buyer.name} onDeleted={onDeleted} />
          )}
        </span>
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
        {lines.map(([label, v]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-semibold">৳ {money(v)}</dd>
          </div>
        ))}
      </dl>
      {payments.length > 0 && (
        <ul className="space-y-2">
          {payments.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between rounded-md border border-border p-2"
            >
              <span>
                ৳ {money(p.amount)}{" "}
                {p.note && <span className="text-muted-foreground">— {p.note}</span>}
              </span>
              <span className="flex shrink-0 items-center">
                <PaymentEditor payment={{ ...p, date }} />
                {isAdmin && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="জমা মুছুন"
                    onClick={() => void del(p.id)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {canPay && (
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
          <input
            className="simple-input"
            inputMode="decimal"
            aria-label="জমার টাকা"
            placeholder="জমার টাকা"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <input
            className="simple-input"
            aria-label="নোট"
            placeholder="নোট (ঐচ্ছিক)"
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit" disabled={busy}>
            {busy ? "যোগ হচ্ছে…" : "জমা যোগ"}
          </Button>
        </form>
      )}
    </div>
  );
}

const refreshDag = (cache: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    cache.invalidateQueries({ queryKey: ["dag"] }),
    cache.invalidateQueries({ queryKey: ["buyers"] }),
    cache.invalidateQueries({ queryKey: ["buyer"] }),
  ]);

/**
 * পুরাতন দাগ typed by hand (an old due from before the app, or one missed on a chalan): a past date
 * and an amount. It shows in the পুরাতন columns like that day's chalan sales and counts in মোট /
 * অবশিষ্ট, the খতিয়ান and the sheet. With `due`, edits that one.
 */
function OldDueForm({
  buyerId,
  dagDate,
  due,
  onDone,
}: {
  buyerId: string;
  dagDate: string;
  due?: { id: string; date: string; amount: number; note: string };
  onDone: () => void;
}) {
  const save = useServerFn(saveOldDue);
  const cache = useQueryClient();
  const latest = shift(dagDate, -1);
  const [day, setDay] = useState(due?.date ?? latest);
  const [value, setValue] = useState(due ? String(due.amount) : "");
  const [note, setNote] = useState(due?.note ?? "");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const sum = amount(value);
    if (!(sum > 0)) return void toast.error("টাকার অঙ্ক দিন");
    if (!day || day > latest)
      return void toast.error(`তারিখ ${short(dagDate)}-এর আগের হতে হবে, তবেই পুরাতনে দেখাবে`);
    setBusy(true);
    try {
      await save({ data: { id: due?.id, buyerId, date: day, amount: sum, note } });
      await refreshDag(cache);
      toast.success(due ? "পুরাতন দাগ সম্পাদনা হয়েছে" : "পুরাতন দাগ যোগ হয়েছে");
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "সংরক্ষণ করা যায়নি");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      className="grid gap-3 p-4 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end"
    >
      {!due && <p className="text-sm text-muted-foreground sm:col-span-4">পুরাতন দাগ হাতে যোগ</p>}
      <label className="field-label">
        তারিখ
        <input
          type="date"
          aria-label="পুরাতন দাগের তারিখ"
          className="simple-input mt-2"
          max={latest}
          value={day}
          onChange={(e) => setDay(e.target.value)}
          required
        />
      </label>
      <label className="field-label">
        টাকা
        <input
          aria-label="পুরাতন দাগের টাকা"
          inputMode="decimal"
          className="simple-input mt-2"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus={!due}
          required
        />
      </label>
      <label className="field-label">
        নোট (ইচ্ছা হলে)
        <input
          aria-label="পুরাতন দাগের নোট"
          className="simple-input mt-2"
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <span className="flex gap-2">
        <Button type="submit" disabled={busy}>
          সংরক্ষণ
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          বাতিল
        </Button>
      </span>
    </form>
  );
}

/** The hand-typed পুরাতন দাগ in a চালান-lines view, with এডিট (দাগ edit) and ডিলিট (owner). */
function HandOldDues({
  buyerId,
  dues,
  dagDate,
  canEdit,
  isAdmin,
}: {
  buyerId: string;
  dues: Array<{ id: string; date: string; amount: number; note: string }>;
  dagDate: string;
  canEdit: boolean;
  isAdmin: boolean;
}) {
  const remove = useServerFn(removeOldDue);
  const cache = useQueryClient();
  const [editing, setEditing] = useState<string>();
  async function del(due: { id: string; date: string; amount: number }) {
    const ok = await askConfirm({
      title: "পুরাতন দাগ মুছে ফেলবেন?",
      description: `${short(due.date)} — ৳${money(due.amount)}। পাইকারের বাকি থেকে এই টাকা সরে যাবে।`,
      confirmLabel: "হ্যাঁ, মুছুন",
    });
    if (!ok) return;
    try {
      await remove({ data: { id: due.id } });
      await refreshDag(cache);
      toast.success("পুরাতন দাগ মুছে ফেলা হয়েছে");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "মুছা যায়নি");
    }
  }
  return (
    <section className="mb-5">
      <h3 className="mb-2 font-semibold">হাতে লেখা পুরাতন দাগ</h3>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {dues.map((due) =>
          editing === due.id ? (
            <li key={due.id}>
              <OldDueForm
                buyerId={buyerId}
                dagDate={dagDate}
                due={due}
                onDone={() => setEditing(undefined)}
              />
            </li>
          ) : (
            <li key={due.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <span>
                <span className="font-semibold">{short(due.date)}</span>
                {due.note && <span className="ml-2 text-muted-foreground">{due.note}</span>}
              </span>
              <span className="flex items-center gap-1">
                <span className="mr-2 font-semibold text-primary">৳ {money(due.amount)}</span>
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`পুরাতন দাগ ${short(due.date)} এডিট`}
                    onClick={() => setEditing(due.id)}
                  >
                    <Pencil size={16} />
                  </Button>
                )}
                {isAdmin && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    aria-label={`পুরাতন দাগ ${short(due.date)} ডিলিট`}
                    onClick={() => void del(due)}
                  >
                    <Trash2 size={16} />
                  </Button>
                )}
              </span>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

const longDate = (d: string) =>
  `${bn(Number(d.slice(8)))}/${bn(Number(d.slice(5, 7)))}/${bn(Number(d.slice(0, 4)))}`;

/** The PDF page of a দাগ চালান-lines view: always a full table, whatever the screen size. */
function DagStatement({
  ref,
  buyerName,
  from,
  to,
  lines,
  hand,
}: {
  ref: Ref<HTMLDivElement>;
  buyerName: string;
  from: string;
  to: string;
  lines: Array<{
    chalan_id: string;
    date: string;
    number: number | null;
    supplier_name: string;
    fish: string;
    weight: number;
    rate: number;
    exact: number;
  }>;
  hand: Array<{ id: string; date: string; amount: number; note: string }>;
}) {
  const cell = { border: "1px solid #bac9cc", padding: "8px 10px", textAlign: "left" } as const;
  const right = { ...cell, textAlign: "right" } as const;
  const total = lines.reduce((s, l) => s + l.exact, 0) + hand.reduce((s, h) => s + h.amount, 0);
  const kg = lines.reduce((s, l) => s + l.weight, 0);
  const multiDay = from !== to || hand.some((h) => h.date !== from);
  return (
    <div
      ref={ref}
      style={{ width: 794, padding: 32, background: "#ffffff", color: "#172e38", fontSize: 16 }}
    >
      <div style={{ textAlign: "center", fontSize: 24, fontWeight: 700 }}>ডাঃ সনেট মাছের আড়ৎ</div>
      <div style={{ textAlign: "center", marginTop: 4, fontSize: 18 }}>দাগ — চালানের হিসাব</div>
      <div style={{ display: "flex", justifyContent: "space-between", margin: "20px 0 12px" }}>
        <span>
          পাইকার: <strong>{buyerName}</strong>
        </span>
        <span>
          তারিখ:{" "}
          <strong>{from === to ? longDate(from) : `${longDate(from)} — ${longDate(to)}`}</strong>
        </span>
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ background: "#eef4f4" }}>
            {[...(multiDay ? ["তারিখ"] : []), "চালান", "বিক্রেতা", "মাছ", "ওজন", "দর", "টাকা"].map(
              (h, i, all) => (
                <th key={h} style={i >= all.length - 3 ? right : cell}>
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {[
            ...hand.map((h) => ({ date: h.date, hand: h, line: undefined })),
            ...lines.map((l) => ({ date: l.date, hand: undefined, line: l })),
          ]
            .sort((x, y) => x.date.localeCompare(y.date))
            .map(({ hand: h, line: l }, i) =>
              h ? (
                <tr key={h.id}>
                  {multiDay && <td style={cell}>{longDate(h.date)}</td>}
                  <td style={cell} colSpan={5}>
                    পুরাতন দাগ (হাতে লেখা){h.note ? ` — ${h.note}` : ""}
                  </td>
                  <td style={right}>৳ {money(h.amount)}</td>
                </tr>
              ) : l ? (
                <tr key={`${l.chalan_id}-${i}`}>
                  {multiDay && <td style={cell}>{longDate(l.date)}</td>}
                  <td style={cell}>{l.number === null ? "—" : bn(l.number)}</td>
                  <td style={cell}>{l.supplier_name}</td>
                  <td style={cell}>{l.fish}</td>
                  <td style={right}>{bn(l.weight)} কেজি</td>
                  <td style={right}>৳ {bn(l.rate)}</td>
                  <td style={right}>৳ {money(l.exact)}</td>
                </tr>
              ) : null,
            )}
        </tbody>
        <tfoot>
          <tr style={{ background: "#eef4f4", fontWeight: 700 }}>
            <td style={cell} colSpan={multiDay ? 4 : 3}>
              মোট
            </td>
            <td style={right}>{kg ? `${bn(Number(kg.toFixed(3)))} কেজি` : ""}</td>
            <td style={right} />
            <td style={right}>৳ {money(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
