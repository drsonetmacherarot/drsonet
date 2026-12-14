import { describe, expect, it } from "vitest";
import { fieldLabel, itemsText, sameToken, SHEET_TABLES, sheetRow } from "@/lib/sheet-sync";
import { handleSheetSync } from "@/lib/sheet-sync.server";

describe("Google Sheet copy", () => {
  it("labels fields and chalan lines in Bengali", () => {
    expect(fieldLabel("advance_paid:abc123")).toBe("অগ্রিম প্রদান");
    expect(fieldLabel("boxys:00mj4abc12")).toBe("বক্সিস");
    expect(fieldLabel("opening_cash")).toBe("আজকের হাতে ক্যাস");
    expect(fieldLabel("van")).toBe("ভ্যান");
    expect(itemsText([{ fish: "রুই", buyer: "করিম", kg: 41, fraction: 0.5, rate: 320 }])).toBe(
      "রুই — করিম: 41.5 কেজি × 320",
    );
  });

  it("builds a payment row with the buyer's name and the key first", () => {
    const def = SHEET_TABLES.find((t) => t.table === "buyer_payments")!;
    const row = sheetRow(
      def,
      { id: "p1", date: "2026-12-20", buyer_id: "b1", amount: "250", note: null },
      { buyers: new Map([["b1", "করিম"]]), staff: new Map() },
    );
    expect(row.slice(0, 5)).toEqual(["p1", "2026-12-20", "করিম", 250, ""]);
  });

  it("compares tokens exactly", () => {
    expect(sameToken("abc", "abc")).toBe(true);
    expect(sameToken("abd", "abc")).toBe(false);
    expect(sameToken("", "")).toBe(false);
  });

  it("refuses requests without the right token, and when no token is set", async () => {
    const req = (auth?: string) =>
      new Request("https://x/api/sheet-sync", {
        method: "POST",
        headers: auth ? { authorization: auth } : {},
        body: "{}",
      });
    expect((await handleSheetSync(req("Bearer nope"), undefined, "secret-token")).status).toBe(401);
    expect((await handleSheetSync(req(), undefined, "secret-token")).status).toBe(401);
    expect((await handleSheetSync(req("Bearer secret-token"), undefined, "")).status).toBe(503);
  });
});
