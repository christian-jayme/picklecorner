import { Gate } from "@/components/admin/gate";
import { PromotionsEditor } from "@/components/admin/editors";
import { requireStaff } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";
import { readCodes } from "@/lib/catalogue";

// Needs the signed-in person, so navigation waits for the server's check
export const instant = false;

export default function Page() {
  return <Gate page="/admin/promotions">{authMode === "demo" ? <PromotionsEditor /> : <Live />}</Gate>;
}

async function Live() {
  // Checked here too: this reads with the service key, which skips the database rules
  await requireStaff("/admin/promotions");
  return <PromotionsEditor codes={await readCodes()} />;
}
