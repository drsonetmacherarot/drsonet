import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AdvanceSupplierSheet } from "@/components/advance-supplier-sheet";
import { ConfirmHost } from "@/components/confirm-dialog";

describe("বিক্রেতাদের হিসাব sheet", () => {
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
    // অগ্রিম প্রদান and অগ্রিম আদায় come first, then বিবিধ, top to bottom (no wide table).
    const heads = [...container.querySelectorAll("h3")].map((h) => h.textContent);
    expect(heads).toEqual(["অগ্রিম প্রদান", "অগ্রিম আদায়", "বিবিধ"]);
    expect(container.querySelector("table")).toBeNull();
    for (const h of ["পুর্বের জের আদায়", "আজকের নগদ", "O/P", "A/V"])
      expect(screen.queryByText(h)).toBeNull();
    // অগ্রিম প্রদান total includes every ইনপুট line.
    expect(screen.getByLabelText("অগ্রিম প্রদান মোট")).toHaveTextContent("১০,০০০");

    // Lines already added are listed under the boxes.
    expect(screen.getByLabelText("অগ্রিম প্রদান তালিকা")).toHaveTextContent("king");
    expect(screen.getByLabelText("অগ্রিম প্রদান তালিকা")).toHaveTextContent("৳১০,০০০");

    // Tapping a name box lists every supplier; অগ্রিম আদায় shows what each still owes.
    const opts = (label: string) => {
      fireEvent.focus(screen.getByLabelText(label));
      const list = screen.getAllByRole("option").map((o) => o.textContent);
      fireEvent.blur(screen.getByLabelText(label));
      return list;
    };
    expect(opts("অগ্রিম প্রদান সাপ্লাইয়ারের নাম")).toEqual(["করিম", "জব্বার"]);
    expect(opts("অগ্রিম আদায় সাপ্লাইয়ারের নাম")).toEqual(["করিমঅগ্রিম বাকি ৳৫০০", "জব্বার"]);
    // Picking a name fills the box.
    fireEvent.focus(screen.getByLabelText("অগ্রিম আদায় সাপ্লাইয়ারের নাম"));
    fireEvent.mouseDown(screen.getByRole("option", { name: "জব্বার" }));
    expect(screen.getByLabelText("অগ্রিম আদায় সাপ্লাইয়ারের নাম")).toHaveValue("জব্বার");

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
    render(
      <AdvanceSupplierSheet
        entries={[
          { supplier: "king", field: "breakfast", amount: 500 },
          { supplier: "Montu", field: "breakfast", amount: 50 },
        ]}
        onSave={vi.fn().mockResolvedValue({ ok: true })}
      />,
    );
    expect(screen.getAllByLabelText("নাস্তা")).toHaveLength(1);
    expect(screen.getByLabelText("নাস্তা")).toHaveValue("550");
  });

  it("shows the row on a day without chalans", () => {
    render(<AdvanceSupplierSheet entries={[]} onSave={vi.fn()} />);
    expect(screen.getByLabelText("গ্রামীণ")).toBeInTheDocument();
  });
});

describe("বিক্রেতাদের হিসাব অগ্রিম lines", () => {
  it("edits and removes an added line in edit mode", async () => {
    const onAddEntry = vi.fn().mockResolvedValue({ ok: true });
    const onRemoveEntry = vi.fn().mockResolvedValue({ ok: true });
    render(
      <>
        <ConfirmHost />
        <AdvanceSupplierSheet
          entries={[
            { supplier: "দৈনিক", field: "advance_paid:00mj4abc12", amount: 700, party: "করিম" },
          ]}
          onSave={vi.fn().mockResolvedValue({ ok: true })}
          onAddEntry={onAddEntry}
          onRemoveEntry={onRemoveEntry}
        />
      </>,
    );
    expect(screen.queryByRole("button", { name: "করিম অগ্রিম প্রদান এডিট" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "বিক্রেতাদের হিসাব এডিট" }));
    fireEvent.click(screen.getByRole("button", { name: "করিম অগ্রিম প্রদান এডিট" }));
    fireEvent.change(screen.getByLabelText("করিম অগ্রিম প্রদান টাকা"), {
      target: { value: "৯০০" },
    });
    fireEvent.click(screen.getByRole("button", { name: "সংরক্ষণ" }));
    expect(onAddEntry).toHaveBeenCalledWith("দৈনিক", "advance_paid:00mj4abc12", 900, "করিম");
    await waitFor(() => expect(screen.queryByLabelText("করিম অগ্রিম প্রদান টাকা")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "করিম অগ্রিম প্রদান মুছুন" }));
    // The page's own dialog asks first; বাতিল keeps the line.
    fireEvent.click(await screen.findByRole("button", { name: "না, বাতিল" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onRemoveEntry).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "করিম অগ্রিম প্রদান মুছুন" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("করিম ৳৭০০");
    fireEvent.click(screen.getByRole("button", { name: "হ্যাঁ, মুছুন" }));
    await waitFor(() =>
      expect(onRemoveEntry).toHaveBeenCalledWith("দৈনিক", "advance_paid:00mj4abc12"),
    );
  });

  it("locks a saved box until এডিট and unlocks it again after সংরক্ষণ", () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    render(
      <AdvanceSupplierSheet
        entries={[{ supplier: "দৈনিক", field: "grameen", amount: 300 }]}
        onSave={onSave}
      />,
    );
    expect(screen.getByLabelText("গ্রামীণ")).toHaveAttribute("readonly");
    // An empty box can be filled in without এডিট.
    expect(screen.getByLabelText("তেল")).not.toHaveAttribute("readonly");
    fireEvent.click(screen.getByRole("button", { name: "বিক্রেতাদের হিসাব এডিট" }));
    const box = screen.getByLabelText("গ্রামীণ");
    expect(box).not.toHaveAttribute("readonly");
    fireEvent.change(box, { target: { value: "350" } });
    fireEvent.click(screen.getByRole("button", { name: "বিক্রেতাদের হিসাব সংরক্ষণ" }));
    fireEvent.blur(box);
    expect(onSave).toHaveBeenCalledWith("দৈনিক", "grameen", 350);
  });
});
