import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { amount } from "@/lib/chalan-schema";
import { updatePayment } from "@/lib/dag.functions";
import { useAccess } from "./workspace";

type Payment = { id: string; date: string; amount: number; note: string };

export function PaymentEditor({ payment }: { payment: Payment }) {
  const { data: access } = useAccess();
  const canEdit = !!access?.isAdmin || !!access?.permissions.some((p) => p.module === "dues" && p.can_edit);
  const update = useServerFn(updatePayment);
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(payment.date);
  const [value, setValue] = useState(String(payment.amount));
  const [note, setNote] = useState(payment.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!canEdit) return null;

  function start() {
    setDate(payment.date);
    setValue(String(payment.amount));
    setNote(payment.note);
    setError("");
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const sum = amount(value);
    if (!(sum > 0)) {
      setError("টাকার অঙ্ক দিন");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await update({ data: { id: payment.id, date, amount: sum, note } });
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["dag"] }),
        cache.invalidateQueries({ queryKey: ["buyers"] }),
        cache.invalidateQueries({ queryKey: ["buyer"] }),
        cache.invalidateQueries({ queryKey: ["chalan-cash"] }),
        cache.invalidateQueries({ queryKey: ["advance"] }),
      ]);
      setOpen(false);
      toast.success("জমা সংশোধন হয়েছে");
    } catch (err) {
      setError(err instanceof Error ? err.message : "জমা সংশোধন করা যায়নি");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="ghost" size="icon" aria-label="জমা সম্পাদনা" title="জমা সম্পাদনা" onClick={start}>
        <Pencil />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>জমা সম্পাদনা</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <label className="field-label">
              তারিখ
              <input type="date" className="simple-input mt-2" value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label className="field-label">
              জমার টাকা
              <input className="simple-input mt-2" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} autoFocus required />
            </label>
            <label className="field-label">
              নোট (ঐচ্ছিক)
              <input className="simple-input mt-2" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
            </label>
            {error && <div role="alert" className="error-message">{error}</div>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
