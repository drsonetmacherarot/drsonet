import { describe, expect, it } from "vitest";
import {
  chalanCashSchema,
  cashWithCollections,
  sumCashAdditions,
  managerCashAdditionSchema,
} from "@/lib/chalan-cash";
import { computeDag } from "@/lib/dag";

describe("চালানের নগদ গ্রহণ", () => {
  const input = {
    id: "00000000-0000-4000-8000-000000000001",
    buyerId: "00000000-0000-4000-8000-000000000002",
  };
  it("adds buyer cash to manager cash in hand", () => {
    expect(cashWithCollections(184975, 5000)).toBe(189975);
  });
  it("buyer cash is জমা and reduces remaining dues", () => {
    const { rows } = computeDag(
      [input.buyerId],
      [{ buyer_id: input.buyerId, entry_date: "2026-12-13", charge: 4000, paid: 1000 }],
      "2026-12-13",
    );
    expect(rows[0]).toMatchObject({ paidToday: 1000, remaining: 3000 });
  });
  it("every new cash addition adds to the previous calculation without a fixed limit", () => {
    const additions = Array.from({ length: 20 }, () => ({ amount: 50 }));
    expect(sumCashAdditions(additions)).toBe(1000);
    expect(cashWithCollections(184975, sumCashAdditions([...additions, { amount: 250 }]))).toBe(
      186225,
    );
    expect(
      managerCashAdditionSchema.safeParse({ id: input.id, date: "2026-12-13", amount: 0 }).success,
    ).toBe(false);
  });
  it("validates cash on client and server", () => {
    expect(chalanCashSchema.safeParse({ ...input, amount: 5000 }).success).toBe(true);
    expect(chalanCashSchema.safeParse({ ...input, amount: -1 }).success).toBe(false);
    expect(chalanCashSchema.safeParse({ ...input, amount: Infinity }).success).toBe(false);
    expect(chalanCashSchema.safeParse({ ...input, amount: 100000001 }).success).toBe(false);
  });
});
