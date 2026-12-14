/**
 * Tables that do not fit their box are shown as one card per row (top to bottom, no sideways
 * scrolling). Each cell gets its column name in data-label so the card can show "label: value".
 * Opt out with data-no-stack (e.g. the আয় ব্যয় and বেতন grids, which scroll along their dates).
 */
const SELECTOR = "table.data-table, table.invoice-table, table[data-stack]";

/** Column headings by column index, honouring colSpan/rowSpan; the lowest header row wins. */
export function columnLabels(table: HTMLTableElement): string[] {
  const grid: string[][] = [];
  const rows = table.tHead ? [...table.tHead.rows] : [];
  rows.forEach((row, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const cell of [...row.cells]) {
      while (grid[r]![c] !== undefined) c++;
      const text = (cell.textContent ?? "").replace(/\s+/g, " ").trim();
      for (let dr = 0; dr < cell.rowSpan; dr++)
        for (let dc = 0; dc < cell.colSpan; dc++) {
          grid[r + dr] ??= [];
          grid[r + dr]![c + dc] = text;
        }
      c += cell.colSpan;
    }
  });
  const width = Math.max(0, ...grid.map((g) => g.length));
  return Array.from({ length: width }, (_, i) => {
    for (let r = grid.length - 1; r >= 0; r--) if (grid[r]![i]) return grid[r]![i]!;
    return "";
  });
}

export function labelCells(table: HTMLTableElement) {
  const labels = columnLabels(table);
  for (const section of [...table.tBodies, table.tFoot].filter(
    Boolean,
  ) as HTMLTableSectionElement[])
    for (const row of [...section.rows]) {
      let c = 0;
      for (const cell of [...row.cells]) {
        const label = labels[c] ?? "";
        if (cell.getAttribute("data-label") !== label) cell.setAttribute("data-label", label);
        const text = (cell.textContent ?? "").trim();
        const blank =
          !cell.querySelector("input,button,select,textarea,a") && (text === "" || text === "—");
        cell.toggleAttribute("data-blank", blank);
        c += cell.colSpan;
      }
    }
}

const natural = new WeakMap<HTMLTableElement, number>();
const boxWidth = new WeakMap<HTMLTableElement, number>();

function fit(table: HTMLTableElement, force = false) {
  const box = table.parentElement;
  if (!box) return;
  const width = box.clientWidth;
  if (!width) return;
  if (!force && boxWidth.get(table) === width && natural.has(table)) return;
  boxWidth.set(table, width);
  if (table.classList.contains("stacked")) {
    // Measure the table's real width; keep the page where it is while it is briefly unstacked.
    const y = window.scrollY;
    table.classList.remove("stacked");
    natural.set(table, table.scrollWidth);
    table.classList.add("stacked");
    if (window.scrollY !== y) window.scrollTo({ top: y });
  } else {
    natural.set(table, table.scrollWidth);
  }
  const stack = (natural.get(table) ?? 0) > width + 1;
  table.classList.toggle("stacked", stack);
  box.classList.toggle("stack-box", stack);
}

/** Watches the page for tables; returns a cleanup function. */
export function installAutoStack(root: HTMLElement = document.body) {
  let frame = 0;
  const sizes = new ResizeObserver((entries) => {
    for (const e of entries) {
      const table = (e.target as HTMLElement).querySelector<HTMLTableElement>(":scope > table");
      if (table && table.matches(SELECTOR) && !table.hasAttribute("data-no-stack")) fit(table);
    }
  });
  const seen = new WeakSet<Element>();
  const scan = () => {
    frame = 0;
    for (const table of root.querySelectorAll<HTMLTableElement>(SELECTOR)) {
      if (table.hasAttribute("data-no-stack")) continue;
      labelCells(table);
      if (!seen.has(table)) {
        seen.add(table);
        if (table.parentElement) sizes.observe(table.parentElement);
        fit(table, true);
      }
    }
  };
  const mutations = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(scan);
  });
  mutations.observe(root, { childList: true, subtree: true, characterData: true });
  scan();
  return () => {
    if (frame) cancelAnimationFrame(frame);
    mutations.disconnect();
    sizes.disconnect();
  };
}
