import { Check, Pencil } from "lucide-react";
import { Button } from "./ui/button";

/**
 * ম্যানাজার sections are view-only until "এডিট" is pressed, so nothing changes by a stray tap.
 * "সংরক্ষণ" leaves edit mode; a box being typed in saves on its blur first.
 */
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
