import { Gate } from "@/components/admin/gate";
import { Reports } from "@/components/admin/reports";

// Needs the signed-in person, so navigation waits for the server's check
export const instant = false;

export default function Page() {
  return <Gate page="/admin/reports"><Reports /></Gate>;
}
