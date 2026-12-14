import { describe, expect, it } from "vitest";
import { maundParts, maundText } from "@/lib/chalan-schema";

describe("weight in maunds and kilograms", () => {
  it("splits the decimal part of a maund into kilograms", () => {
    expect(maundParts(192.5)).toEqual({ maund: 4, kg: 32.5 });
    expect(maundText(192.5)).toBe("৪ মণ ৩২.৫ কেজি");
  });
  it("shows whole maunds without kilograms", () => {
    expect(maundText(160)).toBe("৪ মণ");
    expect(maundText(0)).toBe("০ মণ");
  });
  it("keeps weights under one maund in kilograms", () => {
    expect(maundText(28.4)).toBe("০ মণ ২৮.৪ কেজি");
  });
  it("does not lose a maund to floating point", () => {
    expect(maundParts(0.1 * 3 * 400)).toEqual({ maund: 3, kg: 0 });
    expect(maundParts(450.7)).toEqual({ maund: 11, kg: 10.7 });
  });
});
