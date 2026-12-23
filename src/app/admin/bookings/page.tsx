import { Gate } from "@/components/admin/gate";
import { CalendarBoard } from "@/components/admin/calendar";

// Needs the signed-in person, so navigation waits for the server's check
export const instant = false;

export default function Page() {
  return <Gate page="/admin/bookings"><CalendarBoard /></Gate>;
}
