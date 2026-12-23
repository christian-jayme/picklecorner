import { Gate } from "@/components/admin/gate";
import { FrontDesk } from "@/components/admin/desk";

// Needs the signed-in person, so navigation waits for the server's check
export const instant = false;

export default function Page() {
  return <Gate page="/admin/desk"><FrontDesk /></Gate>;
}
