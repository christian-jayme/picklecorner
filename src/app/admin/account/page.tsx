import { Account } from "@/components/admin/account";
import { Gate } from "@/components/admin/gate";

// Needs the signed-in person, so navigation waits for the server's check
export const instant = false;

export default function Page() {
  return <Gate page="/admin/account"><Account /></Gate>;
}
