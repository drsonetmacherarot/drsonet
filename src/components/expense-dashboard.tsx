import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { bn, dhakaDate } from "@/lib/chalan-schema";
import { getExpenseYear } from "@/lib/expenses.functions";
import { DASHBOARD_COSTS, DASHBOARD_INCOME, type PeriodSummary } from "@/lib/expense-dashboard";

const yearOptions = (year: number) =>
  queryOptions({
    queryKey: ["expense-year", year],
    queryFn: () => getExpenseYear({ data: { year } }),
    placeholderData: keepPreviousData,
  });

type YearData = Awaited<ReturnType<typeof getExpenseYear>>;

const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("bn-BD", { month: "long" });
const taka = (n: number) => `৳ ${bn(n)}`;

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border bg-card p-4 shadow-sm">
      <h3 className="font-bold text-primary">{title}</h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Lines({
  items,
  values,
  totalLabel,
  total,
}: {
  items: ReadonlyArray<readonly [string, string]>;
  values: Record<string, number>;
  totalLabel: string;
  total: number;
}) {
  return (
    <dl className="space-y-1 text-sm">
      {items.map(([k, l]) => (
        <div key={k} className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{l}</dt>
          <dd>{taka(values[k] ?? 0)}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t pt-1 font-bold">
        <dt>{totalLabel}</dt>
        <dd>{taka(total)}</dd>
      </div>
    </dl>
  );
}

/** The four dashboard sections for one period (a month or the whole year). */
export function PeriodView({ title, s }: { title: string; s: PeriodSummary }) {
  return (
    <div>
      <h3 className="mt-5 text-lg font-bold">{title}</h3>
      <div className="mt-3 grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-4">
        <Card title="টোটাল সামারি">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-sm text-muted-foreground">মোট আয়</div>
              <strong className="whitespace-nowrap text-xl">{taka(s.totalIncome)}</strong>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">মোট ব্যয়</div>
              <strong className="whitespace-nowrap text-xl">{taka(s.totalCost)}</strong>
            </div>
          </div>
        </Card>
        <Card title="কাঁচা দাম ও পাকা দাম">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-sm text-muted-foreground">মোট কাঁচা দাম</div>
              <strong className="whitespace-nowrap text-xl">{taka(s.gross)}</strong>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">মোট পাকা দাম</div>
              <strong className="whitespace-nowrap text-xl">{taka(s.net)}</strong>
            </div>
          </div>
        </Card>
        <Card title="মোট আয়">
          <Lines
            items={DASHBOARD_INCOME}
            values={s.income}
            totalLabel="মোট আয়"
            total={s.totalIncome}
          />
        </Card>
        <Card title="মোট খরচ">
          <Lines
            items={DASHBOARD_COSTS}
            values={s.costs}
            totalLabel="মোট খরচ"
            total={s.totalCost}
          />
        </Card>
      </div>
    </div>
  );
}

/** Year picker, the year's months (click one for its summary) and the chosen period's sections. */
export function ExpenseDashboardView({
  data,
  year,
  years,
  onYear,
  initialMonth = null,
}: {
  data: YearData;
  year: number;
  years: number[];
  onYear: (year: number) => void;
  initialMonth?: string | null;
}) {
  // null = সারা বছর
  const [selected, setSelected] = useState<string | null>(initialMonth);
  const chosen = data.months.find((m) => m.month === selected);
  const chip = (active: boolean) =>
    `rounded-lg border px-3 py-2 text-left text-sm ${
      active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary"
    }`;

  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          বছর
          <select
            aria-label="বছর"
            className="simple-input w-auto"
            value={year}
            onChange={(e) => {
              setSelected(null);
              onYear(Number(e.target.value));
            }}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {bn(y).replace(/,/g, "")}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        <button
          type="button"
          aria-pressed={selected === null}
          className={chip(selected === null)}
          onClick={() => setSelected(null)}
        >
          <div className="font-semibold">সারা বছর</div>
          <div className="text-xs opacity-80">আয় {taka(data.total.totalIncome)}</div>
          <div className="text-xs opacity-80">ব্যয় {taka(data.total.totalCost)}</div>
        </button>
        {data.months.map((m) => (
          <button
            key={m.month}
            type="button"
            aria-pressed={selected === m.month}
            className={chip(selected === m.month)}
            onClick={() => setSelected(m.month)}
          >
            <div className="font-semibold">{monthName(m.month)}</div>
            <div className="text-xs opacity-80">আয় {taka(m.summary.totalIncome)}</div>
            <div className="text-xs opacity-80">ব্যয় {taka(m.summary.totalCost)}</div>
          </button>
        ))}
      </div>
      {chosen ? (
        <PeriodView
          title={`${monthName(chosen.month)} ${bn(year).replace(/,/g, "")}`}
          s={chosen.summary}
        />
      ) : (
        <PeriodView title={`সারা বছর ${bn(year).replace(/,/g, "")}`} s={data.total} />
      )}
    </>
  );
}

/** আয় ব্যয় ড্যাশবোর্ড section at the top of the আয় ব্যয় page. */
export function ExpenseDashboard() {
  const today = dhakaDate();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const years = Array.from({ length: thisYear - 2024 + 1 }, (_, i) => thisYear - i);
  const { data, error } = useQuery(yearOptions(year));

  return (
    <section
      aria-labelledby="expense-dashboard-title"
      className="mt-6 rounded-xl border bg-secondary/40 p-4 sm:p-6"
    >
      <h2 id="expense-dashboard-title" className="text-xl font-bold text-primary">
        আয় ব্যয় ড্যাশবোর্ড
      </h2>
      {error ? (
        <p className="mt-3 text-destructive">{error.message}</p>
      ) : !data ? (
        <p className="mt-3 text-muted-foreground">লোড হচ্ছে…</p>
      ) : (
        <ExpenseDashboardView
          key={data.year}
          data={data}
          year={data.year}
          years={years}
          onYear={setYear}
          initialMonth={data.year === thisYear ? today.slice(0, 7) : null}
        />
      )}
    </section>
  );
}
