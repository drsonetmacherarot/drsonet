import { normalizeBuyerName } from "./dag";

export type NameOption = { name: string; note?: string | undefined };

const MAX_SHOWN = 60;

/**
 * Names matching what is typed: those starting with it first, then those containing it. When the box
 * already holds a full name (picked earlier), the other names follow too, so tapping a filled box
 * still offers every name to switch to.
 */
export function matchNames(options: NameOption[], typed: string) {
  const key = normalizeBuyerName(typed);
  if (!key) return options.slice(0, MAX_SHOWN);
  const starts: NameOption[] = [];
  const contains: NameOption[] = [];
  const rest: NameOption[] = [];
  let exact = false;
  for (const o of options) {
    const name = normalizeBuyerName(o.name);
    if (name === key) exact = true;
    else if (name.startsWith(key)) starts.push(o);
    else if (name.includes(key)) contains.push(o);
    else rest.push(o);
  }
  return [...starts, ...contains, ...(exact ? rest : [])].slice(0, MAX_SHOWN);
}
