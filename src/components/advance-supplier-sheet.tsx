import { useState, type KeyboardEvent } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  ADVANCE_MISC_FIELDS,
  ADVANCE_NAMED_FIELDS,
  ADVANCE_PAID_FIELD,
  buildDaySheetRow,
  newBoxysField,
  newEntryField,
  parseAdvanceAmount,
  supplierSheetTotals,
} from "@/lib/advance";
import { bn } from "@/lib/chalan-schema";

type Props = {
  entries: Array<{ supplier: string; field: string; amount: number; party?: string | null }>;
  /** Supplier names with the advance each still owes (given − collected). */
  names?: Array<{ name: string; balance: number }>;
  onSave: (supplier: string, field: string, amount: number) => Promise<unknown>;
  /** Adds one অগ্রিম প্রদান / আদায় line ("advance_paid:<id>" etc.) with the supplier's name. */
  onAddEntry?: (supplier: string, field: string, amount: number, party: string) => Promise<unknown>;
};

const PAID_NAMES_LIST = "advance-paid-names";
const COLLECT_NAMES_LIST = "advance-collect-names";

/**
 * অগ্রিম প্রদান / অগ্রিম আদায় cell: type amount and supplier name, press ইনপুট. The line goes to
 * the অগ্রিম খাতা and the boxes clear for the next one. Lines already added are listed below.
 */
function AdvanceEntryCell({
  label,
  list,
  lines,
  onAdd,
}: {
  label: string;
  list: string;
  lines: Array<{ field: string; amount: number; party: string }>;
  onAdd: (amount: number, party: string) => Promise<unknown>;
}) {
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    const value = parseAdvanceAmount(amount);
    const party = name.trim().replace(/\s+/g, " ");
    if (value === null || value <= 0) return void toast.error("সঠিক টাকার পরিমাণ লিখুন");
    if (!party) return void toast.error("সাপ্লাইয়ারের নাম লিখুন");
    setBusy(true);
    try {
      await onAdd(value, party);
      setAmount("");
      setName("");
      toast.success(`${label}: ${party} ৳${bn(value)} অগ্রিম খাতায় যোগ হয়েছে`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "সংরক্ষণ হয়নি");
    } finally {
      setBusy(false);
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") void submit();
  };
  return (
    <div className="flex flex-col gap-1">
      <input
        aria-label={label}
        inputMode="decimal"
        className="simple-input px-2 py-1 text-right"
        placeholder="টাকা"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <input
        aria-label={`${label} সাপ্লাইয়ারের নাম`}
        list={list}
        autoComplete="off"
        className="simple-input px-2 py-1"
        placeholder="সাপ্লাইয়ারের নাম"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        disabled={busy}
        className="rounded-md bg-primary px-2 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        aria-label={`${label} ইনপুট`}
        onClick={() => void submit()}
      >
        {busy ? "সংরক্ষণ হচ্ছে…" : "ইনপুট"}
      </button>
      {lines.length > 0 && (
        <ul
          className="mt-1 space-y-0.5 text-sm text-muted-foreground"
          aria-label={`${label} তালিকা`}
        >
          {lines.map((l) => (
            <li key={l.field} className="flex justify-between gap-2">
              <span className="truncate">{l.party}</span>
              <span className="whitespace-nowrap">৳{bn(l.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One amount box; saves on blur when the value changed. */
function AmountInput({
  label,
  value,
  onCommit,
  autoFocus = false,
}: {
  label: string;
  value: number;
  onCommit: (amount: number) => void;
  autoFocus?: boolean;
}) {
  return (
    <input
      key={value}
      aria-label={label}
      inputMode="decimal"
      className="simple-input w-24 px-1 py-1 text-right"
      placeholder="০"
      autoFocus={autoFocus}
      defaultValue={value ? String(value) : ""}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const amount = parseAdvanceAmount(e.target.value);
        if (amount === null) return void toast.error("সঠিক অঙ্ক দিন");
        if (amount !== value) onCommit(amount);
      }}
    />
  );
}

export function AdvanceSupplierSheet({
  entries,
  names = [],
  onSave,
  onAddEntry = () => Promise.resolve(),
}: Props) {
  const row = buildDaySheetRow(entries);
  const totals = supplierSheetTotals([row]);
  // New বক্সিস boxes not yet saved, per supplier.
  const [pending, setPending] = useState<Record<string, string[]>>({});
  const save = (supplier: string, field: string, amount: number) =>
    onSave(supplier, field, amount).catch((e: unknown) =>
      toast.error(e instanceof Error ? e.message : "সংরক্ষণ হয়নি"),
    );
  const dropPending = (supplier: string, field: string) =>
    setPending((p) => ({ ...p, [supplier]: (p[supplier] ?? []).filter((f) => f !== field) }));
  const otherMisc = ADVANCE_MISC_FIELDS.filter(([k]) => k !== "boxys");
  // অগ্রিম আদায় suggests only suppliers who still owe an advance.
  const owing = names.filter((n) => n.balance > 0);

  return (
    <section
      aria-labelledby="supplier-sheet-title"
      className="mt-8 rounded-xl border bg-card p-4 shadow-sm sm:p-6"
    >
      <h2 id="supplier-sheet-title" className="text-xl font-bold text-primary">
        বিক্রেতাদের হিসাব
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        দিনের হিসাব উপর থেকে নিচে; ঘরগুলো লিখে ঘরের বাইরে ক্লিক করলে সংরক্ষণ হবে। অগ্রিম প্রদান ও
        অগ্রিম আদায়ে টাকা ও সাপ্লাইয়ারের নাম লিখে "ইনপুট" চাপুন — অগ্রিম খাতায় যোগ হবে এবং ঘর
        ফাঁকা হয়ে নতুন লেনদেন লেখা যাবে।
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {ADVANCE_NAMED_FIELDS.map(([k, l]) => (
          <div key={k} className="rounded-lg border border-border p-3" data-advance-card={k}>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h3 className="font-bold">{l}</h3>
              <span className="text-sm font-semibold" aria-label={`${l} মোট`}>
                মোট ৳{bn(totals.fields[k] ?? 0)}
              </span>
            </div>
            <AdvanceEntryCell
              label={l}
              list={k === ADVANCE_PAID_FIELD[0] ? PAID_NAMES_LIST : COLLECT_NAMES_LIST}
              lines={row.advances[k]}
              onAdd={(amount, party) => onAddEntry(row.supplier, newEntryField(k), amount, party)}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-lg border border-border p-3">
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <h3 className="font-bold">বিবিধ</h3>
          <span className="text-sm font-semibold" aria-label="মোট বিবিধ">
            মোট বিবিধ ৳{bn(row.miscTotal)}
          </span>
        </div>
        <div className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
          <div className="flex items-start justify-between gap-3 border-b border-border py-2">
            <span className="pt-2">বক্সিস</span>
            <div className="flex w-32 shrink-0 flex-col gap-1">
              {row.boxys.map((b, i) => (
                <AmountInput
                  key={b.field}
                  label={`বক্সিস ${i + 1}`}
                  value={b.amount}
                  onCommit={(amount) => void save(row.supplier, b.field, amount)}
                />
              ))}
              {(pending[row.supplier] ?? []).map((field) => (
                <AmountInput
                  key={field}
                  autoFocus
                  label="নতুন বক্সিস"
                  value={0}
                  onCommit={(amount) => {
                    if (amount <= 0) return dropPending(row.supplier, field);
                    void save(row.supplier, field, amount).then(() =>
                      dropPending(row.supplier, field),
                    );
                  }}
                />
              ))}
              <button
                type="button"
                className="inline-flex items-center justify-center gap-1 rounded-md border border-dashed px-2 py-1 text-xs text-primary"
                aria-label="বক্সিস যোগ করুন"
                onClick={() =>
                  setPending((p) => ({
                    ...p,
                    [row.supplier]: [...(p[row.supplier] ?? []), newBoxysField()],
                  }))
                }
              >
                <Plus size={14} />
                বক্সিস
              </button>
            </div>
          </div>
          {otherMisc.map(([k, l]) => (
            <div
              key={k}
              className="flex items-center justify-between gap-3 border-b border-border py-2"
            >
              <span>{l}</span>
              <div className="w-32 shrink-0">
                <AmountInput
                  label={l}
                  value={row.values[k] ?? 0}
                  onCommit={(amount) => void save(row.supplier, k, amount)}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <datalist id={PAID_NAMES_LIST}>
        {names.map((n) => (
          <option key={n.name} value={n.name} />
        ))}
      </datalist>
      <datalist id={COLLECT_NAMES_LIST}>
        {owing.map((n) => (
          <option key={n.name} value={n.name} label={`অগ্রিম বাকি ${bn(n.balance)}`} />
        ))}
      </datalist>
    </section>
  );
}
