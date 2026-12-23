import { NextResponse } from "next/server";
import { getStaff } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";
import { readTicket } from "@/lib/bookings";
import { ticketReference } from "@/lib/ticket";

/** One ticket for the front desk to check (?reference=). */
export async function GET(req: Request) {
  const staff = authMode === "live" ? await getStaff() : null;
  if (!staff) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  const reference = ticketReference(new URL(req.url).searchParams.get("reference") ?? "");
  if (!reference) return NextResponse.json({ error: "That isn't a booking reference." }, { status: 400 });
  try {
    return NextResponse.json(await readTicket(reference), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not look up that ticket" }, { status: 500 });
  }
}
