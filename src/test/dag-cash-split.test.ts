import { describe, expect, it } from "vitest";
import { splitDagPayments } from "@/lib/chalan-cash";

describe("দাগ জমা → আজকের নগদ বিক্রি / পুর্বের জের আদায়", () => {
  it("pays for today's fish first, the rest is old dues", () => {
    const r = splitDagPayments(
      [
        { buyer_id: "a", charge: 1000 }, // took ৳1,000 of fish today
        { buyer_id: "b", charge: 500 },
      ],
      [
        { buyer_id: "a", amount: 600, chalan_id: null }, // part of today's fish
        { buyer_id: "b", amount: 200, chalan_id: "c1" }, // paid ৳200 on the chalan
        { buyer_id: "b", amount: 500, chalan_id: null }, // ৳300 for today, ৳200 old dues
        { buyer_id: "c", amount: 700, chalan_id: null }, // took no fish today
      ],
    );
    expect(r.dagCash).toEqual({ amount: 900, buyers: 2 });
    expect(r.dagCollect).toEqual({ amount: 900, buyers: 2 });
  });

  it("counts a full payment of today's fish as cash", () => {
    const r = splitDagPayments(
      [{ buyer_id: "a", charge: 1000 }],
      [{ buyer_id: "a", amount: 1000, chalan_id: null }],
    );
    expect(r.dagCash).toEqual({ amount: 1000, buyers: 1 });
    expect(r.dagCollect).toEqual({ amount: 0, buyers: 0 });
  });
});
