"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStaff } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";
import { supabaseAdmin } from "@/lib/supabase/server";

export type Result = { error?: string };

const password = z.string().min(10, "Use a password of at least 10 characters.").max(72, "Use a password of 72 characters or fewer.");
const role = z.enum(["owner", "front_desk"]);
const name = z.string().trim().min(2, "Enter the person's name.").max(80);

/** Every action here is owner only and re-checks that itself. */
async function owner() {
  const me = await getStaff();
  return authMode === "live" && me?.role === "owner" ? me : null;
}
const DENIED: Result = { error: "Only an owner or manager can change staff accounts." };

export async function addStaff(input: { name: string; email: string; role: string; password: string }): Promise<Result> {
  if (!(await owner())) return DENIED;
  const parsed = z.object({ name, email: z.email("Enter a valid email."), role, password }).safeParse({ ...input, email: input.email?.trim().toLowerCase() });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const p = parsed.data;
  const db = supabaseAdmin();
  const { data, error } = await db.auth.admin.createUser({ email: p.email, password: p.password, email_confirm: true });
  if (error) return { error: error.code === "email_exists" ? "That email already has an account." : error.code === "weak_password" ? "That password is too easy to guess. Try a longer one." : "Couldn't create the account. Please try again." };
  const { error: rowError } = await db.from("staff_users").insert({ id: data.user.id, full_name: p.name, role: p.role });
  if (rowError) {
    // Don't leave a login behind that has no role
    await db.auth.admin.deleteUser(data.user.id);
    return { error: "Couldn't save the staff account. Please try again." };
  }
  revalidatePath("/admin/staff");
  return {};
}

export async function updateStaff(id: string, input: { role?: string; active?: boolean }): Promise<Result> {
  const me = await owner();
  if (!me) return DENIED;
  // Also means there is always at least one working owner account
  if (id === me.id) return { error: "You can't change your own role or switch yourself off." };
  const parsed = z.object({ id: z.uuid(), role: role.optional(), active: z.boolean().optional() }).safeParse({ id, ...input });
  if (!parsed.success) return { error: "That change isn't valid." };
  const { id: target, ...patch } = parsed.data;
  const { data, error } = await supabaseAdmin().from("staff_users").update(patch).eq("id", target).select("id");
  if (error || !data.length) return { error: "Couldn't save that change. Please try again." };
  revalidatePath("/admin/staff");
  return {};
}

export async function resetPassword(id: string, next: string): Promise<Result> {
  if (!(await owner())) return DENIED;
  const parsed = z.object({ id: z.uuid("That account isn't valid."), password }).safeParse({ id, password: next });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = supabaseAdmin();
  // Only staff logins can be changed from here
  const { data: row } = await db.from("staff_users").select("id").eq("id", id).maybeSingle();
  if (!row) return { error: "That account isn't on the staff list." };
  const { error } = await db.auth.admin.updateUserById(id, { password: parsed.data.password });
  return error ? { error: "Couldn't set the new password. Please try again." } : {};
}
