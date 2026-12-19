import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { matchNames, type NameOption } from "@/lib/name-match";

export type { NameOption };

/**
 * Name box with its own suggestion list: it opens every time the box is tapped or typed in and
 * narrows as you type. Used instead of <datalist>, which Chrome often stops showing after one pick
 * (and phones / the Android app show unreliably). The list is drawn over the page (portal, fixed
 * position) so a scrolling table cannot cut it off.
 */
export function NameSuggestInput({
  label,
  value,
  options,
  onChange,
  onPick,
  onKeyDown,
  placeholder,
  className = "simple-input w-full px-2 py-1",
  disabled = false,
  required = false,
  maxLength,
}: {
  label: string;
  value: string;
  options: NameOption[];
  onChange: (value: string) => void;
  /** Called after a name is picked from the list (onChange has run too). */
  onPick?: (name: string) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  maxLength?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [box, setBox] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const shown = open && !disabled ? matchNames(options, value) : [];
  const visible = shown.length > 0 && box !== null;

  const place = () => {
    const r = input.current?.getBoundingClientRect();
    if (!r) return;
    // The phone keyboard shrinks the visible area: measure that, and open upwards when the box sits
    // too low for the list to fit below it.
    const view = window.visualViewport?.height ?? window.innerHeight;
    const below = view - r.bottom - 8;
    const above = r.top - 8;
    const width = Math.max(r.width, 180);
    const left = Math.max(4, Math.min(r.left, window.innerWidth - width - 4));
    if (below >= 160 || below >= above)
      setBox({ top: r.bottom + 4, left, width, maxHeight: Math.min(240, below) });
    else
      setBox({
        bottom: window.innerHeight - r.top + 4,
        left,
        width,
        maxHeight: Math.min(240, above),
      });
  };
  useLayoutEffect(() => {
    if (open) place();
  }, [open, value]);
  useEffect(() => {
    if (!open) return;
    const update = () => place();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
    };
  }, [open]);
  useEffect(() => setActive(-1), [value]);

  const pick = (name: string) => {
    onChange(name);
    onPick?.(name);
    setOpen(false);
  };

  return (
    <>
      <input
        ref={input}
        aria-label={label}
        autoComplete="off"
        role="combobox"
        aria-expanded={visible}
        aria-controls={visible ? listId : undefined}
        aria-autocomplete="list"
        className={className}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        required={required}
        maxLength={maxLength}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (visible && e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, shown.length - 1));
            return;
          }
          if (visible && e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
            return;
          }
          if (visible && e.key === "Enter" && active >= 0 && shown[active]) {
            e.preventDefault();
            pick(shown[active].name);
            return;
          }
          if (e.key === "Escape" || e.key === "Enter" || e.key === "Tab") setOpen(false);
          onKeyDown?.(e);
        }}
      />
      {visible &&
        createPortal(
          <ul
            id={listId}
            role="listbox"
            style={{
              position: "fixed",
              top: box.top,
              bottom: box.bottom,
              left: box.left,
              width: box.width,
              maxHeight: box.maxHeight,
            }}
            className="z-[100] overflow-y-auto rounded-md border border-border bg-popover text-sm text-popover-foreground shadow-lg"
          >
            {shown.map((o, i) => (
              <li
                key={o.name}
                role="option"
                aria-selected={i === active}
                className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 hover:bg-secondary ${i === active ? "bg-secondary" : ""}`}
                // mousedown, not click: the box's blur would close the list before a click lands.
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(o.name);
                }}
              >
                <span className="truncate">{o.name}</span>
                {o.note && (
                  <span className="whitespace-nowrap text-xs text-muted-foreground">{o.note}</span>
                )}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
