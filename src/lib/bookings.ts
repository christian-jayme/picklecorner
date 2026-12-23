import "server-only";
import type { Booking, BookingStatus, Method } from "./store";
import { supabaseAdmin } from "./supabase/server";
import { VENUE } from "./venue";

/** How each payment method is stored. */
export const METHOD_CODES: Record<Method, string> = { "QR Ph": "qrph", GCash: "gcash", Maya: "paymaya", Card: "card", Cash: "cash" };
const METHOD_NAMES = new Map(Object.entries(METHOD_CODES).map(([name, code]) => [code, name as Method]));

export const slotStart = (date: string, minute: number) => new Date(Date.parse(`${date}T00:00:00+08:00`) + minute * 60_000);

interface Row {
  id: string;
  reference: string;
  court_id: string;
  starts_at: string;
  ends_at: string;
  source: string;
  total: number;
  status: BookingStatus;
  name: string;
  mobile: string;
  method: string | null;
  handled_by: string | null;
}

/** Bookings, holds and blocks from one day to another, one entry per court-hour. */
export async function readBookings(from: string, to: string): Promise<Booking[]> {
  const { data, error } = await supabaseAdmin().rpc("staff_board", { p_from: from, p_to: to });
  if (error) throw new Error(`Could not load bookings: ${error.message}`);
  return (data as Row[]).flatMap((r) => {
    const hours: Booking[] = [];
    // Everything sold is one hour. A block can be longer, so it fills every hour it touches.
    const step = VENUE.slotMinutes * 60_000;
    for (let t = Math.floor(Date.parse(r.starts_at) / step) * step; t < Date.parse(r.ends_at); t += step) {
      const local = new Date(t + 8 * 3600_000); // Philippine clock
      const date = local.toISOString().slice(0, 10);
      if (date < from || date > to) continue;
      hours.push({
        id: r.id,
        // Slots paid together are stored as PC-ABC123-1, -2 and so on. The player only knows PC-ABC123.
        reference: r.reference.replace(/^(PC-[A-Z0-9]+)-\d+$/, "$1"),
        date,
        courtId: r.court_id,
        startMinute: local.getUTCHours() * 60 + local.getUTCMinutes(),
        name: r.name,
        mobile: r.mobile,
        method: METHOD_NAMES.get(r.method ?? "") ?? "Other",
        source: r.source === "online" ? "online" : "walk_in",
        status: r.status,
        price: hours.length ? 0 : r.total,
        by: r.handled_by ?? undefined,
      });
    }
    return hours;
  });
}
