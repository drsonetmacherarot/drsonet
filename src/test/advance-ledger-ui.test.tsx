import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LedgerTable } from "@/components/advance-ledger-table";

const rows = [
  { id: "a", date: "2026-12-01", field: "advance_paid", name: "king", address: "", amount: 10000 },
  {
    id: "b",
    date: "2026-12-02",
    field: "advance_paid",
    name: "করিম",
    address: "দিনাজপুর",
    amount: 500,
  },
];

describe("অগ্রিম খাতা এডিট", () => {
  it("edits a wrong line's name and amount", async () => {
    const onEdit = vi.fn().mockResolvedValue({ ok: true });
    render(
      <LedgerTable title="অগ্রিম প্রদান" rows={rows} total={10500} empty="" onEdit={onEdit} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "১ নং লেনদেন এডিট করুন" }));
    const amount = screen.getByLabelText("১ নং টাকার পরিমাণ");
    const name = screen.getByLabelText("১ নং নাম");
    expect(amount).toHaveValue("10000");
    expect(name).toHaveValue("king");

    fireEvent.change(amount, { target: { value: "১০০০" } });
    fireEvent.change(name, { target: { value: " রহিম  মিয়া " } });
    fireEvent.click(screen.getByRole("button", { name: "সংরক্ষণ" }));
    expect(onEdit).toHaveBeenCalledWith("a", 1000, "রহিম মিয়া");
    await waitFor(() => expect(screen.queryByLabelText("১ নং টাকার পরিমাণ")).toBeNull());
  });

  it("does not save an empty name or zero amount, and বাতিল leaves it unchanged", () => {
    const onEdit = vi.fn().mockResolvedValue({ ok: true });
    render(
      <LedgerTable title="অগ্রিম প্রদান" rows={rows} total={10500} empty="" onEdit={onEdit} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "২ নং লেনদেন এডিট করুন" }));
    fireEvent.change(screen.getByLabelText("২ নং টাকার পরিমাণ"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "সংরক্ষণ" }));
    fireEvent.change(screen.getByLabelText("২ নং টাকার পরিমাণ"), { target: { value: "700" } });
    fireEvent.change(screen.getByLabelText("২ নং নাম"), { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "সংরক্ষণ" }));
    expect(onEdit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "বাতিল" }));
    expect(screen.getByText("৳ ৫০০")).toBeInTheDocument();
  });
});
