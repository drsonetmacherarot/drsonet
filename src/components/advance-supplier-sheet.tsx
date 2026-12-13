import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  ADVANCE_AFTER_FIELDS,
  ADVANCE_MISC_FIELDS,
  ADVANCE_PAID_FIELD,
  buildSupplierRows,
  newBoxysField,
  parseAdvanceAmount,
  supplierSheetTotals,
} from "@/lib/advance";
import { bn } from "@/lib/chalan-schema";

type Props = {
  chalans: Array<{ supplier_name: string; gross: number; net: number }>;
  entries: Array<{ supplier: string; field: string; amount: number }>;
  onSave: (supplier: string, field: string, amount: number) => Promise<unknown>;
};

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

export function AdvanceSupplierSheet({ chalans, entries, onSave }: Props) {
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

  return (
    <section
      aria-labelledby="supplier-sheet-title"
      className="mt-8 rounded-xl border bg-card p-4 shadow-sm sm:p-6"
    >
      <h2 id="supplier-sheet-title" className="text-xl font-bold text-primary">
        বিক্রেতাদের হিসাব
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        কাঁচা ও পাকা দাম এই তারিখের চালান থেকে আসে; বাকি ঘরগুলো লিখে ঘরের বাইরে ক্লিক করলে সংরক্ষণ
        হবে।
      </p>
      {rows.length === 0 ? (
        <p className="mt-4">এই তারিখে কোনো চালান নেই।</p>
      ) : (
        <div className="invoice-table-scroll mt-4">
          <table className="data-table min-w-[1900px] text-sm">
            <thead>
              <tr>
                <th rowSpan={2}>বিক্রেতার নাম</th>
                <th rowSpan={2} className="bg-secondary">
                  কাঁচা দাম
                </th>
                <th rowSpan={2} className="bg-secondary">
                  পাকা দাম
                </th>
                <th rowSpan={2}>{ADVANCE_PAID_FIELD[1]}</th>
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
                return (
                  <tr key={r.supplier}>
                    <td className="whitespace-nowrap font-medium">{r.supplier}</td>
                    <td className="bg-secondary">{bn(r.gross)}</td>
                    <td className="bg-secondary">{bn(r.net)}</td>
                    {single(ADVANCE_PAID_FIELD[0], ADVANCE_PAID_FIELD[1])}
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
                <td>মোট</td>
                <td>{bn(totals.gross)}</td>
                <td>{bn(totals.net)}</td>
                <td>{bn(totals.fields[ADVANCE_PAID_FIELD[0]] ?? 0)}</td>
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
        </div>
      )}
    </section>
  );
}
