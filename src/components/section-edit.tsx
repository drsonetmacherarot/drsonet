import { createContext, useContext, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Pencil } from "lucide-react";
import { Button } from "./ui/button";
import { logSectionEdit, type EditSection } from "@/lib/advance.functions";

/**
 * ম্যানাজার sections: an empty box can always be filled in, but a box that already holds a saved
 * figure is read-only until "এডিট" is pressed; "সংরক্ষণ" locks it again. Both presses are written
 * to the কার্যক্রম page (the box changes themselves are logged by the database).
 */
type SectionEditState = { locked: boolean; noteChange: () => void };

const SectionEdit = createContext<SectionEditState>({ locked: false, noteChange: () => {} });

/** Edit mode of one ম্যানাজার section; `period` is the date (or বেতন month) shown. */
export function useSectionEdit(section: EditSection, period: string) {
  const [editing, setEditing] = useState(false);
  const changes = useRef(0);
  const log = useServerFn(logSectionEdit);
  const write = (step: "edit" | "save") =>
    log({ data: { section, period, step, changes: changes.current } }).catch(() =>
      toast.error("কার্যক্রমে লেখা যায়নি"),
    );
  const onChange = (next: boolean) => {
    if (next === editing) return;
    if (next) {
      changes.current = 0;
      setEditing(true);
      void write("edit");
      return;
    }
    // The box being typed in saves on its blur before the section locks again.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setEditing(false);
    // Let that last save start (and be counted) before the সংরক্ষণ line is written.
    window.setTimeout(() => void write("save"), 0);
    toast.success(`${section} সংরক্ষণ হয়েছে`);
  };
  const state: SectionEditState = {
    locked: !editing,
    noteChange: () => {
      if (editing) changes.current += 1;
    },
  };
  return { editing, onChange, state };
}

export const SectionEditProvider = SectionEdit.Provider;

export function useSectionChange() {
  return useContext(SectionEdit).noteChange;
}

/** Props for a box of a ম্যানাজার section that holds a saved figure when `hasValue`. */
export function useLockedBox(hasValue: boolean) {
  const locked = useContext(SectionEdit).locked && hasValue;
  return locked
    ? {
        readOnly: true,
        title: "বদলাতে এডিট চাপুন",
        lockClass: " locked-value",
        onClick: () => toast.info('আগে লেখা ঘর বদলাতে উপরের "এডিট" চাপুন', { id: "locked-box" }),
      }
    : { lockClass: "" };
}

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
      onClick={() => onChange(!editing)}
    >
      {editing ? <Check /> : <Pencil />}
      {editing ? "সংরক্ষণ" : "এডিট"}
    </Button>
  );
}
