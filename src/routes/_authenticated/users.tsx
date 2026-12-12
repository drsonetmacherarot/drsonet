import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Pencil, UsersRound, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Workspace, useAccess } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { addUser, listUsers, updateUser } from "@/lib/accounts.functions";
import { accountSchema, modules, updateAccountSchema } from "@/lib/account-schema";
export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({
    meta: [
      { title: "ব্যবহারকারী | ডাঃ সনেট মাছের আড়ৎ" },
      { name: "description", content: "কর্মচারীর অ্যাকাউন্ট ও অনুমতি ব্যবস্থাপনা।" },
      { property: "og:title", content: "ব্যবহারকারী ব্যবস্থাপনা" },
      { property: "og:description", content: "মালিক ও কর্মচারীর নিরাপদ অ্যাকাউন্ট।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: Users,
});
type User = Awaited<ReturnType<typeof listUsers>>[number];
function Users() {
  const { data: access } = useAccess();
  const fetch = useServerFn(listUsers);
  const create = useServerFn(addUser);
  const update = useServerFn(updateUser);
  const cache = useQueryClient();
  const {
    data: users,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["users"],
    queryFn: () => fetch(),
    enabled: !!access?.isAdmin,
    retry: false,
  });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "staff">("staff");
  const [active, setActive] = useState(true);
  const [permissions, setPermissions] = useState<User["permissions"]>([]);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  function start(user: User | null) {
    setEditing(user);
    setName(user?.name ?? "");
    setPhone(user?.phone ?? "");
    setPassword("");
    setRole(user?.role ?? "staff");
    setActive(user?.active ?? true);
    setPermissions(user?.permissions ?? []);
    setFormError("");
    setOpen(true);
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    setBusy(true);
    try {
      if (editing) {
        const parsed = updateAccountSchema.safeParse({
          id: editing.id,
          name,
          phone,
          active,
          role,
          permissions,
          ...(password ? { password } : {}),
        });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়");
        await update({ data: parsed.data });
      } else {
        const parsed = accountSchema.safeParse({ name, phone, password, role });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়");
        await create({ data: parsed.data });
      }
      setOpen(false);
      await cache.invalidateQueries({ queryKey: ["users"] });
      await cache.invalidateQueries({ queryKey: ["access"] });
      toast.success("ব্যবহারকারী সংরক্ষিত হয়েছে");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "সংরক্ষণ করা যায়নি");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Workspace title="ব্যবহারকারী ব্যবস্থাপনা" caption="মালিক ও কর্মচারীর অ্যাকাউন্ট">
      {!access?.isAdmin ? (
        <div className="empty-section">এই পাতায় প্রবেশের অনুমতি নেই</div>
      ) : (
        <>
          <div className="my-6 flex justify-end">
            <Button className="h-12" onClick={() => start(null)}>
              <Plus />
              ব্যবহারকারী যোগ করুন
            </Button>
          </div>
          {isLoading ? (
            <LoaderCircle className="animate-spin" />
          ) : error ? (
            <div role="alert" className="error-message">
              ব্যবহারকারী পাওয়া যায়নি।{" "}
              <Button
                variant="link"
                onClick={() => cache.invalidateQueries({ queryKey: ["users"] })}
              >
                আবার চেষ্টা করুন
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>নাম</th>
                    <th>মোবাইল</th>
                    <th>ভূমিকা</th>
                    <th>অবস্থা</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {users?.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <UsersRound className="text-primary" size={18} />
                          {user.name}
                          {user.id === access.profile.id && (
                            <span className="text-xs text-muted-foreground">(আপনি)</span>
                          )}
                        </div>
                      </td>
                      <td>{user.phone.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)] ?? d)}</td>
                      <td>{user.role === "admin" ? "মালিক" : "কর্মচারী"}</td>
                      <td>
                        <span className={user.active ? "text-primary" : "text-destructive"}>
                          {user.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                        </span>
                      </td>
                      <td>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-11 w-11"
                          aria-label={`${user.name} সম্পাদনা`}
                          onClick={() => start(user)}
                        >
                          <Pencil />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "ব্যবহারকারী সম্পাদনা" : "নতুন ব্যবহারকারী"}</DialogTitle>
            <DialogDescription>অ্যাকাউন্টের তথ্য</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div>
              <label className="field-label" htmlFor="user-name">
                নাম
              </label>
              <input
                id="user-name"
                className="simple-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="user-phone">
                মোবাইল নাম্বার
              </label>
              <input
                id="user-phone"
                className="simple-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                maxLength={20}
                required
              />
              <p className="mt-1 text-xs text-muted-foreground">এই নম্বর দিয়েই লগইন হবে</p>
            </div>
            <div>
              <label className="field-label" htmlFor="user-password">
                {editing ? "নতুন পাসওয়ার্ড (ঐচ্ছিক)" : "পাসওয়ার্ড"}
              </label>
              <input
                id="user-password"
                className="simple-input"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                maxLength={128}
                required={!editing}
              />
            </div>
            {
              <div>
                <label className="field-label" htmlFor="user-role">
                  ভূমিকা
                </label>
                <select
                  id="user-role"
                  className="simple-input"
                  disabled={editing?.id === access?.profile.id}
                  value={role}
                  onChange={(e) => setRole(e.target.value === "admin" ? "admin" : "staff")}
                >
                  <option value="staff">কর্মচারী</option>
                  <option value="admin">মালিক</option>
                </select>
              </div>
            }
            {editing && (
              <>
                <label className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    disabled={editing.id === access?.profile.id}
                  />
                  অ্যাকাউন্ট সক্রিয়
                </label>
                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>বিভাগ</th>
                        <th>দেখা</th>
                        <th>তৈরি</th>
                        <th>সম্পাদনা</th>
                        <th>মুছুন</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modules.map(([id, label]) => {
                        const p = permissions.find((p) => p.module === id);
                        return (
                          <tr key={id}>
                            <td>{label}</td>
                            {(["can_view", "can_create", "can_edit", "can_delete"] as const).map(
                              (key) => (
                                <td key={key}>
                                  <input
                                    type="checkbox"
                                    aria-label={`${label} ${key === "can_view" ? "দেখা" : key === "can_create" ? "তৈরি" : key === "can_edit" ? "সম্পাদনা" : "মুছুন"}`}
                                    checked={p?.[key] ?? false}
                                    disabled={key === "can_delete" && role !== "admin"}
                                    onChange={(e) =>
                                      setPermissions((prev) =>
                                        prev.map((p) =>
                                          p.module === id ? { ...p, [key]: e.target.checked } : p,
                                        ),
                                      )
                                    }
                                  />
                                </td>
                              ),
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {formError && (
              <div role="alert" className="error-message">
                {formError}
              </div>
            )}
            <Button type="submit" className="h-12 w-full" disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" /> : null}সংরক্ষণ
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Workspace>
  );
}
