import { describe, expect, it } from "vitest";
import { createChalanPdf } from "@/lib/chalan-pdf";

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
