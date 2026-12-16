import { useState, type KeyboardEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  SectionEditButton,
  SectionEditProvider,
  useLockedBox,
  useSectionChange,
  useSectionEdit,
} from "./section-edit";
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
  /** Removes an অগ্রিম প্রদান / আদায় line (its amount becomes 0). */
  onRemoveEntry?: (supplier: string, field: string) => Promise<unknown>;
  /** The day shown, for the কার্যক্রম line of এডিট / সংরক্ষণ. */
  date?: string;
};

type NameOption = { name: string; note?: string | undefined };

/**
 * Supplier name box: tapping it lists every supplier name (typing narrows the list); picking one
 * fills the box. A plain list rather than a <datalist>, which phones and the app show unreliably.
 */
function NameSuggestInput({
  label,
  value,
  options,
  onChange,
  onKeyDown,
  placeholder,
}: {
  label: string;
  value: string;
  options: NameOption[];
  onChange: (value: string) => void;
  onKeyDown?: (e: KeyboardEvent) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const typed = value.trim().toLowerCase();
  const shown = options.filter(
    (o) => !typed || (o.name.toLowerCase().includes(typed) && o.name.toLowerCase() !== typed),
  );
  return (
    <div className="relative">
      <input
        aria-label={label}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && shown.length > 0}
        className="simple-input w-full px-2 py-1"
        placeholder={placeholder}
        value={value}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter") setOpen(false);
          onKeyDown?.(e);
        }}
      />
      {open && shown.length > 0 && (
        <ul
          role="listbox"
          aria-label={`${label} তালিকা`}
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-md border border-border bg-popover text-sm text-popover-foreground shadow-lg"
        >
          {shown.map((o) => (
            <li
              key={o.name}
              role="option"
              aria-selected={false}
              className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 hover:bg-secondary"
              // mousedown, not click: the box's blur would close the list before a click lands.
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(o.name);
                setOpen(false);
              }}
            >
              <span className="truncate">{o.name}</span>
              {o.note && (
                <span className="whitespace-nowrap text-xs text-muted-foreground">{o.note}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * অগ্রিম প্রদান / অগ্রিম আদায় cell: type amount and supplier name, press ইনপুট. The line goes to
 * the অগ্রিম খাতা and the boxes clear for the next one. Lines already added are listed below.
 */
function AdvanceEntryCell({
  label,
  options,
  lines,
  editing,
  onAdd,
  onEdit,
  onRemove,
}: {
  label: string;
  options: NameOption[];
  lines: Array<{ field: string; amount: number; party: string }>;
  editing: boolean;
  onAdd: (amount: number, party: string) => Promise<unknown>;
  onEdit: (field: string, amount: number, party: string) => Promise<unknown>;
  onRemove: (field: string) => Promise<unknown>;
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
      <NameSuggestInput
        label={`${label} সাপ্লাইয়ারের নাম`}
        options={options}
        placeholder="সাপ্লাইয়ারের নাম"
        value={name}
        onChange={setName}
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
      {lines.length > 0 ? (
        <ul
          className="mt-1 space-y-0.5 text-sm text-muted-foreground"
          aria-label={`${label} তালিকা`}
        >
          {lines.map((l) => (
            <AdvanceLine
              key={l.field}
              label={label}
              options={options}
              line={l}
              editing={editing}
              onEdit={(amount, party) => onEdit(l.field, amount, party)}
              onRemove={() => onRemove(l.field)}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** One added অগ্রিম line; in edit mode its amount and name can be changed, or it can be removed. */
function AdvanceLine({
  label,
  options,
  line,
  editing,
  onEdit,
  onRemove,
}: {
  label: string;
  options: NameOption[];
  line: { field: string; amount: number; party: string };
  editing: boolean;
  onEdit: (amount: number, party: string) => Promise<unknown>;
  onRemove: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(line.amount));
  const [name, setName] = useState(line.party);
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await task();
      toast.success(done);
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "সংরক্ষণ হয়নি");
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    const value = parseAdvanceAmount(amount);
    const party = name.trim().replace(/\s+/g, " ");
    if (value === null || value <= 0) return void toast.error("সঠিক টাকার পরিমাণ লিখুন");
    if (!party) return void toast.error("সাপ্লাইয়ারের নাম লিখুন");
    void run(() => onEdit(value, party), `${label}: ${party} ৳${bn(value)} সংরক্ষণ হয়েছে`);
  };
  if (editing && open)
    return (
      <li className="grid gap-1 rounded-md border border-border p-2 text-foreground">
        <input
          aria-label={`${line.party} ${label} টাকা`}
          inputMode="decimal"
          className="simple-input px-2 py-1 text-right"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <NameSuggestInput
          label={`${line.party} ${label} নাম`}
          options={options}
          value={name}
          onChange={setName}
        />
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            className="flex-1 rounded-md bg-primary px-2 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            onClick={save}
          >
            সংরক্ষণ
          </button>
          <button
            type="button"
            disabled={busy}
            className="flex-1 rounded-md border px-2 py-1.5 text-sm"
            onClick={() => {
              setAmount(String(line.amount));
              setName(line.party);
              setOpen(false);
            }}
          >
            বাতিল
          </button>
        </div>
      </li>
    );
  return (
    <li className="flex items-center justify-between gap-2">
      <span className="truncate">{line.party}</span>
      <span className="flex items-center gap-1 whitespace-nowrap">
        ৳{bn(line.amount)}
        {editing && (
          <>
            <button
              type="button"
              className="rounded p-1 text-primary"
              aria-label={`${line.party} ${label} এডিট`}
              onClick={() => setOpen(true)}
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              disabled={busy}
              className="rounded p-1 text-destructive"
              aria-label={`${line.party} ${label} মুছুন`}
              onClick={() => {
                if (window.confirm(`${line.party} ৳${bn(line.amount)} ${label} মুছে ফেলবেন?`))
                  void run(onRemove, `${label}: ${line.party} মুছে ফেলা হয়েছে`);
              }}
            >
              <Trash2 size={14} />
            </button>
          </>
        )}
      </span>
    </li>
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
  const { lockClass, ...lock } = useLockedBox(value !== 0);
  const noteChange = useSectionChange();
  return (
    <input
      key={value}
      {...lock}
      aria-label={label}
      inputMode="decimal"
      className={`simple-input w-24 px-1 py-1 text-right${lockClass}`}
      placeholder="০"
      autoFocus={autoFocus}
      defaultValue={value ? String(value) : ""}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const amount = parseAdvanceAmount(e.target.value);
        if (amount === null) return void toast.error("সঠিক অঙ্ক দিন");
        if (amount === value) return;
        noteChange();
        onCommit(amount);
      }}
    />
  );
}

export function AdvanceSupplierSheet({
  entries,
  names = [],
  onSave,
  onAddEntry = () => Promise.resolve(),
  onRemoveEntry = () => Promise.resolve(),
  date = "",
}: Props) {
  const edit = useSectionEdit("বিক্রেতাদের হিসাব", date);
  const editing = edit.editing;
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
  // Both name boxes list every supplier; অগ্রিম আদায় also shows the advance each still owes.
  const paidOptions: NameOption[] = names.map((n) => ({ name: n.name }));
  const collectOptions: NameOption[] = names.map((n) => ({
    name: n.name,
    note: n.balance > 0 ? `অগ্রিম বাকি ৳${bn(n.balance)}` : undefined,
  }));

  return (
    <section
      aria-labelledby="supplier-sheet-title"
      className="mt-8 rounded-xl border bg-card p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="supplier-sheet-title" className="text-xl font-bold text-primary">
          বিক্রেতাদের হিসাব
        </h2>
        <SectionEditButton editing={editing} onChange={edit.onChange} section="বিক্রেতাদের হিসাব" />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        দিনের হিসাব উপর থেকে নিচে; খালি ঘরে লিখে বাইরে ক্লিক করলে সংরক্ষণ হবে এবং ঘরটি লক হয়ে যাবে।
        অগ্রিম প্রদান ও অগ্রিম আদায়ে টাকা ও সাপ্লাইয়ারের নাম লিখে "ইনপুট" চাপুন — অগ্রিম খাতায়
        যোগ হবে এবং ঘর ফাঁকা হয়ে নতুন লেনদেন লেখা যাবে। আগে লেখা ঘর বা অগ্রিমের লাইন বদলাতে / মুছতে
        "এডিট" চাপুন, শেষে "সংরক্ষণ" — দুটোই কার্যক্রম পেজে লেখা থাকে।
      </p>
      <SectionEditProvider value={edit.state}>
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
                options={k === ADVANCE_PAID_FIELD[0] ? paidOptions : collectOptions}
                lines={row.advances[k]}
                editing={editing}
                onAdd={(amount, party) => onAddEntry(row.supplier, newEntryField(k), amount, party)}
                onEdit={(field, amount, party) => {
                  edit.state.noteChange();
                  return onAddEntry(row.supplier, field, amount, party);
                }}
                onRemove={(field) => {
                  edit.state.noteChange();
                  return onRemoveEntry(row.supplier, field);
                }}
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
      </SectionEditProvider>
    </section>
  );
}
