import { describe, expect, it } from "vitest";
import {
  applyPaymentToEntries,
  computeDag,
  nearBuyerNames,
  normalizeBuyerName,
  paymentsByBuyer,
  buyerHistory,
} from "@/lib/dag";

const e = (buyer_id: string, entry_date: string, charge: number, paid = 0) => ({
  buyer_id,
  entry_date,
  charge,
  paid,
});
describe("দাগ", () => {
  it("নতুন shows the exact line amount of the day", () => {
    const { rows } = computeDag(["p"], [e("p", "2026-11-21", 1130.5)], "2026-11-21");
    expect(rows[0]).toMatchObject({ fresh: 1130.5, total: 1130.5, remaining: 1130.5 });
  });
  it("previous day becomes পুরাতন and the day's জমা reduces অবশিষ্ট", () => {
    const { rows, columns } = computeDag(
      ["p"],
      [e("p", "2026-11-21", 1130.5), e("p", "2026-11-22", 0, 1000)],
      "2026-11-22",
    );
    expect(columns).toEqual(["2026-11-21"]);
    expect(rows[0]).toMatchObject({
      fresh: 0,
      old: { "2026-11-21": 1130.5 },
      total: 1130.5,
      paidToday: 1000,
      remaining: 130.5,
    });
  });
  it("a new inline জমা immediately reduces today's অবশিষ্ট", () => {
    const entries = applyPaymentToEntries([e("p", "2026-11-22", 1130.5)], "p", "2026-11-22", 1000);
    const { rows } = computeDag(["p"], entries, "2026-11-22");
    expect(rows[0]).toMatchObject({ paidToday: 1000, remaining: 130.5 });
  });
  it("earlier payments settle the oldest date first", () => {
    const { rows } = computeDag(
      ["b"],
      [e("b", "2026-11-20", 3000), e("b", "2026-11-21", 3658), e("b", "2026-11-22", 0, 4000)],
      "2026-11-23",
    );
    expect(rows[0]?.old).toEqual({ "2026-11-21": 2658 });
  });
  it("payments with no dues remain as credit", () => {
    const { rows } = computeDag(["b"], [e("b", "2026-11-21", 0, 500)], "2026-11-22");
    expect(rows[0]).toMatchObject({ credit: 500, total: -500 });
  });
  it("every old account of a buyer stays listed, none merged away", () => {
    const entries = Array.from({ length: 5 }, (_, i) =>
      e("b", `2026-11-${String(i + 1).padStart(2, "0")}`, 10),
    );
    const { columns, rows } = computeDag(["b"], entries, "2026-11-30");
    expect(Object.keys(rows[0]?.old ?? {})).toHaveLength(5);
    expect(columns).toHaveLength(5);
    expect(rows[0]?.oldSum).toBe(50);
  });
  it("ten old accounts still show all ten", () => {
    const entries = Array.from({ length: 10 }, (_, i) =>
      e("b", `2026-11-${String(i + 1).padStart(2, "0")}`, 10),
    );
    const { rows } = computeDag(["b"], entries, "2026-11-30");
    expect(Object.keys(rows[0]?.old ?? {})).toHaveLength(10);
    expect(rows[0]?.oldSum).toBe(100);
  });
  it("Bengali and English digits match the same buyer", () => {
    expect(normalizeBuyerName(" রতন১ ")).toBe(normalizeBuyerName("রতন1"));
  });
  it("suggests close names for a new name", () => {
    expect(nearBuyerNames("মিলাদ", ["মিল্লাদ", "হায়দার"])).toEqual(["মিল্লাদ"]);
    expect(nearBuyerNames("হায়দার", ["হায়দার"])).toBeNull();
  });
});

describe("জমা meant for one day's দাগ", () => {
  const entries = [
    { buyer_id: "b", entry_date: "2026-12-01", charge: 1000, paid: 0 },
    { buyer_id: "b", entry_date: "2026-12-02", charge: 500, paid: 0 },
    { buyer_id: "b", entry_date: "2026-12-03", charge: 0, paid: 700 },
  ];
  const aimed = [{ buyer_id: "b", date: "2026-12-03", for_date: "2026-12-02", amount: 300 }];
  it("settles its own day; the rest goes oldest first", () => {
    const { rows } = computeDag(["b"], entries, "2026-12-04", aimed);
    expect(rows[0]!.old).toEqual({ "2026-12-01": 600, "2026-12-02": 200 });
    expect(rows[0]!.remaining).toBe(800);
  });
  it("is shown against its day on the day it is paid", () => {
    const { rows } = computeDag(["b"], entries, "2026-12-03", aimed);
    expect(rows[0]!.old).toEqual({ "2026-12-01": 1000, "2026-12-02": 500 });
    expect(rows[0]!.paidOld).toEqual({ "2026-12-02": 300 });
    expect(rows[0]!.remaining).toBe(800);
  });
  it("moves anything over that day's due to the oldest day", () => {
    const { rows } = computeDag(["b"], entries, "2026-12-04", [{ ...aimed[0]!, amount: 700 }]);
    expect(rows[0]!.old).toEqual({ "2026-12-01": 800 });
  });
  it("leaves the total alone when that day's দাগ is gone", () => {
    const { rows } = computeDag(["b"], entries, "2026-12-04", [
      { ...aimed[0]!, for_date: "2026-11-30" },
    ]);
    expect(rows[0]!.remaining).toBe(800);
  });
});

describe("দিনের জমার তালিকা", () => {
  it("adds a buyer's payments into one row and totals the day", () => {
    const pay = (buyer_id: string, amount: number) => ({ buyer_id, buyer_name: buyer_id, amount });
    const { rows, total } = paymentsByBuyer([pay("b", 100.1), pay("a", 50), pay("b", 200.2)]);
    expect(rows.map((r) => [r.name, r.total, r.payments.length])).toEqual([
      ["b", 300.3, 2],
      ["a", 50, 1],
    ]);
    expect(total).toBe(350.3);
  });
});

describe("জমা ও বাকি", () => {
  const e = (buyer_id: string, entry_date: string, charge: number, paid: number) => ({
    buyer_id,
    entry_date,
    charge,
    paid,
  });
  const entries = [
    e("a", "2026-12-03", -5.5, 200),
    e("a", "2026-12-01", 1000, 0),
    e("b", "2026-12-01", 70, 0),
    e("a", "2026-12-02", 500.5, 300),
    e("a", "2026-12-04", 0, 0),
  ];
  it("shows each day's জমা and the বাকি after it", () => {
    const rows = buyerHistory(entries, "a");
    expect(rows.map((r) => [r.date, r.charge, r.paid, r.due])).toEqual([
      ["2026-12-01", 1000, 0, 1000],
      ["2026-12-02", 500.5, 300, 1200.5],
      ["2026-12-03", -5.5, 200, 995],
    ]);
  });
  it("ends at the same অবশিষ্ট as the দাগ row", () => {
    const row = computeDag(["a"], entries, "2026-12-04").rows[0]!;
    expect(buyerHistory(entries, "a").at(-1)!.due).toBe(row.remaining);
  });
});
