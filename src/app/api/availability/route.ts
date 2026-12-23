import { NextResponse } from "next/server";
import { VENUE } from "@/lib/venue";
import { supabaseAdmin, supabaseConfigured } from "@/lib/supabase/server";

/** Taken slots for one or more days (?date=a,b,c). In demo mode the browser works them out from its own data. */
export async function GET(req: Request) {
  const dates = [...new Set((new URL(req.url).searchParams.get("date") ?? "").split(","))];
  const bad = dates.some((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00+08:00`)));
  if (bad || dates.length > 20) {
    return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  }
  if (!supabaseConfigured) return NextResponse.json({ mode: "demo", busy: [] });

  try {
    // One query per day, so a long repeat can't run into the database's row limit
    const busy = (await Promise.all(dates.map(busyOn))).flat();
    return NextResponse.json({ mode: "live", busy });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not load availability" }, { status: 500 });
  }
}

async function busyOn(date: string) {
  const start = new Date(`${date}T00:00:00+08:00`);
  const end = new Date(start.getTime() + 24 * 3600_000);
  const { data, error } = await supabaseAdmin()
    .from("public_busy_slots")
    .select("court_id, starts_at, ends_at")
    .lt("starts_at", end.toISOString())
    .gt("ends_at", start.toISOString());
  if (error) throw error;

  const busy: { date: string; courtId: string; startMinute: number }[] = [];
  for (const row of data) {
    const from = (Date.parse(row.starts_at) - start.getTime()) / 60_000;
    const to = (Date.parse(row.ends_at) - start.getTime()) / 60_000;
    for (let m = VENUE.hours.open; m < VENUE.hours.close; m += VENUE.slotMinutes) {
      if (m < to && m + VENUE.slotMinutes > from) busy.push({ date, courtId: row.court_id, startMinute: m });
    }
  }
  return busy;
}
