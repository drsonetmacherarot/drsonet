import { z } from "zod";
export const normalizeDigits = (value: string) =>
  value.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
export function normalizePhone(value: string) {
  let phone = normalizeDigits(value).replace(/[\s-]/g, "");
  if (phone.startsWith("+880")) phone = "0" + phone.slice(4);
  else if (phone.startsWith("880")) phone = "0" + phone.slice(3);
  return phone;
}
export const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .pipe(z.string().regex(/^01[3-9]\d{8}$/, "সঠিক ১১ সংখ্যার মোবাইল নাম্বার দিন"));
export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, "পাসওয়ার্ড দিন").max(128),
});
export const accountSchema = z.object({
  name: z.string().trim().min(2, "নাম লিখুন").max(100),
  phone: phoneSchema,
  password: z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে").max(128),
  role: z.enum(["admin", "staff"]).default("staff"),
});
export const modules = [
  ["chalans", "চালান"],
  ["dues", "দাগ"],
  ["buyers", "খতিয়ান (দাগ)"],
  ["supplier-invoices", "সাপ্লাইয়ার"],
  ["suppliers", "সাপ্লাইয়ার খতিয়ান"],
  ["expenses", "আয় ব্যয়"],
  ["advances", "ম্যানাজার"],
] as const;
export const STAFF_MODULES = ["dues", "buyers", "chalans", "supplier-invoices", "suppliers"];
export function defaultPermissions(role: "admin" | "staff") {
  return modules.map(([module]) => ({
    module,
    can_view: role === "admin" || STAFF_MODULES.includes(module),
    can_create: role === "admin" || STAFF_MODULES.includes(module),
    can_edit: role === "admin" || STAFF_MODULES.includes(module),
    can_delete: role === "admin",
  }));
}
export const updateAccountSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(2, "নাম লিখুন").max(100),
  phone: phoneSchema,
  active: z.boolean(),
  role: z.enum(["admin", "staff"]),
  password: z.string().min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে").max(128).optional(),
  permissions: z
    .array(
      z.object({
        module: z
          .string()
          .refine((value) => modules.some(([id]) => id === value), "বিভাগ সঠিক নয়"),
        can_view: z.boolean(),
        can_create: z.boolean(),
        can_edit: z.boolean(),
        can_delete: z.boolean(),
      }),
    )
    .max(modules.length),
});
