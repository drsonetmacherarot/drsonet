import { describe, expect, it } from "vitest";
import { buildReports, type ReportData } from "@/lib/sheet-reports";

const chalan = (over: Partial<ReportData["chalans"][number]>) => ({
  id: "c1",
  number: 1,
  date: "2026-12-01",
  supplier_name: "করিম",
  address: "বিরল",
  phone: "017",
  weight: 10.5,
  gross: 1000,
  net: 900,
  commission: 50,
  tax: 20,
  labor: 20,
  association: 10,
  expenses: 100,
  extra: 0,
  ...over,
});

const data: ReportData = {
  today: "2026-12-03",
  chalans: [
    chalan({}),
    chalan({ id: "c2", number: 2, date: "2026-12-02", gross: 500, net: 450, expenses: 50 }),
  ],
  dailyExpenses: [],
  advanceEntries: [
    {
      date: "2026-12-02",
      supplier: "দৈনিক",
      field: "advance_paid:abc123",
      amount: 300,
      party: "করিম",
    },
    { date: "2026-12-02", supplier: "দৈনিক", field: "breakfast", amount: 40, party: null },
  ],
  // A typed পুর্বের জের আদায় is added to the day's দাগ জমা.
  dayEntries: [
    { date: "2026-12-02", field: "opening_cash", amount: 1000 },
    { date: "2026-12-02", field: "old_collect", amount: 999 },
    { date: "2026-12-02", field: "advance_collect", amount: 888 },
  ],
  cashAdditions: [{ date: "2026-12-02", amount: 200 }],
  chalanCash: [{ date: "2026-12-02", amount: 50 }],
  dagCollect: [
    { date: "2026-12-02", amount: 200 },
    { date: "2026-12-02", amount: 100 },
    // Ticked নগদ বিক্রি on the দাগ page: আজকের নগদ বিক্রি, not পুর্বের জের আদায়.
    { date: "2026-12-02", amount: 70, note: "নগদ বিক্রি" },
  ],
  salary: [
    { date: "2026-12-02", amount: 300 },
    { date: "2026-12-02", amount: 200 },
  ],
  buyers: [{ id: "b1", name: "রহিম", address: "", phone: "", active: true }],
  dagEntries: [
    { buyer_id: "b1", entry_date: "2026-12-01", charge: 700, paid: 0 },
    { buyer_id: "b1", entry_date: "2026-12-02", charge: 80, paid: 300 },
  ],
  nonrefundable: [{ buyer_id: "b1", date: "2026-12-02", amount: 20 }],
  ledger: [
    { date: "2026-12-02", field: "advance_paid", name: "করিম", address: "বিরল", amount: 300 },
    { date: "2026-12-03", field: "advance_collect", name: "করিম", address: "বিরল", amount: 100 },
  ],
};

const tab = (title: string) => {
  const r = buildReports(data).find((t) => t.title === title)!;
  const col = (row: (string | number)[], h: string) => row[r.headers.indexOf(h)];
  return { ...r, col };
};

describe("sheet page tabs", () => {
  it("builds the seven page tabs in the website's order", () => {
    expect(buildReports(data).map((t) => t.title)).toEqual([
      "আয় ব্যয়",
      "ম্যানাজার",
      "অগ্রিম খাতা",
      "দাগ",
      "দাগ খতিয়ান",
      "সাপ্লাইয়ার",
      "সাপ্লাইয়ার খতিয়ান",
    ]);
  });

  it("আয় ব্যয়: month total first, then days newest first", () => {
    const t = tab("আয় ব্যয়");
    expect(t.rows.map((r) => r[0])).toEqual(["12/2026 মাসের মোট", "02/12/2026", "01/12/2026"]);
    expect(t.col(t.rows[0]!, "কাচা দাম")).toBe(1500);
    expect(t.col(t.rows[1]!, "নাস্তা")).toBe(40);
    expect(t.col(t.rows[1]!, "অফের")).toBe(20);
  });

  it("ম্যানাজার: পুরো দিনের হিসাব with chalan cash and নতুন হাতে ক্যাশ", () => {
    const t = tab("ম্যানাজার");
    const day = t.rows[0]!;
    expect(day[0]).toBe("02/12/2026");
    expect(t.col(day, "অগ্রিম প্রদান")).toBe(300);
    expect(t.col(day, "অগ্রিম প্রদান — নাম")).toBe("করিম ৳300");
    expect(t.col(day, "আজকের নগদ বিক্রি")).toBe(120);
    // আজকের বিবিধ = মোট বিবিধ (নাস্তা 40 + বেতন 500), taken off the cash; the দাগ অফেরতযোগ্য 20 is only shown.
    expect(t.col(day, "অফেরতযোগ্য")).toBe(20);
    expect(t.col(day, "বেতন")).toBe(500);
    expect(t.col(day, "মোট বিবিধ")).toBe(540);
    expect(t.col(day, "আজকের বিবিধ")).toBe(540);
    // পুর্বের জের আদায় = typed 999 + the day's দাগ জমা (200 + 100).
    expect(t.col(day, "পুর্বের জের আদায়")).toBe(1299);
    // অগ্রিম আদায় = the বিক্রেতাদের হিসাব অগ্রিম আদায় lines (none here), not the typed 888.
    expect(t.col(day, "অগ্রিম আদায় (দিনের হিসাব)")).toBe(0);
    // The day's অগ্রিম প্রদান comes off মোট, so off the cash too.
    expect(t.col(day, "অগ্রিম প্রদান (দিনের হিসাব)")).toBe(300);
    expect(t.col(day, "হাতে ক্যাশ")).toBe(1779);
  });

  it("অগ্রিম খাতা: totals and each name's running balance", () => {
    const t = tab("অগ্রিম খাতা");
    expect(t.rows[0]).toEqual(["সব মোট", "", "", 300, 100, 200]);
    expect(t.rows[1]).toEqual(["03/12/2026", "করিম", "বিরল", "", 100, 200]);
  });

  it("দাগ and দাগ খতিয়ান agree on what the buyer owes", () => {
    const dag = tab("দাগ");
    expect(dag.col(dag.rows[1]!, "অবশিষ্ট")).toBe(480);
    const ledger = tab("দাগ খতিয়ান");
    expect(ledger.rows).toEqual([
      ["রহিম", "01/12/2026", 700, 0, 0, 700],
      ["রহিম", "02/12/2026", 100, 300, 20, 480],
    ]);
  });

  it("সাপ্লাইয়ার খতিয়ান ends each supplier with its মোট", () => {
    const t = tab("সাপ্লাইয়ার খতিয়ান");
    expect(t.rows.at(-1)).toEqual(["করিম — মোট (2টি চালান)", "", "", "", "", 21, 1500, 150, 1350]);
    expect(tab("সাপ্লাইয়ার").col(tab("সাপ্লাইয়ার").rows[1]!, "মোট গ্রাম")).toBe(500);
  });
});

describe("a deleted (hidden) buyer", () => {
  it("leaves the দাগ tab but keeps its history in দাগ খতিয়ান and আয় ব্যয়", () => {
    const hidden = { ...data, buyers: [{ ...data.buyers[0]!, hidden_at: "2026-12-03T00:00:00Z" }] };
    const reports = buildReports(hidden);
    const dag = reports.find((t) => t.title === "দাগ")!;
    expect(dag.rows).toHaveLength(1); // only the মোট row
    const ledger = reports.find((t) => t.title === "দাগ খতিয়ান")!;
    expect(ledger.rows[1]).toEqual(["রহিম (মুছে ফেলা)", "02/12/2026", 100, 300, 20, 480]);
    const exp = reports.find((t) => t.title === "আয় ব্যয়")!;
    expect(exp.rows[1]![exp.headers.indexOf("অফের")]).toBe(20);
  });
});
