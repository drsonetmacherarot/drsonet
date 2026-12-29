import { describe, expect, it } from "vitest";
import { createChalanPdf, partHeights } from "@/lib/chalan-pdf";

describe("chalan paper dimensions", () => {
  it("generates a 1036 × 1554 point PDF rather than A4", () => {
    const pdf = createChalanPdf();
    expect(pdf.internal.pageSize.getWidth()).toBe(1036);
    expect(pdf.internal.pageSize.getHeight()).toBe(1554);
    expect(pdf.output()).toContain("/MediaBox [0 0 1036. 1554.]");
  });
  it("keeps the width and lets height follow the content", () => {
    const pdf = createChalanPdf(2400);
    expect(pdf.internal.pageSize.getWidth()).toBe(1036);
    expect(pdf.internal.pageSize.getHeight()).toBe(2400);
  });
});

describe("long statements", () => {
  it("cuts below a row and never loses any height", () => {
    expect(partHeights(900, [100, 500], 1000)).toEqual([900]);
    expect(partHeights(2500, [300, 900, 1050, 1800, 2300], 1000)).toEqual([900, 900, 700]);
    expect(partHeights(2500, [], 1000)).toEqual([1000, 1000, 500]);
  });
});
