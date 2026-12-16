import { describe, expect, it } from "vitest";
import { activeBuyerNames, buyerChalanEntries, buyerSchema } from "@/lib/buyer-schema";

describe("পাইকারের খতিয়ান", () => {
  it("shows no default cash-buyer suggestion when nobody has been added", () => {
    expect(activeBuyerNames([])).toEqual([]);
  });
  it("suggests only active manually added buyers", () => {
    expect(
      activeBuyerNames([
        { name: "রতন (ভবানীপুর)", active: true },
        { name: "পুরোনো পাইকার", active: false },
      ]),
    ).toEqual(["রতন (ভবানীপুর)"]);
  });
  it("accepts and trims manually entered buyer details", () => {
    expect(
      buyerSchema.parse({
        name: "  রতন (ভবানীপুর)  ",
        address: " ভবানীপুর ",
        phone: "০১৭০০০০০০০০",
      }),
    ).toEqual({ name: "রতন (ভবানীপুর)", address: "ভবানীপুর", phone: "০১৭০০০০০০০০" });
  });
  it("keeps similar buyer names in separate ledgers", () => {
    const entries = buyerChalanEntries("শাকিল", [
      {
        id: "chalan-1",
        number: 5401,
        date: "2026-12-06",
        supplier_name: "বিক্রেতা",
        items: [
          { buyer: "শাকিল", fish: "তে", kg: 2, fraction: 0, rate: 100 },
          { buyer: "শাকিল২", fish: "পা", kg: 3, fraction: 0, rate: 100 },
        ],
      },
    ]);
    expect(entries.map((entry) => entry.buyer)).toEqual(["শাকিল"]);
    expect(entries[0]?.total).toBe(200);
  });
});
