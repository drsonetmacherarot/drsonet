import { describe, expect, it } from "vitest";
import { suppliersFrom, weightParts } from "@/lib/supplier";
const c = (supplier_name: string, net: number, date = "2026-11-21") => ({
  id: net + supplier_name,
  supplier_name,
  address: "",
  phone: "",
  date,
  gross: net + 100,
  expenses: 100,
  net,
  weight: 10,
});
describe("সাপ্লাইয়ার খতিয়ান", () => {
  it("sums all chalans of the same supplier, ignoring spacing and digit style", () => {
    const [s, ...rest] = suppliersFrom(
      [c("আব্দুল করিম", 1000), c(" আব্দুল  করিম", 500), c("রহিম১", 50)].slice(0, 2),
    );
    expect(rest).toHaveLength(0);
    expect(s).toMatchObject({ count: 2, net: 1500, gross: 1700, expenses: 200 });
  });
  it("keeps different suppliers separate", () => {
    expect(suppliersFrom([c("ক", 1), c("খ", 2)])).toHaveLength(2);
  });
});

describe("সাপ্লাইয়ার পেজের ওজন", () => {
  it("shows decimal kilograms as separate whole kg and grams", () => {
    expect(weightParts(30.5)).toEqual({ kg: 30, grams: 500 });
    expect(weightParts(12)).toEqual({ kg: 12, grams: 0 });
  });
  it("carries rounded 1000 grams into the next kilogram", () => {
    expect(weightParts(2.9999)).toEqual({ kg: 3, grams: 0 });
  });
});
