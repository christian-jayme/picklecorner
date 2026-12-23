"use server";

import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getStaff, supabaseSession } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";

export type PasswordState = { error?: string; done?: boolean } | undefined;

export async function changePassword(_: PasswordState, form: FormData): Promise<PasswordState> {
  const me = await getStaff();
  if (authMode !== "live" || !me) return { error: "Log in again to change your password." };
  const parsed = z
    .object({ current: z.string().min(1, "Enter your current password."), next: z.string().min(10, "Use at least 10 characters.").max(72, "Use 72 characters or fewer.") })
    .safeParse({ current: form.get("current"), next: form.get("next") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // Check the current password on a throwaway client, so an unattended screen can't be used to lock someone out
  const check = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { error: wrong } = await check.auth.signInWithPassword({ email: me.email, password: parsed.data.current });
  if (wrong) return { error: wrong.status === 400 ? "Your current password isn't right." : "We couldn't check your password. Please try again." };
  const { error } = await (await supabaseSession()).auth.updateUser({ password: parsed.data.next });
  if (error) return { error: error.code === "same_password" ? "Pick a password you haven't used here." : "Couldn't change your password. Please try again." };
  return { done: true };
}
