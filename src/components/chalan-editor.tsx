import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Plus, Printer, Download, Save, Trash2, Pencil, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Workspace, useAccess } from "./workspace";
import { ChalanReceipt } from "./chalan-receipt";
import { saveChalan, assignChalanNumber, deleteChalan } from "@/lib/chalans.functions";
import { buyersOptions } from "@/lib/buyer-queries";
import { activeBuyerNames } from "@/lib/buyer-schema";
import { nearBuyerNames } from "@/lib/dag";
import { NameSuggestInput, type NameOption } from "./name-suggest-input";
import { savedSuppliersOptions } from "@/lib/supplier-queries";

const FISH_OPTIONS: NameOption[] = ["তে", "পা", "সি", "শিং"].map((name) => ({ name }));
import { chalanOptions } from "@/lib/chalan-queries";
import { androidBridge, dataUriBase64, onAndroidBack } from "@/lib/android-bridge";
import {
  amount,
  bn,
  chalanSchema,
  DEFAULT_COMMISSION_RATE,
  chalanTotals,
  dhakaDate,
  itemSchema,
  lineAmount,
  maundText,
} from "@/lib/chalan-schema";
import type { Database } from "@/integrations/supabase/types";
import { askConfirm } from "./confirm-dialog";
const logoUrl = "/logo.jpg";
type Chalan = Database["public"]["Tables"]["chalans"]["Row"];
type Entry = { buyer: string; fish: string; kg: string; fraction: string; rate: string };
const emptyRow = (): Entry => ({ buyer: "", fish: "", kg: "", fraction: "", rate: "" });
export function ChalanEditor({
  saved,
  suggestions = [],
}: {
  saved?: Chalan;
  suggestions?: Chalan[];
}) {
  const { data: access } = useAccess();
  const canCreate =
    !!access?.isAdmin || !!access?.permissions.some((p) => p.module === "chalans" && p.can_create);
  const canEdit =
    !!access?.isAdmin || !!access?.permissions.some((p) => p.module === "chalans" && p.can_edit);
  const canViewBuyers =
    !!access?.isAdmin || !!access?.permissions.some((p) => p.module === "buyers" && p.can_view);
  const { data: buyers = [] } = useQuery({ ...buyersOptions, enabled: !!access && canViewBuyers });
  const buyerOptions = useMemo<NameOption[]>(
    () => activeBuyerNames(buyers).map((name) => ({ name })),
    [buyers],
  );
  const { data: savedSuppliers } = useQuery(savedSuppliersOptions);
  // The latest chalan of a name first, then the suppliers kept without chalans.
  const suppliers = useMemo(() => {
    const byName = new Map<string, { name: string; address: string; phone: string }>();
    const all = [
      ...suggestions.map((s) => ({ name: s.supplier_name, address: s.address, phone: s.phone })),
      ...(savedSuppliers ?? []),
    ];
    for (const s of all) if (!byName.has(s.name)) byName.set(s.name, s);
    return byName;
  }, [suggestions, savedSuppliers]);
  const supplierOptions = useMemo<NameOption[]>(
    () => [...suppliers.keys()].map((name) => ({ name })),
    [suppliers],
  );
  const [editing, setEditing] = useState(!saved);
  const [date, setDate] = useState(saved?.date ?? dhakaDate());
  const [number, setNumber] = useState<number | null>(saved?.number ?? null);
  const [numberInput, setNumberInput] = useState(saved?.number == null ? "" : String(saved.number));
  // সুট is entered only after the chalan has been printed (has a number) and never prints on the receipt.
  const printed = number !== null;
  const [supplier, setSupplier] = useState(saved?.supplier_name ?? "");
  const [address, setAddress] = useState(saved?.address ?? "");
  const [phone, setPhone] = useState(saved?.phone ?? "");
  const [rows, setRows] = useState<Entry[]>(() =>
    saved
      ? itemSchema
          .array()
          .parse(saved.items)
          .map((row) => ({
            ...row,
            kg: String(Number((row.kg + row.fraction).toFixed(3))),
            fraction: "0",
            rate: String(row.rate),
          }))
      : [emptyRow()],
  );
  const [rate, setRate] = useState(String(saved?.commission_rate ?? DEFAULT_COMMISSION_RATE));
  const [suit, setSuit] = useState(String(Number(saved?.extra ?? 0)));
  const [tax, setTax] = useState(saved?.tax_override == null ? "" : String(saved.tax_override));
  const [labor, setLabor] = useState(
    saved?.labor_override == null ? "" : String(saved.labor_override),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sheetRef = useRef<HTMLFormElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const save = useServerFn(saveChalan);
  const assign = useServerFn(assignChalanNumber);
  const remove = useServerFn(deleteChalan);
  async function removeChalan() {
    if (
      !saved ||
      !(await askConfirm({
        title: "চালানটি মুছে ফেলবেন?",
        description: "দাগ থেকে এর টাকা সরে যাবে, জমা থেকে যাবে।",
        confirmLabel: "হ্যাঁ, মুছুন",
      }))
    )
      return;
    setBusy(true);
    try {
      await remove({ data: { id: saved.id } });
      void cache.invalidateQueries({ queryKey: ["chalans"] });
      void cache.invalidateQueries({ queryKey: ["dag"] });
      void cache.invalidateQueries({ queryKey: ["dashboard", "owner"], refetchType: "none" });
      void cache.invalidateQueries({ queryKey: ["buyers"] });
      toast.success("চালান মুছে ফেলা হয়েছে");
      await navigate({ to: "/chalans" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "মুছা যায়নি");
    } finally {
      setBusy(false);
    }
  }
  const cache = useQueryClient();
  const navigate = useNavigate();
  const numericRows = rows.map((row) => ({
    ...row,
    kg: amount(row.kg),
    fraction: amount(row.fraction),
    rate: amount(row.rate),
  }));
  const chargeOverrides = {
    tax_override: tax.trim() === "" ? null : amount(tax),
    labor_override: labor.trim() === "" ? null : amount(labor),
  };
  const automaticTotals = chalanTotals({ items: numericRows, commission_rate: amount(rate) });
  const totals = chalanTotals({
    items: numericRows,
    commission_rate: amount(rate),
    suit: printed ? amount(suit) : 0,
    ...chargeOverrides,
  });
  // Leaving a chalan being made or edited (the back button, a menu link) with unsaved changes asks
  // first, in a page dialog — the Android app's WebView shows no window.confirm. Changes are
  // anything differing from how the page opened (for a new chalan: anything typed).
  const snapshot = JSON.stringify([
    date,
    numberInput,
    supplier,
    address,
    phone,
    rows,
    rate,
    suit,
    tax,
    labor,
  ]);
  const opened = useRef(snapshot);
  const wasEditing = useRef(editing);
  if (editing && !wasEditing.current) opened.current = snapshot; // এডিট pressed: start from here
  wasEditing.current = editing;
  const typed = opened.current !== snapshot;
  const leaveAllowed = useRef(false);
  const guard = useRef(false);
  guard.current = editing && typed;
  const leave = useBlocker({
    shouldBlockFn: () => guard.current && !leaveAllowed.current,
    enableBeforeUnload: () => guard.current && !leaveAllowed.current,
    withResolver: true,
  });
  // The app's own back button (no earlier page to go back to, or any back press in newer app builds):
  // ask in the same dialog, then let the app go back or close.
  const [appBack, setAppBack] = useState(false);
  useEffect(
    () =>
      onAndroidBack(() => {
        if (!guard.current || leaveAllowed.current) return false;
        setAppBack(true);
        return true;
      }),
    [],
  );
  const stay = () => {
    setAppBack(false);
    leave.reset?.();
  };
  const go = () => {
    if (appBack) {
      setAppBack(false);
      leaveAllowed.current = true;
      const app = androidBridge();
      if (app?.goBack) app.goBack();
      else window.history.back();
    } else leave.proceed?.();
  };
  function changeRow(index: number, key: keyof Entry, value: string) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const parsed = chalanSchema.safeParse({
      ...(saved ? { id: saved.id } : {}),
      number: numberInput.trim() === "" ? null : amount(numberInput),
      date,
      supplier_name: supplier,
      address,
      phone,
      items: numericRows,
      commission_rate: amount(rate),
      suit: printed ? amount(suit) : 0,
      ...chargeOverrides,
    });
    if (printed && saved && numberInput.trim() === "") {
      setError("প্রিন্ট হওয়া চালানের নং ফাঁকা রাখা যাবে না");
      return;
    }
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়");
      return;
    }
    setBusy(true);
    try {
      const result = await save({ data: parsed.data });
      setNumber(result.number);
      setNumberInput(result.number == null ? "" : String(result.number));
      // Mark related views stale without waiting for unrelated network reads.
      await cache.invalidateQueries({ queryKey: ["chalans"], refetchType: "none" });
      cache.setQueryData(chalanOptions(result.id).queryKey, result);
      void cache.invalidateQueries({ queryKey: ["buyers"], refetchType: "none" });
      void cache.invalidateQueries({ queryKey: ["dag"] });
      void cache.invalidateQueries({ queryKey: ["dashboard", "owner"], refetchType: "none" });
      toast.success("চালান সংরক্ষণ হয়েছে");
      setEditing(false);
      leaveAllowed.current = true;
      await navigate({ to: "/chalans/$id", params: { id: result.id } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "সংরক্ষণ করা যায়নি");
    } finally {
      setBusy(false);
    }
  }
  async function exportPdf(mode: "print" | "download") {
    if (!saved || !sheetRef.current) return;
    setBusy(true);
    setError("");
    try {
      let assignedNumber = number;
      if (assignedNumber === null) {
        const result = await assign({ data: { id: saved.id } });
        assignedNumber = result.number;
        setNumber(result.number);
        setNumberInput(String(result.number));
        void cache.invalidateQueries({ queryKey: ["chalans"], refetchType: "none" });
      }
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const { renderReceiptPdf, printReceipt } = await import("@/lib/chalan-pdf");
      const receipt = receiptRef.current;
      if (!receipt) throw new Error("চালান পাওয়া যায়নি");
      const fileName = `chalan-${date}-${assignedNumber}.pdf`;
      const app = androidBridge();
      if (app) {
        // Inside the Android app: hand the PDF to native code (see src/lib/android-bridge.ts).
        const pdf = await renderReceiptPdf(receipt);
        const base64 = dataUriBase64(pdf.output("datauristring"));
        if (mode === "download") app.savePdf(base64, fileName);
        else app.printPdf(base64, fileName.replace(/\.pdf$/, ""));
      } else if (mode === "download") {
        const pdf = await renderReceiptPdf(receipt);
        pdf.save(fileName);
      } else {
        await printReceipt(receipt);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF তৈরি করা যায়নি");
    } finally {
      setBusy(false);
    }
  }
  if (!saved && access && !canCreate)
    return (
      <Workspace title="নতুন চালান">
        <p className="mt-8">চালান তৈরির অনুমতি নেই।</p>
      </Workspace>
    );
  return (
    <Workspace
      title={
        saved
          ? number === null
            ? "চালান (প্রিন্ট হয়নি)"
            : `চালান নং ${bn(number)}`
          : "নতুন চালান"
      }
    >
      <div className="chalan-toolbar mt-6 flex flex-wrap items-center gap-2">
        <Button asChild variant="outline">
          <Link to="/chalans">
            <ArrowLeft />
            চালান তালিকা
          </Link>
        </Button>
        {saved && !editing && canEdit && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil />
            সম্পাদনা
          </Button>
        )}
        {saved && !editing && access?.isAdmin && (
          <Button variant="destructive" disabled={busy} onClick={() => void removeChalan()}>
            <Trash2 />
            চালান মুছুন
          </Button>
        )}
        {saved && !editing && (
          <>
            <Button variant="outline" disabled={busy} onClick={() => void exportPdf("print")}>
              <Printer />
              প্রিন্ট
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => void exportPdf("download")}>
              <Download />
              PDF ডাউনলোড
            </Button>
          </>
        )}
        {saved && canCreate && (
          <Button asChild>
            <Link to="/chalans/new">
              <Plus />
              নতুন চালান
            </Link>
          </Button>
        )}
      </div>
      <form ref={sheetRef} onSubmit={submit} className="invoice-sheet mt-6">
        <div className="invoice-print-brand">
          <img src={logoUrl} alt="ডাঃ সনেট মাছের আড়ৎ" />
          <div>
            <h2>ডাঃ সনেট মাছের আড়ৎ</h2>
            <p>আফতাবগঞ্জ বাজার, নবাবগঞ্জ, দিনাজপুর</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">
            তারিখ
            <input
              aria-label="তারিখ"
              className="simple-input mt-2"
              type="date"
              value={date}
              disabled={!editing}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
          {editing ? (
            <label className="field-label">
              চালান নং
              <input
                aria-label="চালান নং"
                className="simple-input mt-2"
                inputMode="numeric"
                placeholder={printed ? "" : "ফাঁকা রাখলে প্রিন্টের সময় স্বয়ংক্রিয়"}
                value={numberInput}
                onChange={(e) => setNumberInput(e.target.value)}
                required={printed}
              />
            </label>
          ) : (
            <div className="field-label">
              চালান নং
              <div className="simple-input mt-2 flex items-center">
                {number === null ? "" : bn(number)}
              </div>
            </div>
          )}
          <label className="field-label sm:col-span-2">
            বিক্রেতার নাম
            <NameSuggestInput
              label="বিক্রেতার নাম"
              className="simple-input mt-2 w-full"
              options={supplierOptions}
              value={supplier}
              disabled={!editing}
              onChange={(value) => {
                setSupplier(value);
                const found = suppliers.get(value);
                if (found) {
                  setAddress(found.address);
                  setPhone(found.phone);
                }
              }}
              required
              maxLength={100}
            />
          </label>
          <label className="field-label">
            ঠিকানা
            <input
              aria-label="ঠিকানা"
              className="simple-input mt-2"
              value={address}
              disabled={!editing}
              onChange={(e) => setAddress(e.target.value)}
              maxLength={300}
            />
          </label>
          <label className="field-label">
            ফোন
            <input
              aria-label="ফোন"
              className="simple-input mt-2"
              type="tel"
              value={phone}
              disabled={!editing}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={30}
            />
          </label>
        </div>
        <h2 className="my-6 text-center text-2xl font-semibold">চালান</h2>
        <div className="invoice-table-scroll">
          <table className="invoice-table">
            <thead>
              <tr>
                {["নাম", "মাছের নাম", "কেজি", "দর", "মোট"].map((label) => (
                  <th key={label}>{label}</th>
                ))}
                {editing && <th className="print-hidden" />}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {(["buyer", "fish", "kg", "rate"] as const).map((key) => (
                    <td key={key}>
                      {editing ? (
                        key === "buyer" || key === "fish" ? (
                          <NameSuggestInput
                            label={`${key === "buyer" ? "নাম" : "মাছের নাম"} ${index + 1}`}
                            className="invoice-input"
                            options={key === "buyer" ? buyerOptions : FISH_OPTIONS}
                            value={row[key]}
                            onChange={(value) => changeRow(index, key, value)}
                            required={key !== "buyer"}
                          />
                        ) : (
                          <input
                            aria-label={`${{ kg: "কেজি", rate: "দর" }[key]} ${index + 1}`}
                            className="invoice-input"
                            value={row[key]}
                            inputMode="decimal"
                            onChange={(e) => changeRow(index, key, e.target.value)}
                            placeholder={key === "kg" ? "১২.৫" : ""}
                            required
                          />
                        )
                      ) : null}
                      {editing &&
                        key === "buyer" &&
                        canViewBuyers &&
                        (() => {
                          const near = nearBuyerNames(row.buyer, activeBuyerNames(buyers));
                          if (!near) return null;
                          return (
                            <div className="print-hidden mt-1 flex flex-wrap items-center gap-1 text-xs">
                              <span className="rounded-full bg-accent/20 px-2 py-0.5">
                                নতুন নাম — খতিয়ানে যোগ হবে
                              </span>
                              {near.length > 0 && (
                                <span className="text-muted-foreground">কাছাকাছি নাম:</span>
                              )}
                              {near.map((name) => (
                                <button
                                  key={name}
                                  type="button"
                                  className="rounded-full border border-border px-2 py-0.5 text-primary"
                                  onClick={() => changeRow(index, "buyer", name)}
                                >
                                  {name}
                                </button>
                              ))}
                            </div>
                          );
                        })()}
                      {editing ? null : (
                        <span>
                          {key === "buyer" || key === "fish" ? row[key] : bn(amount(row[key]))}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="whitespace-nowrap font-semibold">
                    {bn(
                      lineAmount({
                        kg: amount(row.kg),
                        fraction: amount(row.fraction),
                        rate: amount(row.rate),
                      }).total,
                    )}
                  </td>
                  {editing && (
                    <td className="print-hidden">
                      <div className="flex">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`সারি নকল ${index + 1}`}
                          title="সারি নকল"
                          disabled={rows.length >= 100}
                          onClick={() => setRows([...rows, { ...row }])}
                        >
                          <Copy size={16} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`সারি মুছুন ${index + 1}`}
                          title="সারি মুছুন"
                          disabled={rows.length === 1}
                          onClick={async () => {
                            // A row with anything typed asks first; an empty row goes at once.
                            const filled = Object.values(row).some((v) => v.trim() !== "");
                            if (
                              filled &&
                              !(await askConfirm({
                                title: `${bn(index + 1)} নং সারি মুছে ফেলবেন?`,
                                description: [
                                  [
                                    row.buyer,
                                    row.fish,
                                    row.kg && `${row.kg} কেজি`,
                                    row.rate && `দর ${row.rate}`,
                                  ]
                                    .filter((v) => v && v.trim() !== "")
                                    .join(" — "),
                                  "এই সারিতে লেখা সব মুছে যাবে।",
                                ],
                                confirmLabel: "হ্যাঁ, মুছুন",
                              }))
                            )
                              return;
                            setRows((current) => current.filter((_, i) => i !== index));
                          }}
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {editing && (
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            disabled={rows.length >= 100}
            onClick={() => setRows([...rows, emptyRow()])}
          >
            <Plus />
            সারি যোগ করুন
          </Button>
        )}
        <div className="invoice-totals mt-6 ml-auto grid max-w-sm gap-3">
          <div className="flex justify-between font-semibold">
            <span>মোট ওজন</span>
            <span>
              {bn(totals.weight)} কেজি ({maundText(totals.weight)})
            </span>
          </div>
          <div className="flex justify-between border-b border-border pb-3 font-semibold">
            <span>মোট কাচা</span>
            <span>৳ {bn(totals.gross)}</span>
          </div>
          {([["সমিতি", totals.association]] as const).map(([label, value]) => (
            <div key={label} className="flex justify-between">
              <span>{label}</span>
              <span>৳ {bn(value)}</span>
            </div>
          ))}
          {(
            [
              {
                label: "খাজনা",
                value: tax,
                setValue: setTax,
                total: totals.tax,
                automatic: automaticTotals.tax,
              },
              {
                label: "কুলি",
                value: labor,
                setValue: setLabor,
                total: totals.labor,
                automatic: automaticTotals.labor,
              },
            ] as const
          ).map((charge) => (
            <label key={charge.label} className="grid grid-cols-[1fr_auto] items-center gap-3">
              <span>{charge.label}</span>
              {editing ? (
                <span className="flex items-center gap-2">
                  ৳
                  <input
                    aria-label={charge.label}
                    className="simple-input w-28 text-right"
                    inputMode="decimal"
                    placeholder={bn(charge.automatic)}
                    value={charge.value}
                    onChange={(e) => charge.setValue(e.target.value)}
                  />
                </span>
              ) : (
                <span>৳ {bn(charge.total)}</span>
              )}
            </label>
          ))}
          {editing && (
            <p className="text-xs text-muted-foreground">
              খাজনা ও কুলি ফাঁকা রাখলে ওজন অনুযায়ী স্বয়ংক্রিয় হিসাব হবে।
            </p>
          )}
          <label className="grid grid-cols-[1fr_auto] items-center gap-3">
            <span className="flex items-center gap-2">
              আড়ৎ
              {editing ? (
                <input
                  aria-label="আড়ৎ শতাংশ"
                  className="simple-input w-20 text-right"
                  inputMode="decimal"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
              ) : (
                <span>{bn(amount(rate))}</span>
              )}
              %
            </span>
            <span className="text-right">৳ {bn(totals.commission)}</span>
          </label>
          {printed && (
            <label className="grid grid-cols-[1fr_auto] items-center gap-3">
              <span>সুট</span>
              {editing ? (
                <input
                  aria-label="সুট"
                  className="simple-input w-28 text-right"
                  inputMode="decimal"
                  placeholder="০"
                  value={suit}
                  onChange={(e) => setSuit(e.target.value)}
                />
              ) : (
                <span>৳ {bn(totals.suit)}</span>
              )}
            </label>
          )}
          {printed && editing && (
            <p className="text-xs text-muted-foreground">
              সুট চালানে প্রিন্ট হবে না; আয় ব্যয়ের সুট কলামে যোগ হবে।
            </p>
          )}
          <div className="flex justify-between border-t border-border pt-3 font-semibold">
            <span>মোট খরচ</span>
            <span>৳ {bn(totals.expenses)}</span>
          </div>
          <div className="flex justify-between bg-secondary p-3 text-lg font-semibold">
            <span>মোট পাকা</span>
            <span>৳ {bn(totals.net)}</span>
          </div>
        </div>
        {error && (
          <div role="alert" className="error-message mt-5">
            {error}
          </div>
        )}
        {editing && (
          <div className="print-hidden mt-6 flex gap-3">
            <Button type="submit" disabled={busy || (saved ? !canEdit : !canCreate)}>
              <Save />
              {busy ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ"}
            </Button>
            {saved && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void navigate({ to: "/chalans" })}
              >
                বাতিল
              </Button>
            )}
          </div>
        )}
      </form>
      {saved && !editing && (
        <ChalanReceipt
          ref={receiptRef}
          date={date}
          number={number}
          supplier={supplier}
          address={address}
          phone={phone}
          items={numericRows}
          commissionRate={amount(rate)}
          taxOverride={chargeOverrides.tax_override}
          laborOverride={chargeOverrides.labor_override}
        />
      )}
      <AlertDialog
        open={leave.status === "blocked" || appBack}
        onOpenChange={(open) => !open && stay()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {saved ? "চালান সম্পাদনা" : "চালান বানানো"} থেকে বের হতে চাচ্ছেন?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {saved
                ? "পরিবর্তনগুলো এখনো সংরক্ষণ হয়নি। বের হলে নতুন লেখা সব হারিয়ে যাবে।"
                : "চালানটি এখনো সংরক্ষণ হয়নি। বের হলে লেখা সব হারিয়ে যাবে।"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={stay}>না, এখানেই থাকব</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={go}
            >
              হ্যাঁ, বের হব
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Workspace>
  );
}
