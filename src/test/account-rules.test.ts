import { describe, it, expect } from "vitest";
import {
  normalizePhone,
  phoneSchema,
  defaultPermissions,
  updateAccountSchema,
} from "@/lib/account-schema";
describe("Bangladeshi phone accounts", () => {
  it("accepts Bengali digits", () => expect(normalizePhone("০১৭১২৩৪৫৬৭৮")).toBe("01712345678"));
  it("normalizes +880 prefix", () => expect(normalizePhone("+8801712345678")).toBe("01712345678"));
  it("rejects phone numbers other than eleven digits", () =>
    expect(phoneSchema.safeParse("0171234567").success).toBe(false));
  it("accepts valid 11 digit mobile numbers", () =>
    expect(phoneSchema.parse("01712345678")).toBe("01712345678"));
});
describe("Default staff permissions", () => {
  it("never grants staff delete permissions", () =>
    expect(defaultPermissions("staff").some((p) => p.can_delete)).toBe(false));
  it("grants staff view, create and edit on exactly the five requested modules", () => {
    const allowed = defaultPermissions("staff").filter(
      (p) => p.can_view && p.can_create && p.can_edit,
    );
    expect(allowed.map((p) => p.module)).toEqual([
      "chalans",
      "dues",
      "buyers",
      "supplier-invoices",
      "suppliers",
    ]);
  });
  it("denies staff income, expense and advance access by default", () =>
    expect(
      defaultPermissions("staff")
        .filter((p) => ["expenses", "advances"].includes(p.module))
        .every((p) => !p.can_view && !p.can_create && !p.can_edit),
    ).toBe(true));
  it("grants owner all seven modules", () =>
    expect(
      defaultPermissions("admin").filter(
        (p) => p.can_view && p.can_create && p.can_edit && p.can_delete,
      ),
    ).toHaveLength(7));
});
describe("Editing login credentials", () => {
  it("normalizes the edited mobile and accepts a new password", () => {
    const parsed = updateAccountSchema.parse({
      id: "6052e877-339f-428a-96a6-d935a284001b",
      name: "Test Owner",
      phone: "০১৭১৯২০৪১২১",
      active: true,
      role: "admin",
      password: "Test1234",
      permissions: [],
    });
    expect(parsed.phone).toBe("01719204121");
    expect(parsed.password).toBe("Test1234");
  });
  it("rejects an invalid edited mobile", () =>
    expect(
      updateAccountSchema.safeParse({
        id: "6052e877-339f-428a-96a6-d935a284001b",
        name: "Test Owner",
        phone: "0171920412",
        active: true,
        role: "admin",
        permissions: [],
      }).success,
    ).toBe(false));
});
