import "server-only";
import type { Booking, BookingStatus, Method } from "./store";
import { supabaseAdmin } from "./supabase/server";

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
  method?: string | null;
  handled_by?: string | null;
}

const DAY = 24 * 60;
const MANILA = 8 * 3600_000;

/** One entry per booking. A block that runs over several days gets one entry for each. */
function toBookings(r: Row): Booking[] {
  const start = (Date.parse(r.starts_at) + MANILA) / 60_000; // minutes on the Philippine clock
  const end = (Date.parse(r.ends_at) + MANILA) / 60_000;
  const out: Booking[] = [];
  for (let day = Math.floor(start / DAY) * DAY; day < end; day += DAY) {
    out.push({
      id: r.id,
      // Stretches paid or added separately are stored as PC-ABC123-1, -2 and so on. The player only knows PC-ABC123.
      reference: r.reference.replace(/^(PC-[A-Z0-9]+)-\d+$/, "$1"),
      date: new Date(day * 60_000).toISOString().slice(0, 10),
      courtId: r.court_id,
      startMinute: Math.max(0, start - day),
      endMinute: Math.min(DAY, end - day),
      name: r.name,
      mobile: r.mobile,
      method: METHOD_NAMES.get(r.method ?? "") ?? "Other",
      source: r.source === "online" ? "online" : "walk_in",
      status: r.status,
      price: out.length ? 0 : Number(r.total),
      by: r.handled_by ?? undefined,
    });
  }
  return out;
}

/** Bookings, holds and blocks from one day to another. */
export async function readBookings(from: string, to: string): Promise<Booking[]> {
  const { data, error } = await supabaseAdmin().rpc("staff_board", { p_from: from, p_to: to });
  if (error) throw new Error(`Could not load bookings: ${error.message}`);
  return (data as Row[]).flatMap(toBookings).filter((b) => b.date >= from && b.date <= to);
}

/** A player's upcoming paid bookings. Needs both the reference and the mobile number it was booked with. */
export async function readPlayerBookings(reference: string, mobile: string): Promise<Booking[]> {
  const { data, error } = await supabaseAdmin().rpc("player_bookings", { p_reference: reference, p_mobile: mobile });
  if (error) throw new Error(`Could not look up the booking: ${error.message}`);
  return (data as Row[]).flatMap(toBookings);
}

/** What one checkout paid for, ready to show as a ticket. Null when none of it is booked any more. */
export async function readOrder(group: string) {
  const db = supabaseAdmin();
  const [rows, payment] = await Promise.all([
    db.from("bookings").select("id, reference, court_id, customer_id, starts_at, ends_at, source, total, status").eq("checkout_group", group).in("status", ["confirmed", "checked_in", "completed"]).order("starts_at"),
    db.from("payments").select("amount, method").eq("checkout_group", group).maybeSingle(),
  ]);
  if (rows.error || payment.error) throw new Error(`Could not load the order: ${(rows.error ?? payment.error)?.message}`);
  if (!rows.data.length) return null;
  const { data: customer, error } = await db.from("customers").select("full_name").eq("id", rows.data[0].customer_id).maybeSingle();
  if (error) throw new Error(`Could not load the order: ${error.message}`);
  const list = rows.data.flatMap((r) => toBookings({ ...r, name: customer?.full_name ?? "Player", mobile: "", method: payment.data?.method }));
  return {
    reference: list[0].reference,
    name: list[0].name,
    method: list[0].method,
    total: Number(payment.data?.amount ?? 0),
    slots: list.map(({ date, courtId, startMinute, endMinute }) => ({ date, courtId, startMinute, endMinute })),
  };
}

/** Noon UTC falls on the same day in Manila, so the weekday is right wherever the server runs. */
export const priceDay = (date: string) => new Date(`${date}T12:00:00Z`);

/** The times a change moves between, as the database functions take them. */
export const changeArgs = (run: Booking[], from: number, to: number) => ({
  p_ids: run.map((b) => b.id),
  p_was_from: slotStart(run[0].date, run[0].startMinute).toISOString(),
  p_was_to: slotStart(run[0].date, run[run.length - 1].endMinute).toISOString(),
  p_from: slotStart(run[0].date, from).toISOString(),
  p_to: slotStart(run[0].date, to).toISOString(),
});
