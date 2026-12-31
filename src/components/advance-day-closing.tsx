import { useState } from "react";
import { toast } from "sonner";
import { ADVANCE_DAY_FIELDS, calculateAdvanceDay, parseAdvanceAmount } from "@/lib/advance";
import type { AdvanceDayField, AdvanceDayValues } from "@/lib/advance";
import { bn } from "@/lib/chalan-schema";
import { belowAutoMessage, cashWithCollections } from "@/lib/chalan-cash";
import { Printer } from "lucide-react";
import { Button } from "./ui/button";
import { printPage } from "@/lib/android-bridge";
import {
  SectionEditButton,
  SectionEditProvider,
  useLockedBox,
  useSectionEdit,
} from "./section-edit";

type Entry = { field: string; amount: number };

type DayInputProps = {
  field: AdvanceDayField;
  label: string;
  value: string;
  /** A saved figure: read-only until "এডিট". */
  hasValue: boolean;
  onChange: (field: AdvanceDayField, value: string) => void;
  onCommit: (field: AdvanceDayField, value: string) => void;
};

function DayInput({ field, label, value, hasValue, onChange, onCommit }: DayInputProps) {
  const { lockClass, ...lock } = useLockedBox(hasValue);
  return (
    <input
      id={`day-${field}`}
      {...lock}
      aria-label={label}
      inputMode="decimal"
      className={`simple-input w-36 max-w-full px-2 py-1.5 text-right${lockClass}`}
      placeholder="০"
      value={value}
      onChange={(event) => onChange(field, event.target.value)}
      onBlur={(event) => onCommit(field, event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

function CalculatedRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 border-t border-dashed py-3 ${strong ? "text-lg font-bold text-primary" : "font-semibold"}`}
    >
      <span>{label}</span>
      <span className="whitespace-nowrap">= ৳ {bn(value)}/-</span>
    </div>
  );
}

/** A figure filled in from elsewhere on its own; it cannot be typed. */
function AutoRow({
  label,
  value,
  name = label,
}: {
  label: string;
  value: number;
  /** Accessible name, when the label is also a box elsewhere on the page. */
  name?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="font-medium">{label}</span>
      <span className="whitespace-nowrap font-semibold" aria-label={name}>
        ৳ {bn(value)}/-
      </span>
    </div>
  );
}

/** Prints only the পুরো দিনের হিসাব section (see `body.print-day-only` in styles.css). */
function printDayClosing() {
  document.body.classList.add("print-day-only");
  const done = () => document.body.classList.remove("print-day-only");
  window.addEventListener("afterprint", done, { once: true });
  // The Android app prints in the background and sends no afterprint.
  window.setTimeout(done, 60000);
  printPage("পুরো দিনের হিসাব");
}

export function AdvanceDayClosing({
  entries,
  onSave,
  chalanCash = 0,
  miscTotal = 0,
  dagCollect = { amount: 0, buyers: 0 },
  dagCash = { amount: 0, buyers: 0 },
  advanceCollect = { amount: 0, lines: 0 },
  advancePaid = 0,
  cashAdditions,
  cashAdditionsTotal,
  onAddCash,
  date,
  onDateChange,
}: {
  /** The day shown; changing it loads that day's পুরো দিনের হিসাব. */
  date?: string;
  onDateChange?: (date: string) => void;
  entries: Entry[];
  onSave: (field: AdvanceDayField, amount: number) => void;
  chalanCash?: number;
  /** বিক্রেতাদের হিসাবের মোট বিবিধ: আজকের বিবিধ is this total, not typed. */
  miscTotal?: number;
  /** That day's দাগ জমা: part of the পুর্বের জের আদায় box. */
  dagCollect?: { amount: number; buyers: number };
  /** দাগ জমা ticked "নগদ বিক্রি": part of the আজকের নগদ বিক্রি box. */
  dagCash?: { amount: number; buyers: number };
  /** বিক্রেতাদের হিসাবের অগ্রিম আদায় lines: অগ্রিম আদায় is their total, not typed. */
  advanceCollect?: { amount: number; lines: number };
  /** বিক্রেতাদের হিসাবের অগ্রিম প্রদান total: shown here and taken off মোট, not typed. */
  advancePaid?: number;
  cashAdditions: Array<{ id: string; amount: number }>;
  cashAdditionsTotal: number;
  onAddCash: (amount: number) => Promise<unknown>;
}) {
  const stored = Object.fromEntries(
    entries.map((entry) => [entry.field, entry.amount]),
  ) as Partial<AdvanceDayValues>;
  // What is being typed right now, and what was typed and sent for saving on this visit.
  const [drafts, setDrafts] = useState<Partial<Record<AdvanceDayField, string>>>({});
  const [sent, setSent] = useState<Partial<AdvanceDayValues>>({});
  const [newCash, setNewCash] = useState("");
  const [adding, setAdding] = useState(false);
  const edit = useSectionEdit("পুরো দিনের হিসাব", date ?? "");
  // A box shows its whole figure: what came from the চালান / দাগ pages plus what was typed here.
  // Only the typed part is stored.
  const auto: Partial<Record<AdvanceDayField, { amount: number; from: string }>> = {
    cash_sales: { amount: cashWithCollections(chalanCash, dagCash.amount), from: "চালান ও দাগ" },
    old_collect: { amount: dagCollect.amount, from: "দাগ" },
  };
  const shown = (field: AdvanceDayField) =>
    cashWithCollections(sent[field] ?? stored[field] ?? 0, auto[field]?.amount ?? 0);
  const rawValue = (field: AdvanceDayField) =>
    drafts[field] ?? (shown(field) ? String(shown(field)) : "");
  const values = Object.fromEntries(
    ADVANCE_DAY_FIELDS.map(([field]) => [field, parseAdvanceAmount(rawValue(field)) ?? 0]),
  ) as AdvanceDayValues;
  values.misc = miscTotal;
  values.advance_collect = advanceCollect.amount;
  const totals = calculateAdvanceDay(values, 0, advancePaid);
  const additionsTotal = cashAdditionsTotal;
  const cashInHand = cashWithCollections(totals.cashInHand, additionsTotal);

  async function addCash() {
    const value = parseAdvanceAmount(newCash);
    if (value === null || value <= 0) return void toast.error("টাকার অঙ্ক দিন");
    setAdding(true);
    try {
      await onAddCash(value);
      setNewCash("");
      toast.success("নতুন হাতে ক্যাশ যোগ হয়েছে");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "নতুন হাতে ক্যাশ যোগ হয়নি");
    } finally {
      setAdding(false);
    }
  }

  const change = (field: AdvanceDayField, value: string) =>
    setDrafts((current) => ({ ...current, [field]: value }));
  const endTyping = (field: AdvanceDayField) =>
    setDrafts((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  const commit = (field: AdvanceDayField, raw: string) => {
    if (drafts[field] === undefined) return;
    const value = parseAdvanceAmount(raw);
    if (value === null) return void toast.error("সঠিক অঙ্ক দিন");
    endTyping(field);
    const { amount: fixed = 0, from = "" } = auto[field] ?? {};
    if (value < fixed) return void toast.error(belowAutoMessage(from, fixed));
    const typed = cashWithCollections(value, -fixed);
    // Compared with what is really stored, so a figure whose save failed can be sent again.
    if (typed === (stored[field] ?? 0) && typed === (sent[field] ?? typed)) return;
    setSent((current) => ({ ...current, [field]: typed }));
    edit.state.noteChange();
    onSave(field, typed);
  };
  const inputProps = { onChange: change, onCommit: commit };
  const manualRow = (field: AdvanceDayField) => {
    const label = ADVANCE_DAY_FIELDS.find(([key]) => key === field)?.[1] ?? field;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 py-2">
        <label className="font-medium" htmlFor={`day-${field}`}>
          {label}
        </label>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">৳</span>
          <DayInput
            field={field}
            label={label}
            value={rawValue(field)}
            hasValue={drafts[field] === undefined && shown(field) !== 0}
            {...inputProps}
          />
          <span className="text-muted-foreground">/-</span>
        </div>
      </div>
    );
  };

  return (
    <section
      id="day-closing"
      aria-labelledby="day-closing-title"
      className="mt-8 max-w-2xl rounded-xl border bg-card p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="day-closing-title" className="text-xl font-bold text-primary">
          পুরো দিনের হিসাব
          {date && (
            <span className="block text-base font-semibold text-foreground">
              {new Date(`${date}T00:00:00`).toLocaleDateString("bn-BD", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
          )}
        </h2>
        {date && onDateChange && (
          <div className="print-hidden flex items-center gap-2">
            <div className="w-44">
              <input
                type="date"
                aria-label="পুরো দিনের হিসাবের তারিখ"
                className="simple-input"
                value={date}
                onChange={(event) => event.target.value && onDateChange(event.target.value)}
              />
            </div>
            <Button type="button" variant="outline" onClick={printDayClosing}>
              <Printer />
              প্রিন্ট
            </Button>
          </div>
        )}
        <SectionEditButton
          editing={edit.editing}
          onChange={edit.onChange}
          section="পুরো দিনের হিসাব"
        />
      </div>
      <SectionEditProvider value={edit.state}>
        <div className="mt-4">
          {manualRow("opening_cash")}
          {manualRow("cash_sales")}
          {manualRow("old_collect")}
          <AutoRow label="অগ্রিম প্রদান" name="পুরো দিনের অগ্রিম প্রদান" value={advancePaid} />
          <CalculatedRow label="মোট" value={totals.collections} />
          <AutoRow
            label="অগ্রিম আদায়"
            name="পুরো দিনের অগ্রিম আদায়"
            value={advanceCollect.amount}
          />
          <CalculatedRow label="অগ্রিম আদায়সহ মোট" value={totals.withAdvance} />
          {manualRow("debt_payment")}
          <CalculatedRow label="ধার পরিশোধের পর" value={totals.afterDebt} />
          {manualRow("purchase")}
          <AutoRow label="আজকের বিবিধ" value={miscTotal} />
          <div className="border-t border-dashed py-4">
            <div className="mb-3 font-bold">হাতে ক্যাশ</div>
            <div className="flex flex-wrap items-center gap-2 text-sm sm:text-base">
              <span className="whitespace-nowrap font-semibold">
                ৳ {bn(totals.cashBeforeExtras)}
              </span>
              {values.extra_1 + values.extra_2 > 0 && (
                <span>+ আগে সংরক্ষিত অতিরিক্ত ৳ {bn(values.extra_1 + values.extra_2)}</span>
              )}
              <span className="whitespace-nowrap font-bold text-primary">
                = ৳ {bn(cashInHand)}/-
              </span>
            </div>
            <div className="mt-3">
              {manualRow("surplus")}
              {manualRow("water")}
            </div>
            <form
              className="print-hidden mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                if (!adding) void addCash();
              }}
            >
              <input
                aria-label="নতুন হাতে ক্যাশ"
                className="simple-input min-w-0"
                inputMode="decimal"
                maxLength={20}
                placeholder="নতুন হাতে ক্যাশ"
                value={newCash}
                disabled={adding}
                onChange={(event) => setNewCash(event.target.value)}
              />
              <Button type="submit" disabled={adding}>
                {adding ? "যোগ হচ্ছে…" : "নতুন হাতে ক্যাশ"}
              </Button>
            </form>

            {cashAdditions.length > 0 && (
              <>
                <p className="mt-3 text-xs text-muted-foreground">
                  সাম্প্রতিক যোগ (সর্বশেষ ২০টি; মোটে সব যোগ আছে)
                </p>
                <ul aria-label="যোগ করা হাতে ক্যাশ" className="mt-2 flex flex-wrap gap-2 text-sm">
                  {cashAdditions.map((addition) => (
                    <li key={addition.id} className="rounded-full bg-secondary px-3 py-1">
                      + ৳ {bn(addition.amount)}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          {manualRow("total_due")}
          <CalculatedRow
            label="সর্বমোট (হাতে ক্যাশ + মোট বাকি)"
            value={cashWithCollections(cashInHand, values.total_due)}
            strong
          />
        </div>
      </SectionEditProvider>
    </section>
  );
}
