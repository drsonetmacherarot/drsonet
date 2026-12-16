import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  SectionEditButton,
  SectionEditProvider,
  useLockedBox,
  useSectionChange,
  useSectionEdit,
} from "./section-edit";
import { parseAdvanceAmount } from "@/lib/advance";
import { bn } from "@/lib/chalan-schema";
import { buildSalaryMonth, parseAttendance, salarySlots } from "@/lib/salary";
import {
  getSalary,
  saveSalaryAmount,
  saveSalaryAttendance,
  saveSalaryName,
} from "@/lib/salary.functions";

export const salaryOptions = (month: string) =>
  queryOptions({ queryKey: ["salary", month], queryFn: () => getSalary({ data: { month } }) });

type SalaryData = Awaited<ReturnType<typeof getSalary>>;

/** Text/number box that saves on blur (or Enter) when its value changed. */
function CellInput({
  label,
  value,
  placeholder,
  className,
  numeric = false,
  onCommit,
}: {
  label: string;
  value: string;
  placeholder?: string;
  className: string;
  numeric?: boolean;
  onCommit: (value: string) => void;
}) {
  const { lockClass, ...lock } = useLockedBox(value.trim() !== "");
  const noteChange = useSectionChange();
  return (
    <input
      key={value}
      {...lock}
      aria-label={label}
      inputMode={numeric ? "decimal" : undefined}
      className={`simple-input px-1 py-1 ${numeric ? "text-right" : ""} ${className}${lockClass}`}
      placeholder={placeholder}
      defaultValue={value}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        if (e.target.value.trim() === value) return;
        noteChange();
        onCommit(e.target.value);
      }}
    />
  );
}

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("bn-BD", { day: "numeric", month: "short" });

export type SalaryHandlers = {
  onName: (slot: number, name: string) => Promise<unknown>;
  onAmount: (date: string, slot: number, amount: number) => Promise<unknown>;
  onAttendance: (
    date: string,
    change: { present?: number | null; note?: string },
  ) => Promise<unknown>;
};

/** The বেতন table: attendance and 22 employees down the side, the month's dates across. */
export function SalaryTable({
  month,
  data,
  onName,
  onAmount,
  onAttendance,
}: { month: string; data: SalaryData } & SalaryHandlers) {
  const names = new Map(data.staff.map((s) => [s.slot, s.name]));
  const sheet = buildSalaryMonth(month, data.entries, data.attendance);
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "সংরক্ষণ হয়নি");
  const staffName = (slot: number) => names.get(slot) || `কর্মচারী ${bn(slot)}`;

  return (
    <div className="invoice-table-scroll mt-4">
      <table className="data-table text-sm" data-no-stack>
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-card">কর্মচারী / তারিখ</th>
            {sheet.days.map((d) => (
              <th key={d.date} className="whitespace-nowrap text-center">
                {dayLabel(d.date)}
              </th>
            ))}
            <th className="bg-secondary">মোট</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="sticky left-0 z-10 whitespace-nowrap bg-card font-medium">
              উপস্থিত সংখ্যা
            </td>
            {sheet.days.map((d) => (
              <td key={d.date} className="p-1">
                <CellInput
                  numeric
                  label={`${d.date} উপস্থিত সংখ্যা`}
                  value={d.present === null ? "" : String(d.present)}
                  placeholder="সংখ্যা"
                  className="w-20"
                  onCommit={(v) => {
                    const present = parseAttendance(v);
                    if (present === undefined) return void toast.error("সঠিক সংখ্যা দিন");
                    void onAttendance(d.date, { present }).catch(fail);
                  }}
                />
              </td>
            ))}
            <td className="bg-secondary" />
          </tr>
          <tr>
            <td className="sticky left-0 z-10 whitespace-nowrap bg-card font-medium">
              অ্যাটেনডেন্স নোট
            </td>
            {sheet.days.map((d) => (
              <td key={d.date} className="p-1">
                <CellInput
                  label={`${d.date} অ্যাটেনডেন্স নোট`}
                  value={d.note}
                  placeholder="নোট"
                  className="w-24"
                  onCommit={(note) => void onAttendance(d.date, { note }).catch(fail)}
                />
              </td>
            ))}
            <td className="bg-secondary" />
          </tr>
          {salarySlots.map((slot) => (
            <tr key={slot}>
              <td className="sticky left-0 z-10 bg-card p-1">
                <CellInput
                  label={`কর্মচারী ${slot} এর নাম`}
                  value={names.get(slot) ?? ""}
                  placeholder={`কর্মচারী ${bn(slot)}`}
                  className="w-32 font-semibold"
                  onCommit={(name) => void onName(slot, name).catch(fail)}
                />
              </td>
              {sheet.days.map((d) => (
                <td key={d.date} className="p-1">
                  <CellInput
                    numeric
                    label={`${d.date} ${staffName(slot)} বেতন`}
                    value={d.amounts[slot] ? String(d.amounts[slot]) : ""}
                    placeholder="০"
                    className="w-20"
                    onCommit={(v) => {
                      const amount = parseAdvanceAmount(v);
                      if (amount === null) return void toast.error("সঠিক অঙ্ক দিন");
                      void onAmount(d.date, slot, amount).catch(fail);
                    }}
                  />
                </td>
              ))}
              <td className="bg-secondary text-right font-semibold">
                {bn(sheet.slotTotals[slot] ?? 0)}
              </td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className="sticky left-0 z-10 bg-card">দিনের মোট</td>
            {sheet.days.map((d) => (
              <td key={d.date} className="bg-secondary text-right">
                {bn(d.total)}
              </td>
            ))}
            <td className="bg-secondary text-right">{bn(sheet.total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** ম্যানাজার বেতন section for the month of the chosen date; the day totals feed আয় ব্যয় বেতন. */
export function SalarySheet({ month }: { month: string }) {
  const qc = useQueryClient();
  const edit = useSectionEdit("বেতন", month);
  const { data, error, isLoading } = useQuery(salaryOptions(month));
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["salary"] });
    void qc.invalidateQueries({ queryKey: ["expenses", month] });
    void qc.invalidateQueries({ queryKey: ["dashboard", "owner"], refetchType: "none" });
  };
  const nameFn = useServerFn(saveSalaryName);
  const amountFn = useServerFn(saveSalaryAmount);
  const attendanceFn = useServerFn(saveSalaryAttendance);
  const nameMut = useMutation({ mutationFn: nameFn, onSuccess: refresh });
  const amountMut = useMutation({ mutationFn: amountFn, onSuccess: refresh });
  const attendanceMut = useMutation({ mutationFn: attendanceFn, onSuccess: refresh });
  const title = new Date(`${month}-01T00:00:00`).toLocaleDateString("bn-BD", {
    month: "long",
    year: "numeric",
  });

  return (
    <section
      aria-labelledby="salary-sheet-title"
      className="mt-8 rounded-xl border bg-card p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="salary-sheet-title" className="text-xl font-bold text-primary">
          বেতন — {title}
        </h2>
        <SectionEditButton editing={edit.editing} onChange={edit.onChange} section="বেতন" />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        বাম কলামে কর্মচারীর নাম লিখুন (সব মাসে একই থাকবে), উপরে মাসের তারিখ — তারিখ দেখতে ডান-বামে
        সরান। প্রতিদিনের বেতন ও অ্যাটেনডেন্স লিখে ঘরের বাইরে ক্লিক করলে সংরক্ষণ হবে এবং ঘরটি লক হয়ে
        যাবে; আগে লেখা ঘর বদলাতে "এডিট" চাপুন, শেষে "সংরক্ষণ" — দুটোই কার্যক্রম পেজে লেখা থাকে।
        দিনের মোট আয় ব্যয় পেজের বেতন কলামে যাবে।
      </p>
      {error ? (
        <p className="mt-4 text-destructive">{error.message}</p>
      ) : isLoading || !data ? (
        <p className="mt-4 text-muted-foreground">লোড হচ্ছে…</p>
      ) : (
        <SectionEditProvider value={edit.state}>
          <SalaryTable
            month={month}
            data={data}
            onName={(slot, name) => nameMut.mutateAsync({ data: { slot, name } })}
            onAmount={(date, slot, amount) =>
              amountMut.mutateAsync({ data: { date, slot, amount } })
            }
            onAttendance={(date, change) =>
              attendanceMut.mutateAsync({ data: { date, ...change } })
            }
          />
        </SectionEditProvider>
      )}
    </section>
  );
}
