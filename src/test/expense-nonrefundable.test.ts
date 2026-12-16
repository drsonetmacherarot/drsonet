import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { expenseCells } from "@/lib/expenses";
import { loadExpenseRange } from "@/lib/expenses.functions";

/** A stand-in for the Supabase client: every table answers with its rows, ignoring filters. */
function fakeClient(tables: Record<string, object[]>) {
  const query = (rows: object[]) => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      gte: () => chain,
      lte: () => chain,
      order: () => chain,
      range: (from: number, to: number) =>
        Promise.resolve({ data: rows.slice(from, to + 1), error: null }),
    };
    return chain;
  };
  return {
    from: (table: string) => query(tables[table] ?? []),
  } as unknown as SupabaseClient<Database>;
}

describe("দাগ অফেরতযোগ্য in আয় ব্যয়", () => {
  it("adds the দাগ amounts to অফের alongside the ম্যানাজার অফেরতযোগ্য", async () => {
    const data = await loadExpenseRange(
      fakeClient({
        advance_entries: [{ date: "2026-12-14", field: "nonrefundable", amount: "100" }],
        buyer_nonrefundable: [
          { date: "2026-12-14", amount: "250" },
          { date: "2026-12-14", amount: "50" },
          { date: "2026-12-15", amount: "70" },
        ],
      }),
      "2026-12-01",
      "2026-12-31",
    );
    const { cell } = expenseCells(data, "2026-12");
    expect(cell("offer", "2026-12-14")).toBe(400);
    expect(cell("offer", "2026-12-15")).toBe(70);
    // অফের is an expense, so N.D.P drops by the same amount.
    expect(cell("ndp", "2026-12-14")).toBe(-400);
  });
});
