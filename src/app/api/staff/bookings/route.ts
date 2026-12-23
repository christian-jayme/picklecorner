import { NextResponse } from "next/server";
import { getStaff } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";
import { readBookings } from "@/lib/bookings";

const MAX_DAYS = 92;
const day = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);

/** Bookings with player details for the staff portal (?from=&to=). Front desk accounts get one day at a time. */
export async function GET(req: Request) {
  const staff = authMode === "live" ? await getStaff() : null;
  if (!staff) return NextResponse.json({ error: "Please log in again." }, { status: 401 });

  const query = new URL(req.url).searchParams;
  const from = day(query.get("from"));
  const to = day(query.get("to"));
  const days = from && to ? (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 : 0;
  if (!from || !to || days < 1 || days > MAX_DAYS) return NextResponse.json({ error: "Invalid dates" }, { status: 400 });
  if (staff.role === "front_desk" && days > 1) return NextResponse.json({ error: "Only an owner or manager can see reports." }, { status: 403 });

  try {
    return NextResponse.json({ bookings: await readBookings(from, to) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not load bookings" }, { status: 500 });
  }
}
