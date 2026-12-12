import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { getChalanCash, saveChalanCash } from "@/lib/chalan-cash.functions";
import { chalanCashSchema } from "@/lib/chalan-cash";
import { amount, bn } from "@/lib/chalan-schema";

export function ChalanCashEditor({ id, editing, canEdit }: { id: string; editing: boolean; canEdit: boolean }) {
  const cache = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const query = useQuery({ queryKey: ["chalan-cash", id], queryFn: () => getChalanCash({ data: { id } }) });
  const save = useServerFn(saveChalanCash);
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async (_, variables) => {
      await Promise.all(["chalan-cash", "dag", "buyers", "buyer", "advance"].map((key) => cache.invalidateQueries({ queryKey: [key] })));
      setDrafts((current) => { const next = { ...current }; delete next[variables.data.buyerId]; return next; });
      toast.success("নগদ সংরক্ষণ হয়েছে; দাগ ও হাতে ক্যাশের হিসাব বদলেছে");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "নগদ সংরক্ষণ হয়নি"),
  });
  function commit(buyerId: string, stored: number) {
    const parsed = chalanCashSchema.safeParse({ id, buyerId, amount: amount(drafts[buyerId] ?? String(stored)) });
    if (!parsed.success) return void toast.error(parsed.error.issues[0]?.message ?? "সঠিক অঙ্ক দিন");
    mutation.mutate({ data: parsed.data });
  }
  return (
    <section aria-labelledby="chalan-cash-title" className="print-hidden mt-6 rounded-xl border bg-card p-4 sm:p-6">
      <h2 id="chalan-cash-title" className="text-xl font-bold text-primary">পাইকারদের নগদ গ্রহণ</h2>
      <p className="mt-2 text-sm text-muted-foreground">প্রতি পাইকারের এই চালানে গৃহীত মোট নগদ লিখে আলাদাভাবে সংরক্ষণ করুন। সংশোধন করলে আগের অঙ্ক বদলাবে, আবার যোগ হবে না। নতুন জমা আজকের তারিখে হবে।</p>
      {query.isPending && <p role="status" className="mt-4">নগদ হিসাব আসছে…</p>}
      {query.isError && <div role="alert" className="mt-4"><p>{query.error.message}</p><Button type="button" variant="outline" onClick={() => void query.refetch()}>আবার চেষ্টা করুন</Button></div>}
      {query.data?.length === 0 && <p className="mt-4">নগদ লিখতে চালানে পাইকারের নাম থাকতে হবে।</p>}
      <div className="mt-4 space-y-3">
        {query.data?.map((row) => (
          <div key={row.buyer_id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0 font-medium">{row.name}{row.payment_date && <p className="text-xs font-normal text-muted-foreground">জমার তারিখ: {new Date(`${row.payment_date}T00:00:00`).toLocaleDateString("bn-BD")}</p>}</div>
            {editing && canEdit ? (
              <div className="flex items-center gap-2">
                <span>৳</span>
                <input aria-label={`নগদ গ্রহণ ${row.name}`} className="simple-input min-w-0 w-36 text-right" inputMode="decimal" maxLength={20} placeholder="০" value={drafts[row.buyer_id] ?? (row.amount ? String(row.amount) : "")} disabled={mutation.isPending} onChange={(event) => setDrafts((current) => ({ ...current, [row.buyer_id]: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commit(row.buyer_id, row.amount); } }} />
                <Button type="button" disabled={mutation.isPending} aria-label={`নগদ সংরক্ষণ ${row.name}`} onClick={() => commit(row.buyer_id, row.amount)}>সংরক্ষণ</Button>
              </div>
            ) : <span className="font-semibold">৳ {bn(row.amount)}</span>}
          </div>
        ))}
      </div>
      {query.data && <p className="mt-4 text-right font-bold">মোট নগদ গ্রহণ: ৳ {bn(query.data.reduce((sum, row) => sum + row.amount, 0))}</p>}
    </section>
  );
}