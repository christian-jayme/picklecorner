"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { supabaseSession } from "@/lib/auth";
import { authMode, DEMO_COOKIE } from "@/lib/auth-mode";
import { canOpen, isRole, ROLES, type Role } from "@/lib/staff";

export type LoginState = { error?: string; email?: string } | undefined;

/** Only ever returns one of our own staff pages, whatever the link asked for. */
const landing = (role: Role, next: FormDataEntryValue | null) => (typeof next === "string" && canOpen(role, next) ? next : ROLES[role].home);

export async function signIn(_: LoginState, form: FormData): Promise<LoginState> {
  if (authMode !== "live") return { error: "Staff login isn't set up yet." };
  const parsed = z.object({ email: z.email(), password: z.string().min(1).max(200) }).safeParse({
    email: String(form.get("email") ?? "").trim().toLowerCase(),
    password: form.get("password"),
  });
  const email = String(form.get("email") ?? "");
  if (!parsed.success) return { error: "Enter your email and password.", email };

  const db = await supabaseSession();
  const { data, error } = await db.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.status === 429) return { error: "Too many tries. Wait a few minutes, then try again.", email };
    if (!error.status || error.status >= 500) return { error: "We couldn't reach the login service. Please try again.", email };
    return { error: "That email and password don't match.", email };
  }
  const { data: row, error: roleError } = await db.from("staff_users").select("role").eq("id", data.user.id).eq("active", true).maybeSingle();
  if (roleError || !row || !isRole(row.role)) {
    await db.auth.signOut({ scope: "local" });
    return { error: roleError ? "We couldn't check your account. Please try again." : "This account doesn't have staff access. Ask the owner or manager to switch it on.", email };
  }
  redirect(landing(row.role, form.get("next")));
}

/** Demo only: pick a role, no password. Refused as soon as any Supabase key is set. */
export async function signInDemo(form: FormData) {
  const role = form.get("role");
  if (authMode !== "demo" || !isRole(role)) redirect("/login");
  (await cookies()).set(DEMO_COOKIE, role, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  redirect(landing(role, form.get("next")));
}

export async function signOut() {
  if (authMode === "live") await (await supabaseSession()).auth.signOut({ scope: "local" });
  (await cookies()).delete(DEMO_COOKIE);
  redirect("/login");
}
