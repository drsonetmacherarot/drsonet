// Bridge to the Android WebView app. Android WebView ignores window.print() and
// cannot download blob: links, so inside the app the page hands the work to
// native code through a JavaScript interface the app registers as `DrsonetAndroid`.
// In a normal browser the bridge is absent and the usual browser paths are used.

export type AndroidBridge = {
  /** Save a PDF (base64, no data: prefix) to the phone's Download folder. */
  savePdf(base64: string, fileName: string): void;
  /** Open Android's print dialog for a PDF (base64, no data: prefix). */
  printPdf(base64: string, jobName: string): void;
  /** Open Android's print dialog for the page currently shown in the WebView. */
  printPage(jobName: string): void;
};

export function androidBridge(): AndroidBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { DrsonetAndroid?: Partial<AndroidBridge> }).DrsonetAndroid;
  if (
    !bridge ||
    typeof bridge.savePdf !== "function" ||
    typeof bridge.printPdf !== "function" ||
    typeof bridge.printPage !== "function"
  )
    return null;
  return bridge as AndroidBridge;
}

/** Strip the `data:...;base64,` prefix from a data URI. */
export function dataUriBase64(dataUri: string) {
  const comma = dataUri.indexOf(",");
  return comma === -1 ? dataUri : dataUri.slice(comma + 1);
}

/** Print the current page: native print inside the Android app, browser print elsewhere. */
export function printPage(jobName = document.title) {
  const bridge = androidBridge();
  if (bridge) bridge.printPage(jobName);
  else window.print();
}
