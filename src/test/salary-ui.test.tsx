import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SalaryTable } from "@/components/salary-sheet";

const data = {
  staff: [{ slot: 1, name: "করিম" }],
  entries: [{ date: "2026-02-01", slot: 1, amount: 500 }],
  attendance: [{ date: "2026-02-01", present: 18, note: "রহিম ছুটি" }],
};

describe("বেতন table", () => {
  it("shows employees down and dates across, and saves edits", () => {
    const onName = vi.fn().mockResolvedValue({});
    const onAmount = vi.fn().mockResolvedValue({});
    const onAttendance = vi.fn().mockResolvedValue({});
    const { container } = render(
      <SalaryTable
        month="2026-02"
        data={data}
        onName={onName}
        onAmount={onAmount}
        onAttendance={onAttendance}
      />,
    );
    // Dates run across (February 2026: 28 days), employees down the side.
    const head = container.querySelectorAll("thead th");
    expect(head).toHaveLength(30);
    expect(head[0]!.textContent).toBe("কর্মচারী / তারিখ");
    expect(head[29]!.textContent).toBe("মোট");
    // উপস্থিত সংখ্যা, নোট, 22 employees and দিনের মোট.
    const rows = container.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(25);
    expect(rows[0]!.textContent).toContain("উপস্থিত সংখ্যা");
    expect(rows[24]!.textContent).toContain("দিনের মোট");
    expect(rows[24]!.lastElementChild!.textContent).toBe("৫০০");

    const name = screen.getByLabelText("কর্মচারী 1 এর নাম");
    expect(name).toHaveValue("করিম");
    const name2 = screen.getByLabelText("কর্মচারী 2 এর নাম");
    fireEvent.change(name2, { target: { value: "জব্বার" } });
    fireEvent.blur(name2);
    expect(onName).toHaveBeenCalledWith(2, "জব্বার");

    expect(screen.getByLabelText("2026-02-01 করিম বেতন")).toHaveValue("500");
    const pay = screen.getByLabelText("2026-02-03 কর্মচারী ২ বেতন");
    fireEvent.change(pay, { target: { value: "৩৫০" } });
    fireEvent.blur(pay);
    expect(onAmount).toHaveBeenCalledWith("2026-02-03", 2, 350);

    expect(screen.getByLabelText("2026-02-01 উপস্থিত সংখ্যা")).toHaveValue("18");
    expect(screen.getByLabelText("2026-02-01 অ্যাটেনডেন্স নোট")).toHaveValue("রহিম ছুটি");
    const count = screen.getByLabelText("2026-02-02 উপস্থিত সংখ্যা");
    fireEvent.change(count, { target: { value: "২০" } });
    fireEvent.blur(count);
    expect(onAttendance).toHaveBeenCalledWith("2026-02-02", { present: 20 });
    const note = screen.getByLabelText("2026-02-01 অ্যাটেনডেন্স নোট");
    fireEvent.change(note, { target: { value: "সবাই উপস্থিত" } });
    fireEvent.blur(note);
    expect(onAttendance).toHaveBeenCalledWith("2026-02-01", { note: "সবাই উপস্থিত" });
  });
});
