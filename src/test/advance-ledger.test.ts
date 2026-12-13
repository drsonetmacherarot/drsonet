import { describe, expect, it } from "vitest";
import { monthStart, splitLedger, type LedgerEntry } from "@/lib/advance-ledger";

const e = (id: string, field: string, name: string, amount: number): LedgerEntry => ({
  id,
  date: "2026-12-01",
  field,
  name,
  address: "",
  amount,
});

describe("অগ্রিম খাতা", () => {
  const rows = [
    e("1", "advance_paid", "করিম", 1000),
    e("2", "advance_collect", "করিম", 300),
    e("3", "advance_paid", "জব্বার মিয়া", 500.5),
  ];

  it("splits প্রদান and আদায় with totals and the balance", () => {
    const l = splitLedger(rows);
    expect(l.paid.map((r) => r.id)).toEqual(["1", "3"]);
    expect(l.collected.map((r) => r.id)).toEqual(["2"]);
    expect([l.paidTotal, l.collectedTotal, l.balance]).toEqual([1500.5, 300, 1200.5]);
  });

  it("filters by name ignoring extra spaces", () => {
    const l = splitLedger(rows, "  জব্বার   মিয়া ");
    expect(l.paid.map((r) => r.id)).toEqual(["3"]);
    expect(l.collected).toEqual([]);
  });

  it("starts the default range at the first of the month", () => {
    expect(monthStart("2026-12-13")).toBe("2026-12-01");
  });
});
