import { describe, expect, it } from "vitest";
import {
  ADVANCE_AFTER_FIELDS,
  ADVANCE_NAMED_FIELDS,
  ADVANCE_MISC_FIELDS,
  buildSupplierRows,
  isAdvanceField,
  isNamedAdvanceEntry,
  newBoxysField,
  newEntryField,
  supplierSheetTotals,
} from "@/lib/advance";

describe("বিক্রেতাদের হিসাব (advance supplier sheet)", () => {
  const chalans = [
    { supplier_name: "রহিম", gross: 5000, net: 4700 },
    { supplier_name: " রহিম ", gross: "1000", net: "900" },
    { supplier_name: "করিম", gross: 2000, net: 1800 },
  ];
  const entries = [
    { supplier: "রহিম", field: "advance_paid", amount: 1000 },
    { supplier: "রহিম", field: "boxys:mj4abc99", amount: 30 },
    { supplier: "রহিম", field: "boxys:mj4abc12", amount: 50 },
    { supplier: "রহিম", field: "boxys:mj4abc55", amount: 0 },
    { supplier: "রহিম", field: "breakfast", amount: 20 },
    { supplier: "রহিম", field: "grameen", amount: 5 },
    { supplier: "রহিম", field: "op", amount: 700 },
    { supplier: "রহিম", field: "gross", amount: 99999 },
    { supplier: "আলী", field: "advance_collect", amount: 300, party: "করিম" },
  ];
  const rows = buildSupplierRows(chalans, entries);
  const rahim = rows.find((r) => r.supplier === "রহিম")!;

  it("has the requested columns in order", () => {
    expect(ADVANCE_MISC_FIELDS.map(([, l]) => l)).toEqual([
      "বক্সিস",
      "নাস্তা",
      "সমিতি",
      "খাজনা",
      "ক্যাশব্যাক",
      "গ্রামীণ",
    ]);
    expect(ADVANCE_AFTER_FIELDS.map(([, l]) => l)).toEqual(["O/P", "A/V"]);
    expect(ADVANCE_NAMED_FIELDS.map(([, l]) => l)).toEqual(["অগ্রিম প্রদান", "অগ্রিম আদায়"]);
  });
  it("sums কাঁচা and পাকা দাম per supplier from that day's chalans", () => {
    expect(rahim).toMatchObject({ gross: 6000, net: 5600 });
    expect(rows.find((r) => r.supplier === "করিম")).toMatchObject({ gross: 2000, net: 1800 });
  });
  it("keeps repeated বক্সিস entries in the order added, hides zeroed ones, and totals বিবিধ", () => {
    expect(rahim.boxys.map((b) => b.amount)).toEqual([50, 30]);
    expect(rahim.miscTotal).toBe(105);
    expect(rahim.values).toMatchObject({ advance_paid: 1000, breakfast: 20, op: 700 });
  });
  it("ignores old hand-typed কাঁচা/পাকা values and keeps suppliers that only have typed entries", () => {
    expect(rahim.values["gross"]).toBeUndefined();
    expect(rows.find((r) => r.supplier === "আলী")).toMatchObject({
      gross: 0,
      net: 0,
      values: { advance_collect: 300 },
    });
  });
  it("totals every column", () => {
    const t = supplierSheetTotals(rows);
    expect(t).toMatchObject({ gross: 8000, net: 7400, misc: 105 });
    expect(t.fields).toMatchObject({
      advance_paid: 1000,
      boxys: 80,
      op: 700,
      advance_collect: 300,
    });
  });
  it("accepts only known fields and well-formed বক্সিস keys", () => {
    expect(isAdvanceField("cashback")).toBe(true);
    expect(isAdvanceField(newBoxysField(1797220000000, 0.5))).toBe(true);
    expect(isAdvanceField("boxys")).toBe(false);
    expect(isAdvanceField("gross")).toBe(false);
    expect(isAdvanceField("boxys:../x")).toBe(false);
  });
  it("new বক্সিস keys sort in the order they are created", () => {
    expect(newBoxysField(1000, 0.9) < newBoxysField(2000, 0)).toBe(true);
  });

  it("keeps the supplier name typed next to অগ্রিম আদায়", () => {
    const ali = rows.find((r) => r.supplier === "আলী")!;
    expect(ali.advances.advance_collect).toEqual([
      { field: "advance_collect", amount: 300, party: "করিম" },
    ]);
    expect(rahim.advances.advance_collect).toEqual([]);
  });

  it("adds each ইনপুট line separately and sums them with the old single entry", () => {
    const r = buildSupplierRows(
      [],
      [
        { supplier: "রহিম", field: "advance_paid", amount: 10000, party: "king" },
        { supplier: "রহিম", field: "advance_paid:00mj4abd00", amount: 500, party: "করিম" },
        { supplier: "রহিম", field: "advance_paid:00mj4abc00", amount: 200, party: "জব্বার" },
        { supplier: "রহিম", field: "advance_collect:00mj4abc00", amount: 50, party: null },
      ],
    )[0]!;
    expect(r.advances.advance_paid.map((l) => l.party)).toEqual(["king", "জব্বার", "করিম"]);
    expect(r.values["advance_paid"]).toBe(10700);
    // No name typed: the row's own supplier.
    expect(r.advances.advance_collect[0]!.party).toBe("রহিম");
    expect(supplierSheetTotals([r]).fields["advance_paid"]).toBe(10700);
  });

  it("accepts only well-formed ইনপুট keys", () => {
    expect(isAdvanceField(newEntryField("advance_paid"))).toBe(true);
    expect(isAdvanceField(newEntryField("advance_collect"))).toBe(true);
    expect(isAdvanceField("advance_paid:")).toBe(false);
    expect(isAdvanceField("advance_paid:X!")).toBe(false);
    expect(isAdvanceField(newEntryField("cash_today"))).toBe(false);
    expect(isNamedAdvanceEntry("advance_paid")).toBe(false);
  });
});

describe("আজকের নগদ removed from বিক্রেতাদের হিসাব", () => {
  it("no longer accepts the field", () => {
    expect(isAdvanceField("cash_today")).toBe(false);
  });
});
