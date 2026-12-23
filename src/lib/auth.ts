import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { authMode, DEMO_COOKIE, SESSION_COOKIE } from "./auth-mode";
import { canOpen, isRole, ROLES, type Role, type Staff, type StaffPage } from "./staff";

/** Supabase client acting as the signed-in person, so database rules apply to them. */
export async function supabaseSession() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions: SESSION_COOKIE,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Pages can't set cookies while rendering. src/proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

export const DEMO_STAFF: Record<Role, Staff> = {
  owner: { id: "demo-owner", name: "Demo owner", email: "owner@example.com", role: "owner" },
  front_desk: { id: "demo-desk", name: "Demo front desk", email: "desk@example.com", role: "front_desk" },
};

/** The signed-in staff member, or null. Switched-off accounts count as signed out. */
export const getStaff = cache(async (): Promise<Staff | null> => {
  if (authMode === "incomplete") return null;
  if (authMode === "demo") {
    const role = (await cookies()).get(DEMO_COOKIE)?.value;
    return isRole(role) ? DEMO_STAFF[role] : null;
  }
  // Supabase reads the clock to check the session, which Next.js only allows during a real request
  await connection();
  const db = await supabaseSession();
  const { data } = await db.auth.getUser();
  if (!data.user) return null;
  const { data: row } = await db.from("staff_users").select("full_name, role").eq("id", data.user.id).eq("active", true).maybeSingle();
  if (!row || !isRole(row.role)) return null;
  return { id: data.user.id, name: row.full_name, email: data.user.email ?? "", role: row.role };
});

/** For actions: the signed-in owner or manager on the live site, or null. */
export async function getOwner(): Promise<Staff | null> {
  const me = await getStaff();
  return authMode === "live" && me?.role === "owner" ? me : null;
}

/** Sends anyone who can't open this page to the login, or to their own first page. */
export async function requireStaff(page?: StaffPage): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect(page && page !== "/admin" ? `/login?next=${page}` : "/login");
  if (page && !canOpen(staff.role, page)) redirect(ROLES[staff.role].home);
  return staff;
}
