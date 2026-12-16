import { Check, Pencil } from "lucide-react";
import { Button } from "./ui/button";

/** বিক্রেতাদের হিসাব: "এডিট" shows the change / remove buttons of the added অগ্রিম lines. */
export function SectionEditButton({
  editing,
  onChange,
  section,
}: {
  editing: boolean;
  onChange: (editing: boolean) => void;
  section: string;
}) {
  return (
    <Button
      type="button"
      variant={editing ? "default" : "outline"}
      className="print-hidden"
      aria-label={`${section} ${editing ? "সংরক্ষণ" : "এডিট"}`}
      onClick={() => {
        if (editing && document.activeElement instanceof HTMLElement) document.activeElement.blur();
        onChange(!editing);
      }}
    >
      {editing ? <Check /> : <Pencil />}
      {editing ? "সংরক্ষণ" : "এডিট"}
    </Button>
  );
}
