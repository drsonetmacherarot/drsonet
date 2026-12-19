import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { BookOpen, Pencil, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Workspace, useAccess } from "@/components/workspace";
import { buyersOptions } from "@/lib/buyer-queries";
import { saveBuyer } from "@/lib/buyers.functions";
import { mergeBuyers } from "@/lib/dag.functions";
import { buyerSchema } from "@/lib/buyer-schema";
import { chalanHead } from "@/lib/chalan-queries";
import { bn } from "@/lib/chalan-schema";
import { normalizeDigits } from "@/lib/account-schema";
import type { Database } from "@/integrations/supabase/types";
import { askConfirm } from "@/components/confirm-dialog";

type Buyer = Database["public"]["Tables"]["buyers"]["Row"];

export const Route = createFileRoute("/_authenticated/dues")({
  loader: ({ context }) => context.queryClient.ensureQueryData(buyersOptions),
  head: () => chalanHead("খতিয়ান (দাগ)", "পাইকারদের নাম, ঠিকানা, ফোন ও চালানের সব হিসাব দেখুন।"),
  component: BuyerDirectory,
});

function BuyerDirectory() {
  const { data: buyers } = useSuspenseQuery(buyersOptions);
  const { data: access } = useAccess();
  const save = useServerFn(saveBuyer);
  const merge = useServerFn(mergeBuyers);
  const [mergeId, setMergeId] = useState("");
  const cache = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Buyer>();
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canCreate =
    !!access?.isAdmin || !!access?.permissions.some((p) => p.module === "buyers" && p.can_create);
  const canEdit =
    !!access?.isAdmin || !!access?.permissions.some((p) => p.module === "buyers" && p.can_edit);
  const filtered = buyers.filter((buyer) =>
    normalizeDigits(`${buyer.name} ${buyer.address} ${buyer.phone}`)
      .toLowerCase()
      .includes(normalizeDigits(search).toLowerCase()),
  );

  function openForm(buyer?: Buyer) {
    setEditing(buyer);
    setName(buyer?.name ?? "");
    setAddress(buyer?.address ?? "");
    setPhone(buyer?.phone ?? "");
    setError("");
    setFormOpen(true);
  }
  async function runMerge() {
    if (!editing || !mergeId) return;
    const other = buyers.find((b) => b.id === mergeId);
    const ok = await askConfirm({
      title: "পাইকার একত্র করবেন?",
      description: `"${other?.name}"-এর সব চালান ও জমা "${editing.name}"-এ চলে যাবে।`,
      confirmLabel: "হ্যাঁ, একত্র করুন",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await merge({ data: { keep: editing.id, drop: mergeId } });
      await cache.invalidateQueries({ queryKey: ["buyers"] });
      void cache.invalidateQueries({ queryKey: ["dag"] });
      void cache.invalidateQueries({ queryKey: ["chalans"] });
      toast.success("পাইকার একত্র হয়েছে");
      void cache.invalidateQueries({ queryKey: ["chalan-cash"] });
      void cache.invalidateQueries({ queryKey: ["buyer"] });
      setMergeId("");
      closeForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "একত্র করা যায়নি");
    } finally {
      setBusy(false);
    }
  }
  function closeForm() {
    setFormOpen(false);
    setEditing(undefined);
    setError("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const parsed = buyerSchema.safeParse({
      ...(editing ? { id: editing.id } : {}),
      name,
      address,
      phone,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়");
      return;
    }
    setBusy(true);
    try {
      await save({ data: parsed.data });
      await cache.invalidateQueries({ queryKey: ["buyers"] });
      void cache.invalidateQueries({ queryKey: ["dag"] });
      void cache.invalidateQueries({ queryKey: ["chalans"] });
      toast.success(editing ? "পাইকারের তথ্য পরিবর্তন হয়েছে" : "পাইকার খতিয়ানে যোগ হয়েছে");
      void cache.invalidateQueries({ queryKey: ["chalan-cash"] });
      closeForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "তথ্য সংরক্ষণ করা যায়নি");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Workspace
      module="buyers"
      title="খতিয়ান (দাগ)"
      caption="পাইকারের নামে ক্লিক করে তার সব চালানের হিসাব দেখুন"
    >
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <label className="relative w-full max-w-md">
          <input
            className="simple-input pr-10"
            aria-label="পাইকার খুঁজুন"
            placeholder="নাম, ঠিকানা বা ফোন"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Search className="pointer-events-none absolute right-3 top-3 size-5 text-muted-foreground" />
        </label>
        {canCreate && (
          <Button onClick={() => openForm()}>
            <Plus />
            পাইকার যোগ করুন
          </Button>
        )}
      </div>

      {formOpen && (
        <form onSubmit={submit} className="mt-5 rounded-lg border border-border bg-card p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              {editing ? "পাইকারের তথ্য সম্পাদনা" : "নতুন পাইকার"}
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="ফর্ম বন্ধ করুন"
              onClick={closeForm}
            >
              <X />
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="field-label">
              পাইকারের নাম
              <input
                aria-label="পাইকারের নাম"
                className="simple-input mt-2"
                placeholder="যেমন: রতন (ভবানীপুর)"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={100}
                autoFocus
              />
            </label>
            <label className="field-label">
              ঠিকানা
              <input
                aria-label="পাইকারের ঠিকানা"
                className="simple-input mt-2"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                maxLength={300}
              />
            </label>
            <label className="field-label">
              ফোন (ঐচ্ছিক)
              <input
                aria-label="পাইকারের ফোন"
                className="simple-input mt-2"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                maxLength={30}
              />
            </label>
          </div>
          {editing && access?.isAdmin && (
            <div className="mt-4 flex flex-wrap items-end gap-3 rounded-md border border-dashed border-border p-3">
              <label className="field-label">
                অন্য পাইকারকে এই নামে একত্র করুন
                <select
                  aria-label="একত্র করার পাইকার"
                  className="simple-input mt-2"
                  value={mergeId}
                  onChange={(e) => setMergeId(e.target.value)}
                >
                  <option value="">বাছাই করুন</option>
                  {buyers
                    .filter((b) => b.id !== editing.id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={!mergeId || busy}
                onClick={() => void runMerge()}
              >
                একত্র করুন
              </Button>
            </div>
          )}
          {error && (
            <div role="alert" className="error-message mt-4">
              {error}
            </div>
          )}
          <div className="mt-4 flex gap-3">
            <Button type="submit" disabled={busy || (editing ? !canEdit : !canCreate)}>
              {busy ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ"}
            </Button>
            <Button type="button" variant="outline" onClick={closeForm}>
              বাতিল
            </Button>
          </div>
        </form>
      )}

      <div className="my-5 border-y border-border py-3 text-sm text-muted-foreground">
        মোট {bn(filtered.length)} জন পাইকার
      </div>
      {filtered.length ? (
        <div className="invoice-table-scroll">
          <table className="data-table min-w-[560px]">
            <thead>
              <tr>
                <th>নাম</th>
                <th>ঠিকানা</th>
                <th>ফোন</th>
                {canEdit && (
                  <th>
                    <span className="sr-only">সম্পাদনা</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.map((buyer) => (
                <tr key={buyer.id}>
                  <td>
                    <Link
                      to="/dues/$id"
                      params={{ id: buyer.id }}
                      className="font-semibold text-primary underline-offset-4 hover:underline"
                    >
                      {buyer.name}
                    </Link>
                  </td>
                  <td>{buyer.address || "—"}</td>
                  <td>{buyer.phone || "—"}</td>
                  {canEdit && (
                    <td className="w-12">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`${buyer.name} সম্পাদনা`}
                        title="সম্পাদনা"
                        onClick={() => openForm(buyer)}
                      >
                        <Pencil size={17} />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-section">
          <BookOpen className="size-10" />
          <p>
            {buyers.length ? "এই নামে কোনো পাইকার পাওয়া যায়নি" : "এখনও কোনো পাইকার যোগ করা হয়নি"}
          </p>
        </div>
      )}
    </Workspace>
  );
}
