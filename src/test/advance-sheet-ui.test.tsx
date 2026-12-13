import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AdvanceSupplierSheet } from "@/components/advance-supplier-sheet";

describe("বিক্রেতাদের হিসাব table", () => {
  it("lets বক্সিস be added repeatedly and saves typed amounts", async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    render(
      <AdvanceSupplierSheet
        entries={[{ supplier: "রহিম", field: "boxys:00mj4abc12", amount: 50 }]}
        onSave={onSave}
      />,
    );
    for (const h of ["অগ্রিম প্রদান", "বিবিধ", "গ্রামীণ"])
      expect(screen.getAllByText(h).length).toBeGreaterThan(0);
    for (const h of ["বিক্রেতার নাম", "কাঁচা দাম", "পাকা দাম"])
      expect(screen.queryByText(h)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "বক্সিস যোগ করুন" }));
    fireEvent.click(screen.getByRole("button", { name: "বক্সিস যোগ করুন" }));
    const fresh = screen.getAllByLabelText("নতুন বক্সিস");
    expect(fresh).toHaveLength(2);
    fireEvent.change(fresh[0]!, { target: { value: "৪০" } });
    fireEvent.blur(fresh[0]!);
    expect(onSave).toHaveBeenCalledWith("দৈনিক", expect.stringMatching(/^boxys:/), 40);

    const cash = screen.getByLabelText("গ্রামীণ");
    fireEvent.change(cash, { target: { value: "1000" } });
    fireEvent.blur(cash);
    expect(onSave).toHaveBeenCalledWith("দৈনিক", "grameen", 1000);
    expect(screen.getByLabelText("বক্সিস 1")).toHaveValue("50");
  });

  it("puts অগ্রিম প্রদান next to অগ্রিম আদায় and adds a line with the ইনপুট button", async () => {
    const onAddEntry = vi.fn().mockResolvedValue({ ok: true });
    const { container } = render(
      <AdvanceSupplierSheet
        entries={[{ supplier: "রহিম", field: "advance_paid", amount: 10000, party: "king" }]}
        names={[
          { name: "করিম", balance: 500 },
          { name: "জব্বার", balance: 0 },
        ]}
        onSave={vi.fn().mockResolvedValue({ ok: true })}
        onAddEntry={onAddEntry}
      />,
    );
    const heads = [...container.querySelectorAll("thead tr:first-child th")].map(
      (th) => th.textContent,
    );
    expect(heads.slice(0, 2)).toEqual(["অগ্রিম প্রদান", "অগ্রিম আদায়"]);
    expect(heads).not.toContain("পুর্বের জের আদায়");
    for (const h of ["আজকের নগদ", "O/P", "A/V"]) expect(heads).not.toContain(h);
    // One row for the day plus the মোট row; অগ্রিম প্রদান total includes every ইনপুট line.
    const body = container.querySelectorAll("tbody tr");
    expect(body).toHaveLength(2);
    expect(body[1]!.textContent).toContain("মোট");
    expect(body[1]!.querySelector("td")!.textContent).toContain("১০,০০০");

    // Lines already added are listed under the boxes.
    expect(screen.getByLabelText("অগ্রিম প্রদান তালিকা")).toHaveTextContent("king");
    expect(screen.getByLabelText("অগ্রিম প্রদান তালিকা")).toHaveTextContent("৳১০,০০০");

    const opts = (id: string) =>
      [...container.querySelectorAll(`#${id} option`)].map((o) => o.getAttribute("value"));
    expect(opts("advance-paid-names")).toEqual(["করিম", "জব্বার"]);
    expect(opts("advance-collect-names")).toEqual(["করিম"]);
    expect(screen.getByLabelText("অগ্রিম আদায় সাপ্লাইয়ারের নাম")).toHaveAttribute(
      "list",
      "advance-collect-names",
    );

    const amount = screen.getByLabelText("অগ্রিম প্রদান");
    const name = screen.getByLabelText("অগ্রিম প্রদান সাপ্লাইয়ারের নাম");
    const button = screen.getByRole("button", { name: "অগ্রিম প্রদান ইনপুট" });

    // Nothing is saved without a name.
    fireEvent.change(amount, { target: { value: "৫০০" } });
    fireEvent.click(button);
    expect(onAddEntry).not.toHaveBeenCalled();

    fireEvent.change(name, { target: { value: "  করিম " } });
    fireEvent.click(button);
    expect(onAddEntry).toHaveBeenCalledWith(
      "দৈনিক",
      expect.stringMatching(/^advance_paid:[a-z0-9]{11}$/),
      500,
      "করিম",
    );
    // Boxes clear for the next entry.
    await waitFor(() => expect(amount).toHaveValue(""));
    expect(name).toHaveValue("");
  });
});

describe("বিক্রেতাদের হিসাব: one row per day", () => {
  it("shows a single row even with entries from several suppliers", () => {
    const { container } = render(
      <AdvanceSupplierSheet
        entries={[
          { supplier: "king", field: "breakfast", amount: 500 },
          { supplier: "Montu", field: "breakfast", amount: 50 },
        ]}
        onSave={vi.fn().mockResolvedValue({ ok: true })}
      />,
    );
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(screen.getByLabelText("নাস্তা")).toHaveValue("550");
  });

  it("shows the row on a day without chalans", () => {
    render(<AdvanceSupplierSheet entries={[]} onSave={vi.fn()} />);
    expect(screen.getByLabelText("গ্রামীণ")).toBeInTheDocument();
  });
});
