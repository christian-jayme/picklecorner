import { NextResponse } from "next/server";
import { z } from "zod";
import { changeArgs, priceDay, readPlayerBookings } from "@/lib/bookings";
import { readCatalogue } from "@/lib/catalogue";
import { createCheckoutSession, paymongoConfigured } from "@/lib/paymongo";
import { canShorten, planChange, rangeLabel, runOf } from "@/lib/slots";
import { supabaseAdmin, supabaseConfigured } from "@/lib/supabase/server";
import { localMobile } from "@/lib/utils";
import { VENUE, getCourt } from "@/lib/venue";

const time = z.number().int().min(VENUE.hours.open).max(VENUE.hours.close).multipleOf(VENUE.slotMinutes);
const who = z.object({
  reference: z.string().trim().toUpperCase().regex(/^PC-[A-Z0-9]{4,12}$/),
  mobile: z.string().transform(localMobile).pipe(z.string().min(7).max(20)),
});
const schema = z.discriminatedUnion("action", [
  who.extend({ action: z.literal("find") }),
  who.extend({ action: z.literal("change"), id: z.uuid(), from: time, to: time, amount: z.number() }),
]);

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const TODAY = "It's the day of play, so time can't be taken off here. Please message us.";

/** A player looking up their booking, adding time to it or taking time off. */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Check your reference and mobile number.", 400);
  if (!supabaseConfigured) return NextResponse.json({ mode: "demo" });
  const input = parsed.data;
  try {
    const list = await readPlayerBookings(input.reference, input.mobile);
    if (input.action === "find") {
      // The mobile number stays out of the answer: they already typed it
      return NextResponse.json({ mode: "live", bookings: list.map((b) => ({ ...b, mobile: "" })) }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const booking = list.find((b) => b.id === input.id);
    if (!booking) return fail("That booking has changed. Look it up again.", 409);
    const play = runOf(list, booking);
    const catalogue = await readCatalogue();
    const plan = planChange(play, priceDay(booking.date), input.from, input.to, catalogue?.rates, catalogue?.promotions);
    if (!plan) return fail("Those times can't be used.", 400);
    if (plan.amount !== input.amount) return fail("The price has changed. Refresh the page and check it again.", 409);
    const db = supabaseAdmin();
    const args = { p_actor: null, ...changeArgs(play, input.from, input.to) };

    if (plan.kind === "shorten") {
      if (!canShorten(booking.date)) return fail(TODAY, 400);
      const { error } = await db.rpc("shorten_play", { ...args, p_totals: plan.totals });
      return error ? refused(error) : NextResponse.json({ ok: true });
    }

    if (!paymongoConfigured) return fail("Paying online isn't set up yet. Please message us and we'll add the time for you.", 503);
    const { data: group, error } = await db.rpc("extend_play", { ...args, p_before: plan.before, p_after: plan.after, p_method: null, p_hold_minutes: VENUE.holdMinutes });
    if (error) return refused(error);
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
    try {
      const session = await createCheckoutSession({
        reference: input.reference,
        lineItems: [{ name: `Added time · ${getCourt(booking.courtId)?.name} · ${booking.date}, now ${rangeLabel(input.from, input.to)}`, amount: plan.amount, quantity: 1 }],
        customer: { name: booking.name, phone: input.mobile },
        description: `PickleCorner booking ${input.reference}, added time`,
        successUrl: `${site}/book/success?ref=${input.reference}`,
        cancelUrl: `${site}/book/manage?ref=${input.reference}`,
      });
      // Without this row the webhook can't match the payment, so don't send the player to pay
      const { error: payErr } = await db.from("payments").insert({ checkout_group: group, provider_checkout_id: session.id, amount: plan.amount });
      if (payErr) throw new Error(`Could not record payment: ${payErr.message}`);
      return NextResponse.json({ checkoutUrl: session.checkoutUrl });
    } catch (e) {
      console.error(e);
      await db.from("bookings").update({ status: "cancelled" }).eq("checkout_group", group);
      return fail("Payment provider is unavailable. Please try again.", 502);
    }
  } catch (e) {
    console.error(e);
    return fail("Something went wrong. Please try again.", 500);
  }
}

function refused(error: { code?: string; message: string }) {
  if (error.code === "23P01" || error.message.includes("court_closed")) return fail("Someone just took that time. Please pick another.", 409);
  if (error.message.includes("too_late")) return fail(TODAY, 400);
  if (error.message.includes("booking_changed")) return fail("That booking has changed. Look it up again.", 409);
  console.error(error.code, error.message);
  return fail("Couldn't save that. Please try again.", 500);
}
