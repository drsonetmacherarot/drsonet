import { useState, type KeyboardEvent } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { parseAdvanceAmount } from "@/lib/advance";
import type { LedgerEntry } from "@/lib/advance-ledger";
import { bn } from "@/lib/chalan-schema";
import { NameSuggestInput, type NameOption } from "./name-suggest-input";

const showDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("bn-BD");

type EditFn = (id: string, amount: number, party: string) => Promise<unknown>;

/** One ledger line; এডিট turns name and amount into boxes for fixing a wrong entry. */
function LedgerRow({
  row,
  serial,
  onEdit,
  names,
}: {
  row: LedgerEntry;
  serial: number;
  onEdit: EditFn;
  names: NameOption[];
}) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const start = () => {
    setAmount(String(row.amount));
    setName(row.name);
    setEditing(true);
  };
  const save = async () => {
    if (busy) return;
    const value = parseAdvanceAmount(amount);
    const party = name.trim().replace(/\s+/g, " ");
    if (value === null || value <= 0) return void toast.error("সঠিক টাকার পরিমাণ লিখুন");
    if (!party) return void toast.error("সাপ্লাইয়ারের নাম লিখুন");
    if (value === row.amount && party === row.name) return setEditing(false);
    setBusy(true);
    try {
      await onEdit(row.id, value, party);
      toast.success("লেনদেন এডিট হয়েছে");
      setEditing(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "এডিট সংরক্ষণ হয়নি");
    } finally {
      setBusy(false);
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") void save();
    if (e.key === "Escape") setEditing(false);
  };

  return (
    <tr>
      <td>{bn(serial)}</td>
      <td className="font-semibold">
        {editing ? (
          <NameSuggestInput
            label={`${bn(serial)} নং নাম`}
            options={names}
            className="simple-input w-40 px-1 py-1"
            value={name}
            onChange={setName}
            onKeyDown={onKeyDown}
          />
        ) : (
          row.name
        )}
      </td>
      <td>{row.address || "—"}</td>
      <td className="whitespace-nowrap">{showDate(row.date)}</td>
      <td>
        {editing ? (
          <input
            aria-label={`${bn(serial)} নং টাকার পরিমাণ`}
            inputMode="decimal"
            className="simple-input w-28 px-1 py-1 text-right"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={onKeyDown}
          />
        ) : (
          <>৳ {bn(row.amount)}</>
        )}
      </td>
      <td className="whitespace-nowrap">
        {editing ? (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-60"
              onClick={() => void save()}
            >
              {busy ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ"}
            </button>
            <button
              type="button"
              disabled={busy}
              className="rounded-md border px-3 py-1 text-xs"
              onClick={() => setEditing(false)}
            >
              বাতিল
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label={`${bn(serial)} নং লেনদেন এডিট করুন`}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-primary"
            onClick={start}
          >
            <Pencil size={12} />
            এডিট
          </button>
        )}
      </td>
    </tr>
  );
}

export function LedgerTable({
  title,
  rows,
  total,
  empty,
  onEdit,
  names = [],
}: {
  title: string;
  rows: LedgerEntry[];
  total: number;
  empty: string;
  onEdit: EditFn;
  /** Supplier names suggested in the name box while editing a line. */
  names?: string[];
}) {
  const options = names.map((name) => ({ name }));
  return (
    <section aria-label={title} className="mt-6 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
      <h2 className="text-xl font-bold text-primary">{title}</h2>
      {rows.length ? (
        <div className="invoice-table-scroll mt-4">
          <table className="data-table min-w-[760px]">
            <thead>
              <tr>
                {["ক্রমিক নং", "নাম", "ঠিকানা", "তারিখ", "টাকার পরিমাণ", ""].map((l, i) => (
                  <th key={i}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <LedgerRow key={r.id} row={r} serial={i + 1} onEdit={onEdit} names={options} />
              ))}
              <tr className="font-bold">
                <td colSpan={4} className="text-right">
                  মোট
                </td>
                <td>৳ {bn(total)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-muted-foreground">{empty}</p>
      )}
    </section>
  );
}
