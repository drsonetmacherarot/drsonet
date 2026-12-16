import { describe, expect, it } from "vitest";
import { applyPaymentToEntries, computeDag, nearBuyerNames, normalizeBuyerName } from "@/lib/dag";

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
