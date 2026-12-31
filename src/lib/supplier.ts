import { normalizeBuyerName } from "./dag";

type Row = { id: string; supplier_name: string; address: string; phone: string; date: string; gross: number; expenses: number; net: number; weight: number };
export type SavedSupplier = { name: string; address: string; phone: string };
export const supplierKey = normalizeBuyerName;

/** Splits a chalan's decimal kilogram weight into whole kilograms and grams. */
export function weightParts(weight: number) {
  let kg = Math.floor(weight);
  let grams = Math.round((weight - kg) * 1000);
  if (grams === 1000) {
    kg += 1;
    grams = 0;
  }
  return { kg, grams };
}

/**
 * Groups saved chalans by supplier (বিক্রেতা) name. `saved` adds the suppliers kept without chalans;
 * a chalan's own address / phone wins over the kept one.
 */
export function suppliersFrom<T extends Row>(chalans: T[], saved: SavedSupplier[] = []) {
  const map = new Map<string, { key: string; name: string; address: string; phone: string; count: number; weight: number; gross: number; expenses: number; net: number; last: string }>();
  for (const s of saved) {
    const key = supplierKey(s.name);
    map.set(key, { key, name: s.name, address: s.address, phone: s.phone, count: 0, weight: 0, gross: 0, expenses: 0, net: 0, last: "" });
  }
  for (const c of chalans) {
    const key = supplierKey(c.supplier_name);
    const s = map.get(key) ?? { key, name: c.supplier_name.trim(), address: "", phone: "", count: 0, weight: 0, gross: 0, expenses: 0, net: 0, last: "" };
    s.count += 1;
    s.weight += Number(c.weight);
    s.gross += Number(c.gross);
    s.expenses += Number(c.expenses);
    s.net += Number(c.net);
    if (c.date >= s.last) {
      s.last = c.date;
      s.address = c.address || s.address;
      s.phone = c.phone || s.phone;
    }
    map.set(key, s);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "bn"));
}
