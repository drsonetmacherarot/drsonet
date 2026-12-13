import { useState, type KeyboardEvent } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  ADVANCE_AFTER_FIELDS,
  ADVANCE_MISC_FIELDS,
  ADVANCE_NAMED_FIELDS,
  ADVANCE_PAID_FIELD,
  buildSupplierRows,
  newBoxysField,
  newEntryField,
  type NamedAdvanceBase,
  parseAdvanceAmount,
  supplierSheetTotals,
} from "@/lib/advance";
import { bn } from "@/lib/chalan-schema";

type Props = {
  chalans: Array<{ supplier_name: string; gross: number; net: number }>;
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
  supplier,
  label,
  list,
  lines,
  onAdd,
}: {
  supplier: string;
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
        aria-label={`${supplier} ${label}`}
        inputMode="decimal"
        className="simple-input w-32 px-1 py-1 text-right"
        placeholder="টাকা"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <input
        aria-label={`${supplier} ${label} সাপ্লাইয়ারের নাম`}
        list={list}
        autoComplete="off"
        className="simple-input w-32 px-1 py-1"
        placeholder="সাপ্লাইয়ারের নাম"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        disabled={busy}
        className="rounded-md bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-60"
        aria-label={`${supplier} ${label} ইনপুট`}
        onClick={() => void submit()}
      >
        {busy ? "সংরক্ষণ হচ্ছে…" : "ইনপুট"}
      </button>
      {lines.length > 0 && (
        <ul
          className="mt-1 space-y-0.5 text-xs text-muted-foreground"
          aria-label={`${supplier} ${label} তালিকা`}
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
  chalans,
  entries,
  names = [],
  onSave,
  onAddEntry = () => Promise.resolve(),
}: Props) {
  const rows = buildSupplierRows(chalans, entries);
  const totals = supplierSheetTotals(rows);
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
        এই তারিখের চালানের প্রতিটি বিক্রেতার জন্য একটি সারি; ঘরগুলো লিখে ঘরের বাইরে ক্লিক করলে
        সংরক্ষণ হবে। অগ্রিম প্রদান ও অগ্রিম আদায়ে টাকা ও সাপ্লাইয়ারের নাম লিখে "ইনপুট" চাপুন —
        অগ্রিম খাতায় যোগ হবে এবং ঘর ফাঁকা হয়ে নতুন লেনদেন লেখা যাবে।
      </p>
      {rows.length === 0 ? (
        <p className="mt-4">এই তারিখে কোনো চালান নেই।</p>
      ) : (
        <div className="invoice-table-scroll mt-4">
          <table className="data-table min-w-[1500px] text-sm">
            <thead>
              <tr>
                {ADVANCE_NAMED_FIELDS.map(([k, l]) => (
                  <th key={k} rowSpan={2}>
                    {l}
                  </th>
                ))}
                <th colSpan={ADVANCE_MISC_FIELDS.length + 1} className="text-center">
                  বিবিধ
                </th>
                {ADVANCE_AFTER_FIELDS.map(([k, l]) => (
                  <th key={k} rowSpan={2}>
                    {l}
                  </th>
                ))}
              </tr>
              <tr>
                {ADVANCE_MISC_FIELDS.map(([k, l]) => (
                  <th key={k}>{l}</th>
                ))}
                <th className="bg-secondary">মোট বিবিধ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const single = (field: string, label: string) => (
                  <td key={field} className="p-1">
                    <AmountInput
                      label={`${r.supplier} ${label}`}
                      value={r.values[field] ?? 0}
                      onCommit={(amount) => void save(r.supplier, field, amount)}
                    />
                  </td>
                );
                const named = (field: NamedAdvanceBase, label: string, list: string) => (
                  <td key={field} className="p-1 align-top">
                    <AdvanceEntryCell
                      supplier={r.supplier}
                      label={label}
                      list={list}
                      lines={r.advances[field]}
                      onAdd={(amount, party) =>
                        onAddEntry(r.supplier, newEntryField(field), amount, party)
                      }
                    />
                  </td>
                );
                return (
                  <tr key={r.supplier}>
                    {ADVANCE_NAMED_FIELDS.map(([k, l]) =>
                      named(
                        k,
                        l,
                        k === ADVANCE_PAID_FIELD[0] ? PAID_NAMES_LIST : COLLECT_NAMES_LIST,
                      ),
                    )}
                    <td className="p-1 align-top">
                      <div className="flex flex-col gap-1">
                        {r.boxys.map((b, i) => (
                          <AmountInput
                            key={b.field}
                            label={`${r.supplier} বক্সিস ${i + 1}`}
                            value={b.amount}
                            onCommit={(amount) => void save(r.supplier, b.field, amount)}
                          />
                        ))}
                        {(pending[r.supplier] ?? []).map((field) => (
                          <AmountInput
                            key={field}
                            autoFocus
                            label={`${r.supplier} নতুন বক্সিস`}
                            value={0}
                            onCommit={(amount) => {
                              if (amount <= 0) return dropPending(r.supplier, field);
                              void save(r.supplier, field, amount).then(() =>
                                dropPending(r.supplier, field),
                              );
                            }}
                          />
                        ))}
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 rounded-md border border-dashed px-2 py-1 text-xs text-primary"
                          aria-label={`${r.supplier} বক্সিস যোগ করুন`}
                          onClick={() =>
                            setPending((p) => ({
                              ...p,
                              [r.supplier]: [...(p[r.supplier] ?? []), newBoxysField()],
                            }))
                          }
                        >
                          <Plus size={14} />
                          বক্সিস
                        </button>
                      </div>
                    </td>
                    {otherMisc.map(([k, l]) => single(k, l))}
                    <td className="bg-secondary font-semibold">{bn(r.miscTotal)}</td>
                    {ADVANCE_AFTER_FIELDS.map(([k, l]) => single(k, l))}
                  </tr>
                );
              })}
              <tr className="font-bold">
                {ADVANCE_NAMED_FIELDS.map(([k], i) => (
                  <td key={k}>
                    {i === 0 && <span className="block text-xs">মোট</span>}
                    {bn(totals.fields[k] ?? 0)}
                  </td>
                ))}
                {ADVANCE_MISC_FIELDS.map(([k]) => (
                  <td key={k}>{bn(totals.fields[k] ?? 0)}</td>
                ))}
                <td>{bn(totals.misc)}</td>
                {ADVANCE_AFTER_FIELDS.map(([k]) => (
                  <td key={k}>{bn(totals.fields[k] ?? 0)}</td>
                ))}
              </tr>
            </tbody>
          </table>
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
        </div>
      )}
    </section>
  );
}
