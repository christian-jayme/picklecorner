import { Gate } from "@/components/admin/gate";
import { PricingEditor } from "@/components/admin/rates";

// Needs the signed-in person, so navigation waits for the server's check
export const instant = false;

export default function Page() {
  return <Gate page="/admin/pricing"><PricingEditor /></Gate>;
}
