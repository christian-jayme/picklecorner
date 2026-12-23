import { Gate } from "@/components/admin/gate";
import { ContentEditor } from "@/components/admin/editors";

// Needs the signed-in person, so navigation waits for the server's check
export const instant = false;

export default function Page() {
  return <Gate page="/admin/content"><ContentEditor /></Gate>;
}
