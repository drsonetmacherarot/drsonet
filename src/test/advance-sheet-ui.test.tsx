import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AdvanceSupplierSheet } from "@/components/advance-supplier-sheet";

describe("বিক্রেতাদের হিসাব table", () => {
  it("shows chalan prices, lets বক্সিস be added repeatedly, and saves typed amounts", async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    render(
      <AdvanceSupplierSheet
        chalans={[{ supplier_name: "রহিম", gross: 5000, net: 4700 }]}
        entries={[{ supplier: "রহিম", field: "boxys:00mj4abc12", amount: 50 }]}
        onSave={onSave}
      />,
    );
    for (const h of ["অগ্রিম প্রদান", "বিবিধ", "গ্রামীণ", "আজকের নগদ", "A/V"])
      expect(screen.getAllByText(h).length).toBeGreaterThan(0);
    for (const h of ["বিক্রেতার নাম", "কাঁচা দাম", "পাকা দাম"])
      expect(screen.queryByText(h)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "রহিম বক্সিস যোগ করুন" }));
    fireEvent.click(screen.getByRole("button", { name: "রহিম বক্সিস যোগ করুন" }));
    const fresh = screen.getAllByLabelText("রহিম নতুন বক্সিস");
    expect(fresh).toHaveLength(2);
    fireEvent.change(fresh[0]!, { target: { value: "৪০" } });
    fireEvent.blur(fresh[0]!);
    expect(onSave).toHaveBeenCalledWith("রহিম", expect.stringMatching(/^boxys:/), 40);

    const paid = screen.getByLabelText("রহিম অগ্রিম প্রদান");
    fireEvent.change(paid, { target: { value: "1000" } });
    fireEvent.blur(paid);
    expect(onSave).toHaveBeenCalledWith("রহিম", "advance_paid", 1000);
    expect(screen.getByLabelText("রহিম বক্সিস 1")).toHaveValue("50");
  });
});
