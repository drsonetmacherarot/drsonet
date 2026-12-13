import { afterEach, describe, expect, it, vi } from "vitest";
import { androidBridge, dataUriBase64, printPage } from "@/lib/android-bridge";

const w = window as unknown as { DrsonetAndroid?: unknown };

describe("android bridge", () => {
  afterEach(() => {
    delete w.DrsonetAndroid;
    vi.restoreAllMocks();
  });
  it("is absent in a normal browser, so printing uses window.print", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    expect(androidBridge()).toBeNull();
    printPage("x");
    expect(print).toHaveBeenCalledOnce();
  });
  it("ignores an incomplete bridge object", () => {
    w.DrsonetAndroid = { savePdf: () => {} };
    expect(androidBridge()).toBeNull();
  });
  it("prints through the app when the bridge is present", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const bridge = { savePdf: vi.fn(), printPdf: vi.fn(), printPage: vi.fn() };
    w.DrsonetAndroid = bridge;
    expect(androidBridge()).toBe(bridge);
    printPage("খতিয়ান");
    expect(bridge.printPage).toHaveBeenCalledWith("খতিয়ান");
    expect(print).not.toHaveBeenCalled();
  });
  it("strips the data URI prefix", () => {
    expect(dataUriBase64("data:application/pdf;filename=generated.pdf;base64,QUJD")).toBe("QUJD");
    expect(dataUriBase64("QUJD")).toBe("QUJD");
  });
});
