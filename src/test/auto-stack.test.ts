import { describe, expect, it } from "vitest";
import { columnLabels, labelCells } from "@/lib/auto-stack";

const table = (html: string) => {
  const t = document.createElement("table");
  t.innerHTML = html;
  return t;
};

describe("auto-stack labels", () => {
  it("names each cell after its column, following colSpan and rowSpan", () => {
    const t = table(`
      <thead>
        <tr><th rowspan="2">অগ্রিম</th><th colspan="2">বিবিধ</th></tr>
        <tr><th>নাস্তা</th><th>তেল</th></tr>
      </thead>
      <tbody><tr><td>১০</td><td>—</td><td><input /></td></tr></tbody>
      <tfoot><tr><td colspan="2">মোট</td><td>৫</td></tr></tfoot>`);
    expect(columnLabels(t)).toEqual(["অগ্রিম", "নাস্তা", "তেল"]);
    labelCells(t);
    const cells = t.querySelectorAll("tbody td");
    expect([...cells].map((c) => c.getAttribute("data-label"))).toEqual([
      "অগ্রিম",
      "নাস্তা",
      "তেল",
    ]);
    // "—" with no control is hidden in card view; a box is not.
    expect(cells[1]!.hasAttribute("data-blank")).toBe(true);
    expect(cells[2]!.hasAttribute("data-blank")).toBe(false);
    expect(t.querySelector("tfoot td:last-child")!.getAttribute("data-label")).toBe("তেল");
  });
});
