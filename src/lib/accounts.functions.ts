import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { accountSchema, defaultPermissions, updateAccountSchema } from "./account-schema";

export const setupAvailable = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("bootstrap_state")
    .select("completed,claimed")
    .eq("id", true)
    .single();
  if (error) throw new Error("সার্ভারে সংযোগ করা যায়নি");
  return !data.completed && !data.claimed;
});
export const setupOwner = createServerFn({ method: "POST" })
  .inputValidator(accountSchema)
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: claimed, error: claimError } = await supabaseAdmin.rpc("claim_bootstrap");
    if (claimError || !claimed) throw new Error("প্রথম সেটআপ ইতোমধ্যে সম্পন্ন হয়েছে");
    let id: string | undefined;
    try {
      const result = await supabaseAdmin.auth.admin.createUser({
        email: `${data.phone}@aarat.app`,
        password: data.password,
        email_confirm: true,
        user_metadata: { name: data.name, phone: data.phone },
      });
      if (result.error || !result.data.user) throw new Error("অ্যাকাউন্ট তৈরি করা যায়নি");
      id = result.data.user.id;
      const role = await supabaseAdmin.from("user_roles").insert({ user_id: id, role: "admin" });
      if (role.error) throw role.error;
      const permissions = await supabaseAdmin
        .from("user_permissions")
        .insert(defaultPermissions("admin").map((p) => ({ ...p, user_id: id as string })));
      if (permissions.error) throw permissions.error;
      const log = await supabaseAdmin
        .from("activity_log")
        .insert({ user_id: id, action: "প্রথম মালিক তৈরি", table_name: "profiles", record_id: id });
      if (log.error) throw log.error;
      const done = await supabaseAdmin
        .from("bootstrap_state")
        .update({ completed: true })
        .eq("id", true);
      if (done.error) throw done.error;
      return { success: true };
    } catch {
      if (id) await supabaseAdmin.auth.admin.deleteUser(id);
      await supabaseAdmin
        .from("bootstrap_state")
        .update({ claimed: false })
        .eq("id", true)
        .eq("completed", false);
      throw new Error("অ্যাকাউন্ট তৈরি করা যায়নি। আবার চেষ্টা করুন");
    }
  });
export const getAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: profile, error } = await context.supabase
      .from("profiles")
      .select("*")
      .eq("id", context.userId)
      .single();
    if (error || !profile?.active) throw new Error("আপনার অ্যাকাউন্ট সক্রিয় নয়");
    const { data: role } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    const { data: permissions, error: permissionError } = await context.supabase
      .from("user_permissions")
      .select("*")
      .eq("user_id", context.userId);
    if (permissionError) throw new Error("অনুমতি পাওয়া যায়নি");
    return { profile, isAdmin: !!role, permissions: permissions ?? [] };
  });
export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("অনুমতি নেই");
    const { data: profiles, error } = await context.supabase
      .from("profiles")
      .select("*")
      .order("created_at");
    const { data: roles } = await context.supabase.from("user_roles").select("*");
    const { data: permissions } = await context.supabase.from("user_permissions").select("*");
    if (error) throw new Error("ব্যবহারকারী পাওয়া যায়নি");
    return (profiles ?? []).map((p) => ({
      ...p,
      role: roles?.find((r) => r.user_id === p.id)?.role ?? "staff",
      permissions: permissions?.filter((r) => r.user_id === p.id) ?? [],
    }));
  });
export const addUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(accountSchema)
  .handler(async ({ context, data }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("অনুমতি নেই");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.auth.admin.createUser({
      email: `${data.phone}@aarat.app`,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.name, phone: data.phone },
    });
    if (result.error || !result.data.user)
      throw new Error("এই নাম্বারে অ্যাকাউন্ট রয়েছে অথবা অ্যাকাউন্ট তৈরি করা যায়নি");
    const id = result.data.user.id;
    try {
      const r = await supabaseAdmin.from("user_roles").insert({ user_id: id, role: data.role });
      if (r.error) throw r.error;
      const p = await supabaseAdmin
        .from("user_permissions")
        .insert(defaultPermissions(data.role).map((p) => ({ ...p, user_id: id })));
      if (p.error) throw p.error;
      await supabaseAdmin.from("activity_log").insert({
        user_id: context.userId,
        action: "ব্যবহারকারী তৈরি",
        table_name: "profiles",
        record_id: id,
      });
      return { success: true };
    } catch {
      await supabaseAdmin.auth.admin.deleteUser(id);
      throw new Error("ব্যবহারকারী তৈরি করা যায়নি");
    }
  });
export const updateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(updateAccountSchema)
  .handler(async ({ context, data }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("অনুমতি নেই");
    if (data.id === context.userId && (!data.active || data.role !== "admin"))
      throw new Error("নিজের অ্যাকাউন্ট বন্ধ করা যাবে না");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const auth = await supabaseAdmin.auth.admin.updateUserById(data.id, {
      email: `${data.phone}@aarat.app`,
      email_confirm: true,
      user_metadata: { name: data.name, phone: data.phone },
      ban_duration: data.active ? "none" : "876000h",
      ...(data.password ? { password: data.password } : {}),
    });
    if (auth.error)
      throw new Error("এই মোবাইল নাম্বারে অন্য অ্যাকাউন্ট আছে অথবা অ্যাকাউন্ট পরিবর্তন করা যায়নি");
    const profile = await supabaseAdmin
      .from("profiles")
      .update({ name: data.name, phone: data.phone, active: data.active })
      .eq("id", data.id);
    if (profile.error) throw new Error("নাম সংরক্ষণ করা যায়নি");
    const roleUpdate = await supabaseAdmin
      .from("user_roles")
      .update({ role: data.role })
      .eq("user_id", data.id);
    if (roleUpdate.error) throw new Error("ভূমিকা সংরক্ষণ করা যায়নি");
    const targetAdmin = data.role === "admin";
    const perms = await supabaseAdmin.from("user_permissions").upsert(
      data.permissions.map((p) => ({
        ...p,
        can_delete: !!targetAdmin && p.can_delete,
        user_id: data.id,
      })),
      { onConflict: "user_id,module" },
    );
    if (perms.error) throw new Error("অনুমতি সংরক্ষণ করা যায়নি");
    await supabaseAdmin.from("activity_log").insert({
      user_id: context.userId,
      action: data.password ? "পাসওয়ার্ড পরিবর্তন" : "ব্যবহারকারী পরিবর্তন",
      table_name: "profiles",
      record_id: data.id,
    });
    return { success: true };
  });
export const getActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ date: z.iso.date().optional(), userId: z.uuid().optional() }).default({}),
  )
  .handler(async ({ context, data }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("অনুমতি নেই");
    let query = context.supabase
      .from("activity_log")
      .select("id,created_at,action,details,user_id,profiles(name)")
      .order("created_at", { ascending: false })
      .limit(500);
    // A Dhaka calendar day (UTC+6, no daylight saving).
    if (data.date) {
      const start = new Date(`${data.date}T00:00:00+06:00`);
      query = query
        .gte("created_at", start.toISOString())
        .lt("created_at", new Date(start.getTime() + 86400000).toISOString());
    }
    if (data.userId) query = query.eq("user_id", data.userId);
    const [rows, people] = await Promise.all([
      query,
      context.supabase.from("profiles").select("id,name").order("name"),
    ]);
    if (rows.error) throw new Error("কার্যক্রম পাওয়া যায়নি");
    return { rows: rows.data ?? [], users: people.data ?? [] };
  });
