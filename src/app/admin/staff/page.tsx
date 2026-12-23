import { Gate } from "@/components/admin/gate";
import { DemoStaffList, LiveStaffList } from "@/components/admin/staff-list";
import { requireStaff } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";
import type { StaffAccount } from "@/lib/staff";
import { supabaseAdmin } from "@/lib/supabase/server";

// Needs the signed-in person, so navigation waits for the server's check
export const instant = false;

export default function Page() {
  return <Gate page="/admin/staff">{authMode === "demo" ? <DemoStaffList /> : <Live />}</Gate>;
}

async function Live() {
  // Checked here too: this reads with the service key, which skips the database rules
  await requireStaff("/admin/staff");
  const db = supabaseAdmin();
  const { data, error } = await db.from("staff_users").select("id, full_name, role, active").order("created_at");
  if (error) return <p role="alert" className="text-danger">Couldn&rsquo;t load staff accounts. Refresh to try again.</p>;
  const emails = await Promise.all(data.map((r) => db.auth.admin.getUserById(r.id).then((u) => u.data.user?.email ?? "")));
  const staff: StaffAccount[] = data.map((r, i) => ({ id: r.id, name: r.full_name, email: emails[i], role: r.role, active: r.active }));
  return <LiveStaffList staff={staff} />;
}
