import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Fragment, useRef, useState, type FormEvent, type ReactNode, type Ref } from "react";
import { StatementSheet } from "@/components/statement-sheet";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  History,
  ListChecks,
  UserX,
  Wallet,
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
  buyerHistory,
  computeDag,
  paymentsByBuyer,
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
  saveDagEdit,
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
  const [showPayments, setShowPayments] = useState(false);
  /** জমা ও বাকি sheet: open when set; without a buyer it lists them all to pick from. */
  const [history, setHistory] = useState<{ buyerId?: string | undefined }>();
  const [hideZero, setHideZero] = useState(false);
  const [open, setOpen] = useState<{
    buyerId: string;
    view: "row" | "fresh" | "old" | "addOld" | "addNew";
    from?: string;
    to?: string;
  }>();
  const active = data.buyers.filter((b) => b.active);
  const { rows } = computeDag(
    active.map((b) => b.id),
    data.entries,
    date,
    data.targeted,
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
          className="simple-input min-w-[150px] max-w-[220px] flex-1"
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
        <Button variant="outline" onClick={() => setShowPayments(true)}>
          <ListChecks />
          জমার তালিকা
        </Button>
        <Button variant="outline" onClick={() => setHistory({})}>
          <History />
          জমা ও বাকি
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
        {[
          ["আজকের মোট নতুন", sum((r) => r.fresh)],
          ["মোট জমা", sum((r) => r.paidToday)],
          ["মোট অবশিষ্ট", sum((r) => r.remaining)],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-lg border border-border bg-card p-2.5 sm:p-4">
            <div className="text-xs text-muted-foreground sm:text-sm">{label}</div>
            <strong className="mt-1 block text-sm sm:text-xl">৳ {money(Number(value))}</strong>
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
      <div className="dag-box mt-4 max-h-[70vh] overflow-auto rounded-lg border border-border">
        <table className="dag-table w-full min-w-[1250px] border-collapse text-sm" data-stack>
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
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={`ml-2 h-8 px-2 align-middle ${row.paidToday > 0 ? "border-primary bg-primary/10 text-primary" : ""}`}
                    aria-label={`${nameOf.get(row.buyerId)}-এর জমা ও দাগের হিসাব`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen({ buyerId: row.buyerId, view: "row" });
                    }}
                  >
                    <Wallet />
                    জমা
                  </Button>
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
                <td className="dag-pay p-2 text-right">
                  {row.paidToday > 0 && (
                    <div className="dag-paid mb-1 px-1 font-semibold">{money(row.paidToday)}</div>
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
                <td className="dag-left p-3 text-right font-bold">{money(row.remaining)}</td>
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
              <td className="dag-pay p-3 text-right">{money(sum((r) => r.paidToday))}</td>
              <td className="dag-left p-3 text-right">{money(sum((r) => r.remaining))}</td>
              <td className="p-3 text-right">{money(sum((r) => nonrefundableOf(r.buyerId)))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Sheet open={showPayments} onOpenChange={setShowPayments}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[88dvh] w-full max-w-4xl overflow-y-auto p-3 pt-6 sm:rounded-t-xl sm:p-6"
        >
          <SheetHeader>
            <SheetTitle>জমার তালিকা</SheetTitle>
          </SheetHeader>
          <DayPayments
            date={date}
            payments={data.payments}
            onDate={go}
            canOpen={(id) => rows.some((row) => row.buyerId === id)}
            onOpen={(buyerId) => {
              setShowPayments(false);
              setOpen({ buyerId, view: "row" });
            }}
          />
        </SheetContent>
      </Sheet>
      <Sheet open={!!history} onOpenChange={(v) => !v && setHistory(undefined)}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[88dvh] w-full max-w-4xl overflow-y-auto p-3 pt-6 sm:rounded-t-xl sm:p-6"
        >
          <SheetHeader>
            <SheetTitle>
              {history?.buyerId ? `${nameOf.get(history.buyerId)} — জমা ও বাকি` : "জমা ও বাকি"}
            </SheetTitle>
          </SheetHeader>
          {history && (
            <PaymentHistory
              buyerId={history.buyerId}
              buyers={active}
              rows={rows}
              entries={data.entries}
              date={date}
              onPick={(buyerId) => setHistory({ buyerId })}
            />
          )}
        </SheetContent>
      </Sheet>
      <Sheet open={!!open} onOpenChange={(v) => !v && setOpen(undefined)}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[88dvh] w-full max-w-4xl overflow-y-auto p-3 pt-6 sm:rounded-t-xl sm:p-6"
        >
          {open && selected && (
            <>
              <SheetHeader>
                <SheetTitle>{nameOf.get(open.buyerId)}</SheetTitle>
              </SheetHeader>
              {open.view === "addOld" || open.view === "addNew" ? (
                <OldDueForm
                  buyerId={open.buyerId}
                  dagDate={date}
                  startDate={open.view === "addNew" ? date : shift(date, -1)}
                  onDone={() => setOpen({ buyerId: open.buyerId, view: "row" })}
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
                  edits={data.edits.filter(
                    (e) =>
                      e.buyer_id === open.buyerId &&
                      e.date >= (open.from ?? date) &&
                      e.date <= (open.to ?? date),
                  )}
                />
              ) : open.view === "old" ? (
                <OldAccounts
                  row={selected}
                  onPick={(d) => setOpen({ buyerId: open.buyerId, view: "fresh", from: d, to: d })}
                />
              ) : (
                <RowDetail
                  nonrefundable={nonrefundableOf(open.buyerId)}
                  row={selected}
                  buyer={data.buyers.find((b) => b.id === open.buyerId)!}
                  date={date}
                  canPay={canPay}
                  canEdit={canEditDues}
                  edits={data.edits.filter((e) => e.buyer_id === open.buyerId)}
                  isAdmin={!!access?.isAdmin}
                  payments={data.payments.filter((p) => p.buyer_id === open.buyerId)}
                  onDeleted={() => setOpen(undefined)}
                  onAdd={(view) => setOpen({ buyerId: open.buyerId, view })}
                  onHistory={() => {
                    setHistory({ buyerId: open.buyerId });
                    setOpen(undefined);
                  }}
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
      for_date: null,
      chalan_id: null,
      buyer_name: buyerName,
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
      className="flex flex-wrap items-center justify-end gap-1"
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
        // Also part of the ম্যানাজার বিবিধ অফেরতযোগ্য.
        cache.invalidateQueries({ queryKey: ["advance"] }),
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
  edits,
}: {
  buyerId: string;
  buyerName: string;
  from: string;
  to: string;
  dagDate: string;
  canEdit: boolean;
  isAdmin: boolean;
  edits: DagEdit[];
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
      await downloadStatement(
        statement.current,
        `dag-${from === to ? from : `${from}_${to}`}-${buyerId.slice(0, 6)}.pdf`,
      );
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
          edits={edits}
        />
      </div>
      {edits.length > 0 && (
        <ul className="mb-4 space-y-1">
          {edits.map((e) => (
            <li key={e.date} className="flex justify-between gap-3 rounded-lg bg-muted p-3">
              <span>দাগ এডিট — {short(e.date)}</span>
              <strong>
                {e.amount > 0 ? "+" : "−"} ৳ {money(Math.abs(e.amount))}
              </strong>
            </li>
          ))}
        </ul>
      )}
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
  canEdit,
  edits,
  isAdmin,
  payments,
  nonrefundable,
  onDeleted,
  onAdd,
  onHistory,
}: {
  row: DagRow;
  buyer: { id: string; name: string; address: string; phone: string };
  date: string;
  canPay: boolean;
  canEdit: boolean;
  edits: DagEdit[];
  isAdmin: boolean;
  payments: Array<{ id: string; amount: number; note: string; for_date: string | null }>;
  nonrefundable: number;
  onDeleted: () => void;
  onAdd: (view: "addOld" | "addNew") => void;
  onHistory: () => void;
}) {
  const add = useServerFn(addPayment);
  const remove = useServerFn(deletePayment);
  const cache = useQueryClient();
  const saveOff = useServerFn(saveNonrefundable);
  const [value, setValue] = useState("");
  /** অফেরতযোগ্য being typed; undefined shows the saved one. */
  const [off, setOff] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function refresh() {
    await cache.invalidateQueries({ queryKey: ["dag"] });
    void cache.invalidateQueries({ queryKey: ["buyers"] });
    void cache.invalidateQueries({ queryKey: ["buyer"] });
    void cache.invalidateQueries({ queryKey: ["chalan-cash"] });
    void cache.invalidateQueries({ queryKey: ["advance"] });
  }
  /** One button for both boxes: adds the জমা and sets the day's অফেরতযোগ্য, whichever was typed. */
  async function submit(event: FormEvent) {
    event.preventDefault();
    const sum = value.trim() === "" ? 0 : amount(value);
    const offTyped = off ?? String(nonrefundable);
    const offNext = offTyped.trim() === "" ? 0 : amount(offTyped);
    if (!(sum >= 0) || !(offNext >= 0)) return void toast.error("সঠিক টাকার অঙ্ক দিন");
    const offChanged = offNext !== nonrefundable;
    if (sum === 0 && !offChanged) return void toast.error("টাকার অঙ্ক দিন");
    setBusy(true);
    try {
      // First the one that is safe to send twice, so a retry never adds the জমা again.
      if (offChanged) {
        await saveOff({ data: { buyerId: row.buyerId, date, amount: offNext } });
        void cache.invalidateQueries({ queryKey: ["expenses"] });
        void cache.invalidateQueries({ queryKey: ["expense-year"] });
        void cache.invalidateQueries({ queryKey: ["dashboard"], refetchType: "none" });
      }
      if (sum > 0) {
        await add({ data: { buyerId: row.buyerId, date, amount: sum, note: "" } });
        setValue("");
      }
      await refresh();
      setOff(undefined);
      toast.success(
        sum > 0 && offChanged
          ? "জমা ও অফেরতযোগ্য যোগ হয়েছে"
          : sum > 0
            ? "জমা যোগ হয়েছে"
            : "অফেরতযোগ্য আপডেট হয়েছে",
      );
    } catch (err) {
      await refresh();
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
  const statement = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);
  async function downloadPdf() {
    if (!statement.current) return;
    setPrinting(true);
    try {
      await downloadStatement(statement.current, `dag-total-${date}-${buyer.id.slice(0, 6)}.pdf`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PDF তৈরি করা যায়নি");
    } finally {
      setPrinting(false);
    }
  }
  const editOf = (d: string) => edits.find((e) => e.date === d)?.amount ?? 0;
  const oldDates = Object.keys(row.old).sort();
  const totals: Array<[string, number]> = [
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
            <>
              <Button variant="outline" onClick={() => onAdd("addNew")}>
                <Plus />
                নতুন দাগ যোগ
              </Button>
              <Button variant="outline" onClick={() => onAdd("addOld")}>
                <Plus />
                পুরাতন দাগ যোগ
              </Button>
            </>
          )}
          <Button variant="outline" onClick={onHistory}>
            <History />
            জমা ও বাকি
          </Button>
          <Button variant="outline" disabled={printing} onClick={() => void downloadPdf()}>
            <Download />
            {printing ? "PDF তৈরি হচ্ছে…" : "PDF ডাউনলোড"}
          </Button>
          {isAdmin && (
            <DeleteBuyerButton buyerId={buyer.id} buyerName={buyer.name} onDeleted={onDeleted} />
          )}
        </span>
      </div>
      <div className="invoice-export-stage" aria-hidden="true">
        <TotalStatement ref={statement} row={row} buyer={buyer} date={date} payments={payments} />
      </div>
      <ul className="divide-y divide-border rounded-lg border border-border">
        <DagLine
          key={`${date}-${row.fresh}`}
          buyerId={row.buyerId}
          label="নতুন"
          day={date}
          shown={row.fresh}
          edit={editOf(date)}
          canEdit={canEdit}
          onSaved={refresh}
        />
        {oldDates.map((d) => (
          <DagLine
            key={`${d}-${row.old[d]}`}
            buyerId={row.buyerId}
            label={`পুরাতন ${short(d)}`}
            day={d}
            shown={row.old[d]!}
            edit={editOf(d)}
            paid={row.paidOld[d] ?? 0}
            canEdit={canEdit}
            onSaved={refresh}
          />
        ))}
      </ul>
      {canPay && (
        <form
          onSubmit={submit}
          className="grid grid-cols-2 items-end gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_8rem]"
        >
          <label className="min-w-0">
            <span className="mb-1 block font-semibold">জমা</span>
            <input
              className="simple-input"
              inputMode="decimal"
              aria-label="জমার টাকা"
              placeholder="টাকা"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={busy}
            />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block font-semibold">অফেরতযোগ্য</span>
            <input
              className="simple-input"
              inputMode="decimal"
              aria-label="অফেরতযোগ্য টাকা"
              placeholder="টাকা"
              value={off ?? (nonrefundable ? String(nonrefundable) : "")}
              onChange={(e) => setOff(e.target.value)}
              disabled={busy}
            />
          </label>
          <Button type="submit" className="col-span-2 h-[46px] sm:col-span-1" disabled={busy}>
            {busy ? "হচ্ছে…" : "জমা"}
          </Button>
        </form>
      )}
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
        {totals.map(([label, v]) => (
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
                {p.for_date && (
                  <span className="text-muted-foreground">({short(p.for_date)} দাগের) </span>
                )}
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
    </div>
  );
}

type DagEdit = { date: string; amount: number };

async function downloadStatement(element: HTMLElement, fileName: string) {
  // Bengali letters get lost in some browsers' download names, so file names are plain ASCII.
  const { renderStatementPdf } = await import("@/lib/chalan-pdf");
  const pdf = await renderStatementPdf(element);
  const app = androidBridge();
  if (app) return app.savePdf(dataUriBase64(pdf.output("datauristring")), fileName);
  const url = URL.createObjectURL(pdf.output("blob"));
  const link = Object.assign(document.createElement("a"), { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * One day's দাগ in the buyer panel. এডিট changes only the দাগ (saved as a difference, the chalan
 * stays). জমা is taken in the panel's one box and settles the oldest due first.
 */
function DagLine({
  buyerId,
  label,
  day,
  shown,
  edit,
  paid = 0,
  canEdit,
  onSaved,
}: {
  buyerId: string;
  label: string;
  day: string;
  shown: number;
  edit: number;
  paid?: number;
  canEdit: boolean;
  onSaved: () => Promise<void>;
}) {
  const saveEdit = useServerFn(saveDagEdit);
  const [editing, setEditing] = useState(false);
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const left = Math.round((shown - paid) * 100) / 100;

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      await onSaved();
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "সংরক্ষণ করা যায়নি");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function submitEdit(event: FormEvent) {
    event.preventDefault();
    const value = amount(next);
    if (next.trim() === "" || !(value >= 0)) return void toast.error("সঠিক টাকার অঙ্ক দিন");
    if (value < paid)
      return void toast.error(`এই দাগে আজ ৳${money(paid)} জমা আছে, তার কম করা যাবে না`);
    const difference = Math.round((edit + value - shown) * 100) / 100;
    if (
      await run(
        () => saveEdit({ data: { buyerId, date: day, amount: difference } }),
        "দাগ এডিট হয়েছে",
      )
    )
      setEditing(false);
  }
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
      <span className="min-w-0 flex-1 text-muted-foreground">
        {label}
        {edit !== 0 && (
          <span className="block text-xs">এডিট করা, আগে ছিল ৳ {money(shown - edit)}</span>
        )}
      </span>
      {editing ? (
        <form onSubmit={submitEdit} className="flex flex-wrap items-center gap-2">
          <input
            className="simple-input h-10 w-28 text-right"
            style={{ width: 112 }}
            inputMode="decimal"
            aria-label={`${label} দাগের নতুন টাকা`}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            disabled={busy}
            autoFocus
          />
          <Button type="submit" size="sm" disabled={busy}>
            সংরক্ষণ
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>
            বাতিল
          </Button>
        </form>
      ) : (
        <span className="flex items-center gap-1">
          <span className="text-right font-semibold">
            ৳ {money(shown)}
            {paid > 0 && (
              <span className="block text-xs font-normal text-primary">
                জমা {money(paid)}, বাকি {money(left)}
              </span>
            )}
          </span>
          {canEdit && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${label} দাগ এডিট`}
              onClick={() => {
                setNext(String(shown));
                setEditing(true);
              }}
            >
              <Pencil />
            </Button>
          )}
        </span>
      )}
    </li>
  );
}

/** The PDF page of a buyer's whole দাগ on one day: নতুন, every পুরাতন, জমা and অবশিষ্ট. */
function TotalStatement({
  ref,
  row,
  buyer,
  date,
  payments,
}: {
  ref: Ref<HTMLDivElement>;
  row: DagRow;
  buyer: { name: string; address: string; phone: string };
  date: string;
  payments: Array<{ id: string; amount: number; note: string; for_date: string | null }>;
}) {
  const line = (key: string, label: ReactNode, value: number, strong = false) => (
    <tr key={key} className={strong ? "receipt-strong" : undefined}>
      <td>{label}</td>
      <td className="receipt-money">
        {value < 0 ? "− " : ""}
        {money(Math.abs(value))}
      </td>
    </tr>
  );
  return (
    <StatementSheet
      ref={ref}
      title="দাগ — মোট হিসাব"
      name={buyer.name}
      dates={longDate(date)}
      contact={buyer}
    >
      <table className="receipt-table">
        <thead>
          <tr>
            <th>বিবরণ</th>
            <th className="receipt-money">টাকা</th>
          </tr>
        </thead>
        <tbody>
          {Object.keys(row.old)
            .sort()
            .map((d) => line(d, `পুরাতন দাগ ${longDate(d)}`, row.old[d]!))}
          {line("fresh", `নতুন দাগ ${longDate(date)}`, row.fresh)}
          {row.credit > 0 && line("credit", "আগের অগ্রিম জমা", -row.credit)}
          {line("total", "মোট", row.total, true)}
          {payments.map((p) =>
            line(
              p.id,
              ["জমা", p.for_date && `(${short(p.for_date)} দাগের)`, p.note && `— ${p.note}`]
                .filter(Boolean)
                .join(" "),
              -p.amount,
            ),
          )}
        </tbody>
      </table>
      <div className="receipt-net">
        অবশিষ্ট: {row.remaining < 0 ? "− " : ""}
        {money(Math.abs(row.remaining))} টাকা
      </div>
    </StatementSheet>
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
  startDate,
  due,
  onDone,
}: {
  buyerId: string;
  dagDate: string;
  startDate?: string;
  due?: { id: string; date: string; amount: number; note: string };
  onDone: () => void;
}) {
  const save = useServerFn(saveOldDue);
  const cache = useQueryClient();
  const latest = dagDate;
  const [day, setDay] = useState(due?.date ?? startDate ?? latest);
  const [value, setValue] = useState(due ? String(due.amount) : "");
  const [note, setNote] = useState(due?.note ?? "");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const sum = amount(value);
    if (!(sum > 0)) return void toast.error("টাকার অঙ্ক দিন");
    if (!day || day > latest)
      return void toast.error(`তারিখ ${short(dagDate)}-এর পরের হতে পারবে না`);
    setBusy(true);
    try {
      await save({ data: { id: due?.id, buyerId, date: day, amount: sum, note } });
      await refreshDag(cache);
      toast.success(due ? "দাগ সম্পাদনা হয়েছে" : "দাগ যোগ হয়েছে");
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
      {!due && (
        <p className="text-sm text-muted-foreground sm:col-span-4">
          {day === dagDate ? "নতুন দাগ যোগ" : "পুরাতন দাগ যোগ"}
        </p>
      )}
      <label className="field-label">
        তারিখ
        <input
          type="date"
          aria-label="দাগের তারিখ"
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
          aria-label="দাগের টাকা"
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
          aria-label="দাগের নোট"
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
      <h3 className="mb-2 font-semibold">হাতে লেখা দাগ</h3>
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
  `${bn(Number(d.slice(8)))}/${bn(Number(d.slice(5, 7)))}/${d.slice(0, 4).replace(/\d/g, (n) => "০১২৩৪৫৬৭৮৯"[Number(n)]!)}`;

/** The PDF page of a দাগ চালান-lines view: always a full table, whatever the screen size. */
function DagStatement({
  ref,
  buyerName,
  from,
  to,
  lines,
  hand,
  edits,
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
  edits: DagEdit[];
}) {
  const total =
    lines.reduce((s, l) => s + l.exact, 0) +
    hand.reduce((s, h) => s + h.amount, 0) +
    edits.reduce((s, e) => s + e.amount, 0);
  const kg = lines.reduce((s, l) => s + l.weight, 0);
  const multiDay = from !== to || hand.some((h) => h.date !== from);
  const rows = [
    ...hand.map((h) => ({ date: h.date, hand: h, line: undefined })),
    ...lines.map((l) => ({ date: l.date, hand: undefined, line: l })),
  ].sort((x, y) => x.date.localeCompare(y.date));
  const dated = (d: string, text: string) => (multiDay ? `${longDate(d)} — ${text}` : text);
  return (
    <StatementSheet
      ref={ref}
      title="দাগ — চালানের হিসাব"
      name={buyerName}
      dates={from === to ? longDate(from) : `${longDate(from)} — ${longDate(to)}`}
    >
      <table className="receipt-table">
        <thead>
          <tr>
            <th>মাছের নাম</th>
            <th>ওজন</th>
            <th>দর</th>
            <th className="receipt-money">টাকা</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ hand: h, line: l }, i) =>
            h ? (
              <tr key={h.id}>
                <td colSpan={3}>
                  {dated(h.date, `দাগ (হাতে লেখা)${h.note ? ` — ${h.note}` : ""}`)}
                </td>
                <td className="receipt-money">{money(h.amount)}</td>
              </tr>
            ) : l ? (
              <Fragment key={`${l.chalan_id}-${i}`}>
                {/* Four columns fit at the chalan's font size, so each chalan gets a line of its own. */}
                {rows[i - 1]?.line?.chalan_id !== l.chalan_id && (
                  <tr className="receipt-group">
                    <td colSpan={4}>
                      {dated(
                        l.date,
                        [l.number !== null && `চালান নং ${bn(l.number)}`, l.supplier_name]
                          .filter(Boolean)
                          .join(" — "),
                      )}
                    </td>
                  </tr>
                )}
                <tr>
                  <td>{l.fish}</td>
                  <td>{bn(l.weight)}</td>
                  <td>{bn(l.rate)}</td>
                  <td className="receipt-money">{money(l.exact)}</td>
                </tr>
              </Fragment>
            ) : null,
          )}
          {edits.map((e) => (
            <tr key={`edit-${e.date}`}>
              <td colSpan={3}>{dated(e.date, "দাগ এডিট")}</td>
              <td className="receipt-money">
                {e.amount < 0 ? "−" : "+"} {money(Math.abs(e.amount))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {kg > 0 && <b className="receipt-weight">মোট ওজন: {bn(Number(kg.toFixed(3)))} কেজি</b>}
      <div className="receipt-net">মোট: {money(total)} টাকা</div>
    </StatementSheet>
  );
}

type DayPayment = DagQueryData["payments"][number];

const paymentTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("bn-BD", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  });
/** "৯/১২ দাগের", "চালানে", the note: whatever says what a জমা was for. */
const paymentFor = (p: DayPayment) =>
  [p.for_date && `${short(p.for_date)} দাগের`, p.chalan_id && "চালানে", p.note]
    .filter(Boolean)
    .join(", ");

/** Every জমা of one day in one place: who paid how much, with the day's total and a PDF. */
function DayPayments({
  date,
  payments,
  onDate,
  canOpen,
  onOpen,
}: {
  date: string;
  payments: DayPayment[];
  onDate: (date: string) => void;
  canOpen: (buyerId: string) => boolean;
  onOpen: (buyerId: string) => void;
}) {
  const statement = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);
  const { rows, total } = paymentsByBuyer(payments);
  async function downloadPdf() {
    if (!statement.current) return;
    setPrinting(true);
    try {
      await downloadStatement(statement.current, `joma-${date}.pdf`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PDF তৈরি করা যায়নি");
    } finally {
      setPrinting(false);
    }
  }
  return (
    <div className="space-y-4 p-1 pt-4 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="জমার আগের দিন"
          onClick={() => onDate(shift(date, -1))}
        >
          <ChevronLeft />
        </Button>
        <input
          type="date"
          aria-label="জমার তারিখ"
          className="simple-input min-w-[150px] max-w-[220px] flex-1"
          value={date}
          onChange={(e) => e.target.value && onDate(e.target.value)}
        />
        <Button
          variant="outline"
          size="icon"
          aria-label="জমার পরের দিন"
          onClick={() => onDate(shift(date, 1))}
        >
          <ChevronRight />
        </Button>
        {rows.length > 0 && (
          <Button variant="outline" disabled={printing} onClick={() => void downloadPdf()}>
            <Download />
            {printing ? "PDF তৈরি হচ্ছে…" : "PDF ডাউনলোড"}
          </Button>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted p-3 font-bold">
        <span>মোট জমা ({bn(rows.length)} জন)</span>
        <span>৳ {money(total)}</span>
      </div>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-muted-foreground">এই দিনে কোনো জমা নেই।</p>
      ) : (
        <ol
          aria-label="জমার তালিকা"
          className="divide-y divide-border rounded-lg border border-border"
        >
          {rows.map((row, i) => (
            <li key={row.buyerId} className="flex items-start justify-between gap-3 p-3">
              <div className="min-w-0">
                <span className="mr-2 text-muted-foreground">{bn(i + 1)}.</span>
                {canOpen(row.buyerId) ? (
                  <button
                    type="button"
                    className="text-left font-semibold text-primary underline-offset-4 hover:underline"
                    onClick={() => onOpen(row.buyerId)}
                  >
                    {row.name}
                  </button>
                ) : (
                  <span className="font-semibold">{row.name}</span>
                )}
                {row.payments.map((p) => (
                  <div key={p.id} className="mt-1 text-sm text-muted-foreground">
                    {paymentTime(p.created_at)}
                    {row.payments.length > 1 && ` — ৳ ${money(p.amount)}`}
                    {paymentFor(p) && ` — ${paymentFor(p)}`}
                  </div>
                ))}
              </div>
              <strong className="whitespace-nowrap">৳ {money(row.total)}</strong>
            </li>
          ))}
        </ol>
      )}
      <div className="invoice-export-stage" aria-hidden="true">
        <StatementSheet ref={statement} title="জমার তালিকা" dates={longDate(date)}>
          <table className="receipt-table">
            <thead>
              <tr>
                <th>ক্রম</th>
                <th>পাইকার</th>
                <th className="receipt-money">জমা</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.buyerId}>
                  <td>{bn(i + 1)}</td>
                  <td>
                    {row.name}
                    {row.payments.map((p) => {
                      const text = [row.payments.length > 1 && money(p.amount), paymentFor(p)]
                        .filter(Boolean)
                        .join(" — ");
                      return text && <div key={p.id}>{text}</div>;
                    })}
                  </td>
                  <td className="receipt-money">{money(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="receipt-net">
            মোট জমা ({bn(rows.length)} জন): {money(total)} টাকা
          </div>
        </StatementSheet>
      </div>
    </div>
  );
}

/**
 * জমা ও বাকি: first every buyer with their last জমা and বাকি, then the picked one day by day: দাগ,
 * জমা and the বাকি left at the end of that day. Built from the page's own entries, so it runs up to
 * the page's date and ends at the same অবশিষ্ট.
 */
function PaymentHistory({
  buyerId,
  buyers,
  rows,
  entries,
  date,
  onPick,
}: {
  buyerId: string | undefined;
  buyers: Array<{ id: string; name: string; address: string; phone: string }>;
  rows: DagRow[];
  entries: DagQueryData["entries"];
  date: string;
  onPick: (buyerId?: string) => void;
}) {
  const [query, setQuery] = useState("");
  const statement = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);
  const signed = (value: number) => `${value < 0 ? "− " : ""}${money(Math.abs(value))}`;

  const buyer = buyers.find((b) => b.id === buyerId);
  if (!buyer) {
    const dueOf = new Map(rows.map((row) => [row.buyerId, row.remaining]));
    const lastPaid = new Map<string, { date: string; paid: number }>();
    for (const e of entries)
      if (e.paid > 0 && e.entry_date > (lastPaid.get(e.buyer_id)?.date ?? ""))
        lastPaid.set(e.buyer_id, { date: e.entry_date, paid: e.paid });
    const found = buyers.filter((b) =>
      normalizeBuyerName(b.name).includes(normalizeBuyerName(query)),
    );
    return (
      <div className="space-y-4 p-1 pt-4 sm:p-4">
        <input
          className="simple-input"
          aria-label="জমা ও বাকির পাইকার খুঁজুন"
          placeholder="পাইকারের নাম"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ul aria-label="পাইকার" className="divide-y divide-border rounded-lg border border-border">
          {found.map((b) => {
            const last = lastPaid.get(b.id);
            return (
              <li key={b.id}>
                <button
                  type="button"
                  className="flex w-full items-start justify-between gap-3 p-3 text-left hover:bg-muted/50"
                  onClick={() => onPick(b.id)}
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-primary">{b.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {last ? `শেষ জমা ${short(last.date)} — ৳ ${money(last.paid)}` : "জমা নেই"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xs text-muted-foreground">বাকি</span>
                    <strong className="whitespace-nowrap">৳ {signed(dueOf.get(b.id) ?? 0)}</strong>
                  </span>
                </button>
              </li>
            );
          })}
          {found.length === 0 && (
            <li className="p-6 text-center text-muted-foreground">এই নামে কোনো পাইকার নেই।</li>
          )}
        </ul>
      </div>
    );
  }

  const days = buyerHistory(entries, buyer.id);
  const paid = days.reduce((s, d) => s + d.paid, 0);
  const due = days.at(-1)?.due ?? 0;
  async function downloadPdf() {
    if (!statement.current || !buyer) return;
    setPrinting(true);
    try {
      await downloadStatement(statement.current, `joma-baki-${date}-${buyer.id.slice(0, 6)}.pdf`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PDF তৈরি করা যায়নি");
    } finally {
      setPrinting(false);
    }
  }
  return (
    <div className="space-y-4 p-1 pt-4 sm:p-4">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => onPick()}>
          <ChevronLeft />
          সব পাইকার
        </Button>
        {days.length > 0 && (
          <Button variant="outline" disabled={printing} onClick={() => void downloadPdf()}>
            <Download />
            {printing ? "PDF তৈরি হচ্ছে…" : "PDF ডাউনলোড"}
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[
          ["মোট জমা", paid],
          ["বর্তমান বাকি", due],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-muted p-3">
            <div className="text-sm text-muted-foreground">{label}</div>
            <strong className="text-lg">৳ {signed(Number(value))}</strong>
          </div>
        ))}
      </div>
      {days.length === 0 ? (
        <p className="py-6 text-center text-muted-foreground">এই পাইকারের কোনো হিসাব নেই।</p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <table className="w-full border-collapse text-sm sm:text-base">
            <thead className="bg-muted">
              <tr>
                <th className="p-2 text-left sm:p-3">তারিখ</th>
                <th className="p-2 text-right sm:p-3">দাগ</th>
                <th className="p-2 text-right sm:p-3">জমা</th>
                <th className="p-2 text-right sm:p-3">বাকি</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.date} className="border-t border-border">
                  <td className="whitespace-nowrap p-2 sm:p-3">{longDate(d.date)}</td>
                  <td className="p-2 text-right sm:p-3">{d.charge ? signed(d.charge) : "—"}</td>
                  <td className="p-2 text-right font-semibold text-primary sm:p-3">
                    {d.paid ? money(d.paid) : "—"}
                  </td>
                  <td className="p-2 text-right font-bold sm:p-3">{signed(d.due)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="invoice-export-stage" aria-hidden="true">
        <StatementSheet
          ref={statement}
          title="জমা ও বাকি"
          name={buyer.name}
          dates={longDate(date)}
          contact={buyer}
        >
          <table className="receipt-table">
            <thead>
              <tr>
                <th>তারিখ</th>
                <th className="receipt-money">দাগ</th>
                <th className="receipt-money">জমা</th>
                <th className="receipt-money">বাকি</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date}>
                  <td>{longDate(d.date)}</td>
                  <td className="receipt-money">{d.charge ? signed(d.charge) : "—"}</td>
                  <td className="receipt-money">{d.paid ? money(d.paid) : "—"}</td>
                  <td className="receipt-money">{signed(d.due)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <b className="receipt-weight">মোট জমা: {money(paid)} টাকা</b>
          <div className="receipt-net">বর্তমান বাকি: {signed(due)} টাকা</div>
        </StatementSheet>
      </div>
    </div>
  );
}
