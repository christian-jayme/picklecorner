"use server";

import { z } from "zod";
import { getStaff } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";
import { METHOD_CODES, changeArgs, priceDay, readBookings, slotStart } from "@/lib/bookings";
import { readCatalogue } from "@/lib/catalogue";
import { planChange, priceForRange, runOf } from "@/lib/slots";
import type { Result } from "@/lib/staff";
import type { Method } from "@/lib/store";
import { supabaseAdmin } from "@/lib/supabase/server";
import { bookingReference, localMobile } from "@/lib/utils";
import { COURTS, VENUE } from "@/lib/venue";

const time = z.number().int().min(VENUE.hours.open).max(VENUE.hours.close).multipleOf(VENUE.slotMinutes);
const slot = z.object({
  date: z.iso.date(),
  courtId: z.enum(COURTS.map((c) => c.id)),
  startMinute: time,
  endMinute: time,
});
const ordered = (s: { startMinute: number; endMinute: number }) => s.startMinute < s.endMinute;
const walkIn = slot.extend({
  name: z.string().trim().max(80).transform((v) => v || "Walk-in"),
  mobile: z.string().trim().refine((v) => !v || /^\+?[\d\s()-]{7,20}$/.test(v), "Check the mobile number, or leave it empty."),
  method: z.enum(Object.keys(METHOD_CODES) as [Method, ...Method[]]),
  price: z.number(), // what the counter was shown
}).refine(ordered);

const DENIED: Result = { error: "Please log in again." };
const me = async () => (authMode === "live" ? getStaff() : null);

/** The database has the last word on every change. This puts its answer in plain words. */
async function run(name: string, args: Record<string, unknown>): Promise<Result> {
  const { error } = await supabaseAdmin().rpc(name, args);
  if (!error) return {};
  if (error.code === "23P01" || error.message.includes("slot_taken")) return { error: "Someone else has that slot now." };
  if (error.message.includes("court_closed")) return { error: "That slot is blocked. Reopen it first." };
  if (error.message.includes("booking_changed")) return { error: "Someone else just changed this. The page now shows the latest." };
  if (error.message.includes("needs_manager")) return { error: "To cancel or refund a paid online booking, ask the owner or manager." };
  if (error.message.includes("too_late")) return { error: "That day has passed, so only the owner or manager can take time off this booking." };
  if (error.message.includes("not_staff")) return DENIED;
  console.error(name, error.code, error.message);
  return { error: "Couldn't save that. Please try again." };
}

export async function addWalkIn(input: z.input<typeof walkIn>): Promise<Result> {
  const staff = await me();
  if (!staff) return DENIED;
  const parsed = walkIn.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues.find((i) => i.path[0] === "mobile")?.message ?? "That slot can't be booked." };
  const w = parsed.data;
  const catalogue = await readCatalogue();
  const price = priceForRange(w.courtId, priceDay(w.date), w.startMinute, w.endMinute, catalogue?.rates, catalogue?.promotions);
  if (price !== w.price) return { error: "The price for this time has changed. Refresh the page before taking payment." };
  return run("staff_walk_in", {
    p_actor: staff.id,
    p_court: w.courtId,
    p_starts: slotStart(w.date, w.startMinute).toISOString(),
    p_ends: slotStart(w.date, w.endMinute).toISOString(),
    p_reference: bookingReference(),
    p_name: w.name,
    p_mobile: w.mobile ? localMobile(w.mobile) : null,
    p_price: price,
    p_method: METHOD_CODES[w.method],
  });
}

export async function setBookingStatus(ids: string[], status: "checked_in" | "no_show" | "cancelled"): Promise<Result> {
  const staff = await me();
  if (!staff) return DENIED;
  const parsed = z.object({ ids: z.array(z.uuid()).min(1).max(24), status: z.enum(["checked_in", "no_show", "cancelled"]) }).safeParse({ ids, status });
  if (!parsed.success) return { error: "That change isn't valid." };
  return run("staff_set_status", { p_actor: staff.id, p_ids: [...new Set(parsed.data.ids)], p_status: parsed.data.status });
}

export async function blockSlot(input: z.input<typeof slot>): Promise<Result> {
  const staff = await me();
  if (!staff) return DENIED;
  const parsed = slot.refine(ordered).safeParse(input);
  if (!parsed.success) return { error: "That slot can't be blocked." };
  const { date, courtId, startMinute, endMinute } = parsed.data;
  return run("staff_block", { p_actor: staff.id, p_court: courtId, p_starts: slotStart(date, startMinute).toISOString(), p_ends: slotStart(date, endMinute).toISOString() });
}

export async function reopenSlot(id: string): Promise<Result> {
  const staff = await me();
  if (!staff) return DENIED;
  if (!z.uuid().safeParse(id).success) return { error: "That slot can't be reopened." };
  return run("staff_unblock", { p_actor: staff.id, p_id: id });
}

const change = z.object({
  id: z.uuid(),
  date: z.iso.date(),
  from: time,
  to: time,
  amount: z.number(), // what the counter was shown
  method: z.enum(Object.keys(METHOD_CODES) as [Method, ...Method[]]),
});

/** Adds time to a booking and records the payment, or takes time off and records the refund. */
export async function changeTime(input: z.input<typeof change>): Promise<Result> {
  const staff = await me();
  if (!staff) return DENIED;
  const parsed = change.safeParse(input);
  if (!parsed.success) return { error: "Those times can't be used." };
  const c = parsed.data;
  const [list, catalogue] = await Promise.all([readBookings(c.date, c.date), readCatalogue()]);
  const booking = list.find((b) => b.id === c.id);
  if (!booking) return { error: "Someone else just changed this. The page now shows the latest." };
  const play = runOf(list, booking);
  const plan = planChange(play, priceDay(c.date), c.from, c.to, catalogue?.rates, catalogue?.promotions);
  if (!plan) return { error: "Those times can't be used." };
  if (plan.amount !== c.amount) return { error: "The price or the booking has changed. Check the amount again." };
  const args = { p_actor: staff.id, ...changeArgs(play, c.from, c.to) };
  return plan.kind === "extend"
    ? run("extend_play", { ...args, p_before: plan.before, p_after: plan.after, p_method: METHOD_CODES[c.method], p_hold_minutes: 0 })
    : run("shorten_play", { ...args, p_totals: plan.totals });
}

export interface Refund { id: number; created_at: string; reference: string; name: string; mobile: string; amount: number; provider: string }

/** Money a player is waiting for. Owners and managers only. */
export async function listRefunds(): Promise<Refund[]> {
  const staff = await me();
  if (staff?.role !== "owner") return [];
  const { data, error } = await supabaseAdmin().rpc("staff_refunds", { p_actor: staff.id });
  if (error) throw new Error(`Could not load refunds: ${error.message}`);
  return data;
}

export async function refundSent(id: number): Promise<Result> {
  const staff = await me();
  if (staff?.role !== "owner") return DENIED;
  if (!z.number().int().positive().safeParse(id).success) return { error: "That refund wasn't found." };
  return run("staff_refund_sent", { p_actor: staff.id, p_id: id });
}
