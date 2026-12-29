// Browser-only export; imported dynamically by the invoice actions.
import { jsPDF } from "jspdf";
import { toCanvas, toSvg } from "html-to-image";
import { androidBridge, dataUriBase64 } from "./android-bridge";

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
  await printPages([{ height: Math.ceil(canvas.height * CHALAN_PAGE.width / canvas.width), images: [{ src: canvas.toDataURL("image/jpeg", 0.92), height: 0 }] }]);
}

/** One paper page (pt): images stacked from the top, each `height` pt tall. */
type SheetPage = { height: number; images: Array<{ src: string; height: number }> };

async function printPages(pages: SheetPage[]) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.append(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) { frame.remove(); throw new Error("প্রিন্ট খোলা যায়নি"); }
  doc.open();
  // The spare 1pt keeps rounding from pushing out an empty extra page.
  const sizes = pages.map((page, i) => `@page p${i}{size:${CHALAN_PAGE.width}pt ${page.height + 1}pt;margin:0}`).join("");
  const body = pages.map((page, i) => `<div style="page:p${i};height:${page.height}pt;overflow:hidden">${page.images.map(() => '<img alt="">').join("")}</div>`).join("");
  doc.write(`<!doctype html><html><head><style>${sizes}html,body{margin:0;padding:0}img{display:block;width:100%;height:auto;break-inside:auto}</style></head><body>${body}</body></html>`);
  doc.close();
  const sources = pages.flatMap((page) => page.images);
  await Promise.all([...doc.querySelectorAll("img")].map((img, i) => {
    img.src = sources[i]!.src;
    return img.decode().catch(() => undefined);
  }));
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  win.addEventListener("afterprint", cleanup, { once: true });
  win.focus();
  win.print();
  setTimeout(() => frame.isConnected && frame.remove(), 120_000);
}

// PDF readers and printers stop at 14400pt, and some phones cannot draw a canvas above about 16
// million pixels, so a long statement is drawn in parts of at most this height.
const MAX_PAGE_HEIGHT = 14000;
const MAX_PART_HEIGHT = 3800;

/** Splits a height into parts of at most `max`, cutting below a table row wherever one fits. */
export function partHeights(total: number, rowEnds: number[], max: number) {
  const parts: number[] = [];
  for (let top = 0; top < total; ) {
    const limit = top + max;
    const end = limit >= total ? total : Math.max(0, ...rowEnds.filter((y) => y > top && y <= limit)) || limit;
    parts.push(end - top);
    top = end;
  }
  return parts;
}

/**
 * A buyer statement drawn off screen with the chalan's `.receipt` styles: the chalan's own page
 * width and font size, one page as tall as its content. Only an extremely long one gets more pages.
 */
async function statementPages(element: HTMLElement) {
  await document.fonts.ready;
  await Promise.all([...element.querySelectorAll("img")].map((img) => img.decode().catch(() => undefined)));
  const { width } = CHALAN_PAGE;
  const box = element.getBoundingClientRect();
  const rowEnds = [...element.querySelectorAll("tr")].map((tr) => Math.floor(tr.getBoundingClientRect().bottom - box.top));
  const total = Math.ceil(box.height);
  // Copying the element is the slow step, so it is done once and each part is drawn from the copy.
  const drawing = new Image();
  drawing.src = await toSvg(element, { cacheBust: false, backgroundColor: "#ffffff", width, height: total });
  await drawing.decode();
  const pages: SheetPage[] = [];
  let top = 0;
  for (const height of partHeights(total, rowEnds, MAX_PART_HEIGHT)) {
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("PDF তৈরি করা যায়নি");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(drawing, 0, -top * 2, width * 2, total * 2);
    let page = pages.at(-1);
    if (!page || page.height + height > MAX_PAGE_HEIGHT) pages.push((page = { height: 0, images: [] }));
    page.images.push({ src: canvas.toDataURL("image/jpeg", 0.92), height });
    page.height += height;
    top += height;
  }
  return pages;
}

function pagesPdf(pages: SheetPage[]) {
  const { width } = CHALAN_PAGE;
  const pdf = createChalanPdf(pages[0]?.height);
  pages.forEach((page, i) => {
    if (i > 0) pdf.addPage([width, page.height], page.height >= width ? "portrait" : "landscape");
    let top = 0;
    for (const image of page.images) {
      pdf.addImage(image.src, "JPEG", 0, top, width, image.height);
      top += image.height;
    }
  });
  return pdf;
}

export async function renderStatementPdf(element: HTMLElement) {
  return pagesPdf(await statementPages(element));
}

/** Prints a statement on the chalan's paper: natively in the Android app, else in a hidden frame. */
export async function printStatement(element: HTMLElement, jobName: string) {
  const pages = await statementPages(element);
  const app = androidBridge();
  if (app) app.printPdf(dataUriBase64(pagesPdf(pages).output("datauristring")), jobName);
  else await printPages(pages);
}
