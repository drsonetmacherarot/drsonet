// Browser-only export; imported dynamically by the invoice actions.
import { jsPDF } from "jspdf";
import { toCanvas } from "html-to-image";

export const CHALAN_PAGE = { width: 1036, height: 1554, margin: 34 } as const;

export function createChalanPdf(height: number = CHALAN_PAGE.height) {
  return new jsPDF({ unit: "pt", format: [CHALAN_PAGE.width, height], orientation: height >= CHALAN_PAGE.width ? "portrait" : "landscape", compress: true });
}

// Receipt fills the page edge to edge, like the owner's sample chalan.
export async function renderReceiptPdf(receipt: HTMLElement) {
  await document.fonts.ready;
  await Promise.all([...receipt.querySelectorAll("img")].map((img) => img.decode().catch(() => undefined)));
  const canvas = await toCanvas(receipt, { pixelRatio: 2, cacheBust: false, backgroundColor: "#ffffff" });
  // Fixed width, height follows the content: one continuous page for the roll printer.
  const { width } = CHALAN_PAGE;
  const height = Math.ceil(canvas.height * width / canvas.width);
  const pdf = createChalanPdf(height);
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, width, height);
  return pdf;
}

export async function renderChalanPdf(sheet: HTMLElement) {
  await document.fonts.ready;
  const staging = document.createElement("div");
  staging.className = "invoice-export-stage";
  const copy = sheet.cloneNode(true) as HTMLElement;
  copy.classList.add("invoice-export");
  copy.querySelectorAll(".print-hidden, datalist, [role=alert]").forEach((node) => node.remove());
  // Form values are properties, not DOM attributes, so freeze the current values.
  const originals = sheet.querySelectorAll("input");
  copy.querySelectorAll("input").forEach((input, index) => {
    const text = document.createElement("span");
    text.textContent = originals[index]?.value ?? "";
    input.replaceWith(text);
  });
  staging.append(copy);
  document.body.append(staging);
  try {
    const canvas = await toCanvas(copy, { pixelRatio: 2, cacheBust: false });
    const pdf = createChalanPdf();
    const width = CHALAN_PAGE.width - CHALAN_PAGE.margin * 2;
    const availableHeight = CHALAN_PAGE.height - CHALAN_PAGE.margin * 2;
    const sliceHeight = Math.floor(availableHeight * canvas.width / width);
    for (let top = 0; top < canvas.height; top += sliceHeight) {
      if (top > 0) pdf.addPage();
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = Math.min(sliceHeight, canvas.height - top);
      const context = slice.getContext("2d");
      if (!context) throw new Error("PDF তৈরি করা যায়নি");
      context.drawImage(canvas, 0, top, canvas.width, slice.height, 0, 0, slice.width, slice.height);
      pdf.addImage(slice.toDataURL("image/png"), "PNG", CHALAN_PAGE.margin, CHALAN_PAGE.margin, width, slice.height * width / canvas.width);
    }
    return pdf;
  } finally {
    staging.remove();
  }
}
// Prints in a hidden same-page frame; new tabs with blob PDFs get blocked by Chrome and extensions.
export async function printReceipt(receipt: HTMLElement) {
  await document.fonts.ready;
  await Promise.all([...receipt.querySelectorAll("img")].map((img) => img.decode().catch(() => undefined)));
  const canvas = await toCanvas(receipt, { pixelRatio: 2, cacheBust: false, backgroundColor: "#ffffff" });
  const pageHeight = Math.ceil(canvas.height * CHALAN_PAGE.width / canvas.width);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.append(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) { frame.remove(); throw new Error("প্রিন্ট খোলা যায়নি"); }
  doc.open();
  doc.write(`<!doctype html><html><head><style>@page{size:${CHALAN_PAGE.width}pt ${pageHeight}pt;margin:0}html,body{margin:0;padding:0}img{display:block;width:100%;height:auto;break-inside:auto}</style></head><body><img alt=""></body></html>`);
  doc.close();
  const img = doc.querySelector("img")!;
  img.src = canvas.toDataURL("image/jpeg", 0.92);
  await img.decode().catch(() => undefined);
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  win.addEventListener("afterprint", cleanup, { once: true });
  win.focus();
  win.print();
  setTimeout(() => frame.isConnected && frame.remove(), 120_000);
}

/**
 * A plain A4 PDF of an element drawn off screen (e.g. the দাগ চালান-lines statement). Long content
 * runs onto more pages.
 */
export async function renderStatementPdf(element: HTMLElement) {
  await document.fonts.ready;
  const canvas = await toCanvas(element, {
    pixelRatio: 2,
    cacheBust: false,
    backgroundColor: "#ffffff",
  });
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });
  const margin = 28;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = pdf.internal.pageSize.getHeight() - margin * 2;
  const sliceHeight = Math.floor((pageHeight * canvas.width) / width);
  for (let top = 0; top < canvas.height; top += sliceHeight) {
    if (top > 0) pdf.addPage();
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = Math.min(sliceHeight, canvas.height - top);
    const context = slice.getContext("2d");
    if (!context) throw new Error("PDF তৈরি করা যায়নি");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, slice.width, slice.height);
    context.drawImage(canvas, 0, top, canvas.width, slice.height, 0, 0, slice.width, slice.height);
    pdf.addImage(
      slice.toDataURL("image/jpeg", 0.92),
      "JPEG",
      margin,
      margin,
      width,
      (slice.height * width) / canvas.width,
    );
  }
  return pdf;
}
