import { describe, expect, it } from "vitest";
import { OLD_SLOTS, oldSlots } from "@/lib/dag";

describe("দাগ পুরাতন ১…৬", () => {
  it("puts each unpaid date in its own column, oldest first", () => {
    const slots = oldSlots({ "2026-12-11": 300, "2026-12-05": 191.5, "2026-12-13": 500 });
    expect(slots).toHaveLength(OLD_SLOTS);
    expect(slots.slice(0, 3)).toEqual([
      { from: "2026-12-05", to: "2026-12-05", amount: 191.5 },
      { from: "2026-12-11", to: "2026-12-11", amount: 300 },
      { from: "2026-12-13", to: "2026-12-13", amount: 500 },
    ]);
    expect(slots.slice(3)).toEqual([null, null, null]);
  });
  it("adds the seventh and later dates into the sixth column", () => {
    const old = Object.fromEntries(
      Array.from({ length: 8 }, (_, i) => [`2026-12-0${i + 1}`, 10 * (i + 1)]),
    );
    const slots = oldSlots(old);
    expect(slots[4]).toEqual({ from: "2026-12-05", to: "2026-12-05", amount: 50 });
    expect(slots[5]).toEqual({ from: "2026-12-06", to: "2026-12-08", amount: 60 + 70 + 80 });
    const total = slots.reduce((s, x) => s + (x?.amount ?? 0), 0);
    expect(total).toBe(360);
  });
  it("is empty when nothing older is unpaid", () => {
    expect(oldSlots({ "2026-12-01": 0 })).toEqual(Array(OLD_SLOTS).fill(null));
  });
});
