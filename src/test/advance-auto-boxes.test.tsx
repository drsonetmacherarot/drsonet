// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", async (original) => ({
  ...(await original<object>()),
  useServerFn: () => () => Promise.resolve(),
}));

import { AdvanceDayClosing } from "@/components/advance-day-closing";
import { AdvanceSupplierSheet } from "@/components/advance-supplier-sheet";

const type = (box: HTMLElement, value: string) => {
  fireEvent.change(box, { target: { value } });
  fireEvent.blur(box);
};

describe("boxes fed from other pages", () => {
  it("পুর্বের জের আদায় shows দাগ জমা + typed and stores only the typed part", () => {
    const onSave = vi.fn();
    render(
      <AdvanceDayClosing
        entries={[{ field: "old_collect", amount: 200 }]}
        dagCollect={{ amount: 300.5, buyers: 1 }}
        onSave={onSave}
        cashAdditions={[]}
        cashAdditionsTotal={0}
        onAddCash={() => Promise.resolve()}
      />,
    );
    const box = screen.getByLabelText<HTMLInputElement>("পুর্বের জের আদায়");
    expect(box.value).toBe("500.5");
    expect(box.readOnly).toBe(true);
    fireEvent.click(screen.getByLabelText("পুরো দিনের হিসাব এডিট"));
    type(box, "১০০০.৫");
    expect(onSave).toHaveBeenLastCalledWith("old_collect", 700);
    expect(box.value).toBe("1000.5");
    type(box, "100");
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(box.value).toBe("1000.5");
  });

  it("অফেরতযোগ্য shows the দাগ amount in the box", () => {
    const onSave = vi.fn(() => Promise.resolve());
    render(
      <AdvanceSupplierSheet
        entries={[]}
        dagNonrefundable={{ amount: 8, buyers: 2 }}
        salaryTotal={500}
        onSave={onSave}
      />,
    );
    const box = screen.getByLabelText<HTMLInputElement>("অফেরতযোগ্য");
    expect(box.value).toBe("8");
    expect(screen.getByLabelText<HTMLInputElement>("বিবিধ বেতন").value).toBe("500");
    expect(screen.queryByText(/যোগ হয়/)).toBeNull();
    // Only shown: মোট বিবিধ is the বেতন alone.
    expect(screen.getByLabelText("মোট বিবিধ").textContent).toContain("৫০০");
    fireEvent.click(screen.getByLabelText("বিক্রেতাদের হিসাব এডিট"));
    type(box, "5");
    expect(onSave).not.toHaveBeenCalled();
    expect(box.value).toBe("8");
    type(box, "20");
    expect(onSave).toHaveBeenCalledWith("দৈনিক", "nonrefundable", 12);
  });
});
