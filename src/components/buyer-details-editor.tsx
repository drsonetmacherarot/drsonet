import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buyerSchema } from "@/lib/buyer-schema";
import { saveBuyer } from "@/lib/buyers.functions";
import { useAccess } from "./workspace";

type Buyer = { id: string; name: string; address: string; phone: string };

export function BuyerDetailsEditor({ buyer }: { buyer: Buyer }) {
  const { data: access } = useAccess();
  const canEdit = !!access?.isAdmin || !!access?.permissions.some((p) => p.module === "buyers" && p.can_edit);
  const save = useServerFn(saveBuyer);
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(buyer.name);
  const [address, setAddress] = useState(buyer.address);
  const [phone, setPhone] = useState(buyer.phone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!canEdit) return null;

  function start() {
    setName(buyer.name);
    setAddress(buyer.address);
    setPhone(buyer.phone);
    setError("");
    setOpen(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = buyerSchema.safeParse({ id: buyer.id, name, address, phone });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await save({ data: parsed.data });
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["buyers"] }),
        cache.invalidateQueries({ queryKey: ["dag"] }),
        cache.invalidateQueries({ queryKey: ["chalans"] }),
        cache.invalidateQueries({ queryKey: ["buyer"] }),
        cache.invalidateQueries({ queryKey: ["chalan-cash"] }),
      ]);
      setOpen(false);
      toast.success("পাইকারের তথ্য সংশোধন হয়েছে");
    } catch (err) {
      setError(err instanceof Error ? err.message : "তথ্য সংরক্ষণ করা যায়নি");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={start}><Pencil />তথ্য সম্পাদনা</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>পাইকারের তথ্য সম্পাদনা</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <label className="field-label">
              পাইকারের নাম
              <input className="simple-input mt-2" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoFocus required />
            </label>
            <label className="field-label">
              ঠিকানা
              <input className="simple-input mt-2" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
            </label>
            <label className="field-label">
              ফোন (ঐচ্ছিক)
              <input type="tel" className="simple-input mt-2" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
            </label>
            {error && <div role="alert" className="error-message">{error}</div>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
