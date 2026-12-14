import { describe, expect, it } from "vitest";
import { computeDag } from "@/lib/dag";

// dag_entries returns অফেরতযোগ্য as a negative charge on its date.
describe("অফেরতযোগ্য reduces the buyer's dues", () => {
  it("comes off today's নতুন and অবশিষ্ট", () => {
    const { rows } = computeDag(
      ["b"],
      [{ buyer_id: "b", entry_date: "2026-12-14", charge: 1000 - 150, paid: 200 }],
      "2026-12-14",
    );
    expect(rows[0]).toMatchObject({ fresh: 850, remaining: 650 });
  });

  it("carries into later পুরাতন", () => {
    const { rows } = computeDag(
      ["b"],
      [{ buyer_id: "b", entry_date: "2026-12-13", charge: 850, paid: 0 }],
      "2026-12-14",
    );
    expect(rows[0]).toMatchObject({ oldSum: 850, remaining: 850 });
  });

  it("settles older dues when it is larger than that day's sales", () => {
    const { rows } = computeDag(
      ["b"],
      [
        { buyer_id: "b", entry_date: "2026-12-12", charge: 500, paid: 0 },
        { buyer_id: "b", entry_date: "2026-12-13", charge: -200, paid: 0 },
      ],
      "2026-12-14",
    );
    expect(rows[0]).toMatchObject({ old: { "2026-12-12": 300 }, remaining: 300 });
  });
});
