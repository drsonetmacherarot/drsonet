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

  it("puts অগ্রিম প্রদান next to অগ্রিম আদায় with name boxes and suggestions", () => {
    const onSaveName = vi.fn().mockResolvedValue({ ok: true });
    const { container } = render(
      <AdvanceSupplierSheet
        chalans={[{ supplier_name: "রহিম", gross: 0, net: 0 }]}
        entries={[{ supplier: "রহিম", field: "advance_paid", amount: 500, party: "করিম" }]}
        names={[
          { name: "করিম", balance: 500 },
          { name: "জব্বার", balance: 0 },
        ]}
        onSave={vi.fn().mockResolvedValue({ ok: true })}
        onSaveName={onSaveName}
      />,
    );
    const heads = [...container.querySelectorAll("thead tr:first-child th")].map(
      (th) => th.textContent,
    );
    expect(heads.slice(0, 2)).toEqual(["অগ্রিম প্রদান", "অগ্রিম আদায়"]);
    expect(heads).not.toContain("পুর্বের জের আদায়");

    const paidName = screen.getByLabelText("রহিম অগ্রিম প্রদান সাপ্লাইয়ারের নাম");
    expect(paidName).toHaveValue("করিম");
    expect(paidName).toHaveAttribute("list", "advance-paid-names");
    const collectName = screen.getByLabelText("রহিম অগ্রিম আদায় সাপ্লাইয়ারের নাম");
    expect(collectName).toHaveAttribute("list", "advance-collect-names");
    // Every supplier is suggested for অগ্রিম প্রদান; only those still owing for অগ্রিম আদায়.
    const opts = (id: string) =>
      [...container.querySelectorAll(`#${id} option`)].map((o) => o.getAttribute("value"));
    expect(opts("advance-paid-names")).toEqual(["করিম", "জব্বার"]);
    expect(opts("advance-collect-names")).toEqual(["করিম"]);

    fireEvent.change(collectName, { target: { value: "  করিম " } });
    fireEvent.blur(collectName);
    expect(onSaveName).toHaveBeenCalledWith("রহিম", "advance_collect", "করিম");
  });
});
