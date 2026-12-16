import { describe, expect, it } from "vitest";
import { CASH_SALE_NOTE, splitDagPayments } from "@/lib/chalan-cash";

describe("দাগ জমা with নগদ বিক্রি ticked", () => {
  it("goes to আজকের নগদ বিক্রি; the rest is পুর্বের জের আদায়", () => {
    const r = splitDagPayments([
      { buyer_id: "a", amount: 1000, note: CASH_SALE_NOTE },
      { buyer_id: "b", amount: 500, note: "" },
      { buyer_id: "a", amount: 200, note: "" },
      { buyer_id: "c", amount: 300, note: ` ${CASH_SALE_NOTE} ` },
    ]);
    expect(r.dagCash).toEqual({ amount: 1300, buyers: 2 });
    expect(r.dagCollect).toEqual({ amount: 700, buyers: 2 });
  });
});
