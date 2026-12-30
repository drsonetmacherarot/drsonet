import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { startTransition, useState } from "react";
import { toast } from "sonner";
import { Workspace } from "@/components/workspace";
import { AdvanceDayClosing } from "@/components/advance-day-closing";
import { SalarySheet } from "@/components/salary-sheet";
import { AdvanceSupplierSheet } from "@/components/advance-supplier-sheet";
import { buildDaySheetRow } from "@/lib/advance";
import { cashWithCollections } from "@/lib/chalan-cash";
import { chalanHead } from "@/lib/chalan-queries";
import { dhakaDate } from "@/lib/chalan-schema";
import {
  addManagerCash,
  getAdvance,
  removeAdvanceLine,
  saveAdvance,
  saveAdvanceDay,
} from "@/lib/advance.functions";

const advanceOptions = (date: string) =>
  queryOptions({ queryKey: ["advance", date], queryFn: () => getAdvance({ data: { date } }) });

export const Route = createFileRoute("/_authenticated/advance")({
  loader: ({ context }) => context.queryClient.ensureQueryData(advanceOptions(dhakaDate())),
  head: () => chalanHead("ম্যানাজার", "দৈনিক দিনের হিসাব — হাত লেখা আদায় ও ব্যয়ের হিসাব।"),
  component: Advance,
});

function Advance() {
  const [date, setDate] = useState(dhakaDate());
  const { data } = useSuspenseQuery(advanceOptions(date));
  const qc = useQueryClient();
  const sheetRow = buildDaySheetRow(data.manual);
  const saveDay = useServerFn(saveAdvanceDay);
  const addCash = useServerFn(addManagerCash);
  const saveEntry = useServerFn(saveAdvance);
  const removeLine = useServerFn(removeAdvanceLine);
  const entryMut = useMutation({
    mutationFn: saveEntry,
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({ queryKey: ["advance", variables.data.date] });
      // অগ্রিম প্রদান / আদায় feed the অগ্রিম খাতা page.
      void qc.invalidateQueries({ queryKey: ["advance-ledger"] });
      // বিবিধ amounts feed the আয় ব্যয় sheet.
      void qc.invalidateQueries({ queryKey: ["expenses", variables.data.date.slice(0, 7)] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "owner"], refetchType: "none" });
    },
  });
  const removeMut = useMutation({
    mutationFn: removeLine,
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({ queryKey: ["advance", variables.data.date] });
      void qc.invalidateQueries({ queryKey: ["advance-ledger"] });
    },
  });
  const cashMut = useMutation({
    mutationFn: addCash,
    onSuccess: (_, variables) =>
      qc.invalidateQueries({ queryKey: ["advance", variables.data.date] }),
  });
  const dayMut = useMutation({
    mutationFn: saveDay,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["advance", date] });
      // উদ্বৃত্ত ও পানি feed the আয় ব্যয় sheet.
      void qc.invalidateQueries({ queryKey: ["expenses", date.slice(0, 7)] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "owner"], refetchType: "none" });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "দিনের হিসাব সংরক্ষণ হয়নি"),
  });
  // Keep the page on screen while another day's data loads (no jump back to the top).
  const changeDate = (next: string) => startTransition(() => setDate(next));
  const d = new Date(`${date}T00:00:00`);
  const heading = `${d.toLocaleDateString("bn-BD", { weekday: "long" })}, ${d.toLocaleDateString("bn-BD")}`;

  return (
    <Workspace module="advances" title="ম্যানাজার" caption="দৈনিক হিসাব">
      <div className="mt-6 grid gap-3 sm:flex sm:items-center">
        <div className="whitespace-nowrap text-xl font-bold text-primary">{heading}</div>
        <input
          type="date"
          aria-label="তারিখ"
          className="simple-input w-auto sm:w-48"
          value={date}
          onChange={(e) => e.target.value && changeDate(e.target.value)}
        />
      </div>
      <AdvanceSupplierSheet
        key={`sheet-${date}`}
        date={date}
        entries={data.manual}
        names={data.names}
        dagNonrefundable={data.dagNonrefundable}
        salaryTotal={data.salaryTotal}
        onSave={(supplier, field, amount) =>
          entryMut.mutateAsync({ data: { date, supplier, field, amount } })
        }
        onAddEntry={(supplier, field, amount, party) =>
          entryMut.mutateAsync({ data: { date, supplier, field, amount, party } })
        }
        onRemoveEntry={(supplier, field) =>
          removeMut.mutateAsync({ data: { date, supplier, field } })
        }
      />
      <AdvanceDayClosing
        key={date}
        date={date}
        onDateChange={changeDate}
        entries={data.day}
        chalanCash={data.chalanCash}
        miscTotal={cashWithCollections(
          sheetRow.miscTotal,
          data.dagNonrefundable.amount + data.salaryTotal,
        )}
        advanceCollect={{
          amount: sheetRow.values["advance_collect"] ?? 0,
          lines: sheetRow.advances.advance_collect.length,
        }}
        dagCollect={data.dagCollect}
        dagCash={data.dagCash}
        cashAdditions={data.cashAdditions}
        cashAdditionsTotal={data.cashAdditionsTotal}
        onAddCash={(amount) =>
          cashMut.mutateAsync({ data: { id: crypto.randomUUID(), date, amount } })
        }
        onSave={(field, amount) => dayMut.mutate({ data: { date, field, amount } })}
      />
      <SalarySheet month={date.slice(0, 7)} />
    </Workspace>
  );
}
