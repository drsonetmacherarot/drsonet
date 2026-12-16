import { createContext, useContext } from "react";
import { toast } from "sonner";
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

/** True inside a ম্যানাজার section that is not in edit mode. */
export const SectionLocked = createContext(false);

/**
 * Props for a box in a ম্যানাজার section: an empty box can always be filled in, but a box that
 * already holds a saved figure is read-only until "এডিট" is pressed.
 */
export function useLockedBox(hasValue: boolean) {
  const locked = useContext(SectionLocked) && hasValue;
  return locked
    ? {
        readOnly: true,
        title: "বদলাতে এডিট চাপুন",
        lockClass: " locked-value",
        onClick: () => toast.info('আগে লেখা টাকা বদলাতে উপরের "এডিট" চাপুন', { id: "locked-box" }),
      }
    : { lockClass: "" };
}
