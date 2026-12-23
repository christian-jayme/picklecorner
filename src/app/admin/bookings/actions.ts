"use server";

import { z } from "zod";
import { getStaff } from "@/lib/auth";
import { authMode } from "@/lib/auth-mode";
import { METHOD_CODES, slotStart } from "@/lib/bookings";
import { readCatalogue } from "@/lib/catalogue";
import { priceForSlot } from "@/lib/pricing";
import type { Result } from "@/lib/staff";
import type { Method } from "@/lib/store";
import { supabaseAdmin } from "@/lib/supabase/server";
import { bookingReference, localMobile } from "@/lib/utils";
import { COURTS, VENUE } from "@/lib/venue";

const slot = z.object({
  date: z.iso.date(),
  courtId: z.enum(COURTS.map((c) => c.id)),
  startMinute: z.number().int().min(VENUE.hours.open).max(VENUE.hours.close - VENUE.slotMinutes).multipleOf(VENUE.slotMinutes),
});
const walkIn = slot.extend({
  name: z.string().trim().max(80).transform((v) => v || "Walk-in"),
  mobile: z.string().trim().refine((v) => !v || /^\+?[\d\s()-]{7,20}$/.test(v), "Check the mobile number, or leave it empty."),
  method: z.enum(Object.keys(METHOD_CODES) as [Method, ...Method[]]),
  price: z.number(), // what the counter was shown
});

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
  // Noon UTC falls on the same day in Manila, so the weekday is right wherever the server runs
  const { price } = priceForSlot(w.courtId, new Date(`${w.date}T12:00:00Z`), w.startMinute, catalogue?.rates, catalogue?.promotions);
  if (price !== w.price) return { error: "The price for this slot has changed. Refresh the page before taking payment." };
  return run("staff_walk_in", {
    p_actor: staff.id,
    p_court: w.courtId,
    p_starts: slotStart(w.date, w.startMinute).toISOString(),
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
  const parsed = slot.safeParse(input);
  if (!parsed.success) return { error: "That slot can't be blocked." };
  return run("staff_block", { p_actor: staff.id, p_court: parsed.data.courtId, p_starts: slotStart(parsed.data.date, parsed.data.startMinute).toISOString() });
}

export async function reopenSlot(id: string): Promise<Result> {
  const staff = await me();
  if (!staff) return DENIED;
  if (!z.uuid().safeParse(id).success) return { error: "That slot can't be reopened." };
  return run("staff_unblock", { p_actor: staff.id, p_id: id });
}
