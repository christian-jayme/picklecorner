import { Gate } from "@/components/admin/gate";
import { Dashboard } from "@/components/admin/dashboard";

// Needs the signed-in person, so navigation waits for the server's check
export const instant = false;

export default function Page() {
  return <Gate page="/admin"><Dashboard /></Gate>;
}
