import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Workspace } from "@/components/workspace";
import { chalanHead } from "@/lib/chalan-queries";
import { bn, dhakaDate } from "@/lib/chalan-schema";
import { getExpenses, saveExpense } from "@/lib/expenses.functions";
import {
  CHALAN_COLUMNS,
  CHALAN_FED_COLUMNS,
  MANUAL_COLUMNS,
  advanceDaily,
  chalanDaily,
  isAdvanceFedColumn,
  isRemainderColumn,
  isDayFedColumn,
  dayClosingDaily,
  REMAINDER_COLUMNS,
  remainder,
  monthDays,
  SALARY_FED_COLUMN,
  NDP_COLUMN,
  ndp,
} from "@/lib/expenses";
import { salaryDaily } from "@/lib/salary";

const expensesOptions = (month: string) =>
  queryOptions({ queryKey: ["expenses", month], queryFn: () => getExpenses({ data: { month } }) });

export const Route = createFileRoute("/_authenticated/expenses")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(expensesOptions(dhakaDate().slice(0, 7))),
  head: () => chalanHead("আয় ব্যয়", "মাসিক আয় ব্যয়ের হিসাব, চালান থেকে স্বয়ংক্রিয়।"),
  component: Expenses,
});

function Expenses() {
  const [month, setMonth] = useState(dhakaDate().slice(0, 7));
  const { data } = useSuspenseQuery(expensesOptions(month));
  const qc = useQueryClient();
  const save = useServerFn(saveExpense);
  const mut = useMutation({
    mutationFn: save,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["expenses", month] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "owner"], refetchType: "none" });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "সংরক্ষণ হয়নি"),
  });
  const days = monthDays(month);
  const daily = chalanDaily(data.chalans, month);
  const fromAdvance = advanceDaily(data.advance, month);
  const fromDay = dayClosingDaily(data.dayClosing, month);
  const fromSalary = salaryDaily(data.salary, month);
  const manual = new Map(data.manual.map((e) => [`${e.date}|${e.field}`, e.amount]));
  /** Value of a column on a day: chalan-summed, manager-summed, or typed. */
  const cell = (k: string, d: string): number =>
    k === NDP_COLUMN
      ? ndp((c) => cell(c, d))
      : isRemainderColumn(k)
        ? remainder(
            daily.get(d)?.[REMAINDER_COLUMNS[k].chalan] ?? 0,
            cell(REMAINDER_COLUMNS[k].paid, d),
          )
        : CHALAN_FED_COLUMNS.has(k) || CHALAN_COLUMNS.some(([c]) => c === k)
          ? (daily.get(d)?.[k as "gross"] ?? 0)
          : isAdvanceFedColumn(k)
            ? (fromAdvance.get(d)?.[k] ?? 0)
            : isDayFedColumn(k)
              ? (fromDay.get(d)?.[k] ?? 0)
              : k === SALARY_FED_COLUMN
                ? (fromSalary.get(d) ?? 0)
                : (manual.get(`${d}|${k}`) ?? 0);
  const colTotal = (k: string) => Math.round(days.reduce((s, d) => s + cell(k, d), 0) * 100) / 100;
  const autoColumn = (k: string) =>
    CHALAN_FED_COLUMNS.has(k) ||
    isAdvanceFedColumn(k) ||
    isRemainderColumn(k) ||
    isDayFedColumn(k) ||
    k === SALARY_FED_COLUMN ||
    k === NDP_COLUMN;
  const label = new Date(`${month}-01T00:00:00`).toLocaleDateString("bn-BD", {
    month: "long",
    year: "numeric",
  });

  return (
    <Workspace title="আয় ব্যয়" caption={label}>
      <div className="mt-6 flex items-center gap-3">
        <input
          type="month"
          aria-label="মাস"
          className="simple-input w-auto"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
      </div>
      <div className="invoice-table-scroll mt-4">
        <table className="data-table min-w-[2600px] text-sm">
          <thead>
            <tr>
              <th>ক্রম</th>
              <th>তারিখ</th>
              {CHALAN_COLUMNS.map(([k, l]) => (
                <th key={k} className="bg-secondary">
                  {l}
                </th>
              ))}
              {MANUAL_COLUMNS.map(([k, l]) => (
                <th key={k} className={autoColumn(k) ? "bg-secondary" : undefined}>
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((d, i) => (
              <tr key={d}>
                <td>{bn(i + 1)}</td>
                <td className="whitespace-nowrap">
                  {new Date(`${d}T00:00:00`).toLocaleDateString("bn-BD")}
                </td>
                {CHALAN_COLUMNS.map(([k]) => (
                  <td key={k}>{bn(daily.get(d)?.[k] ?? 0)}</td>
                ))}
                {MANUAL_COLUMNS.map(([k, l]) => {
                  if (autoColumn(k))
                    return (
                      <td
                        key={k}
                        className="bg-secondary"
                        title={
                          k === NDP_COLUMN
                            ? "আয় (আড়ৎ, খাজনা, কুলি, সমিতি, উদ্বৃত্ত, A.P.P, সুট, পানি, R.P.P) − ব্যয় (বেতন, A.P, বক্সিস, নাস্তা, ভ্যান, লিংক, তেল, C/B, দান, অফের, Rent, E BILL, R.P)"
                            : k === SALARY_FED_COLUMN
                              ? "ম্যানাজার পাতার বেতন অংশ থেকে স্বয়ংক্রিয়"
                              : CHALAN_FED_COLUMNS.has(k)
                                ? "প্রিন্ট করা চালানের সুট থেকে স্বয়ংক্রিয়"
                                : isRemainderColumn(k)
                                  ? k === "app"
                                    ? "চালানের সমিতি − A.P (অবশিষ্ট)"
                                    : "চালানের খাজনা − R.P (অবশিষ্ট)"
                                  : isDayFedColumn(k)
                                    ? "ম্যানাজার পাতার পুরো দিনের হিসাব থেকে স্বয়ংক্রিয়"
                                    : "ম্যানাজার পাতার বিক্রেতাদের হিসাব থেকে স্বয়ংক্রিয়"
                        }
                      >
                        {bn(cell(k, d))}
                      </td>
                    );
                  const v = manual.get(`${d}|${k}`) ?? 0;
                  return (
                    <td key={k} className="p-1">
                      <input
                        key={`${d}${k}${v}`}
                        aria-label={`${l} ${d}`}
                        inputMode="decimal"
                        className="simple-input w-20 px-1 py-1 text-right"
                        defaultValue={v ? String(v) : ""}
                        onBlur={(e) => {
                          const raw = e.target.value
                            .replace(/[০-৯]/g, (c) => String("০১২৩৪৫৬৭৮৯".indexOf(c)))
                            .trim();
                          const n = raw === "" ? 0 : Number(raw);
                          if (!Number.isFinite(n) || n < 0)
                            return void toast.error("সঠিক অঙ্ক দিন");
                          if (n !== v) mut.mutate({ data: { date: d, field: k, amount: n } });
                        }}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="font-bold">
              <td colSpan={2}>মোট</td>
              {CHALAN_COLUMNS.map(([k]) => (
                <td key={k}>{bn(colTotal(k))}</td>
              ))}
              {MANUAL_COLUMNS.map(([k]) => (
                <td key={k}>{bn(colTotal(k))}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </Workspace>
  );
}
