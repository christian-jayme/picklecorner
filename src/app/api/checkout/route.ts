import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { MAX_HOURS_PER_DAY, MAX_ORDER_HOURS, lastBookable, manilaToday } from "@/lib/booking-window";
import { findCode, readCatalogue } from "@/lib/catalogue";
import { ADDONS, COURTS, VENUE } from "@/lib/venue";
import { priceDay, slotStart } from "@/lib/bookings";
import { computeTotals } from "@/lib/pricing";
import { priceForRange, rangeLabel } from "@/lib/slots";
import { bookingReference, localMobile } from "@/lib/utils";
import { createCheckoutSession, paymongoConfigured } from "@/lib/paymongo";
import { supabaseAdmin, supabaseConfigured } from "@/lib/supabase/server";

const schema = z.object({
  slots: z
    .array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), courtId: z.string(), startMinute: z.number().int().min(0).max(1440), endMinute: z.number().int().min(0).max(1440) }))
    .min(1)
    .max(MAX_ORDER_HOURS),
  addons: z.record(z.string(), z.number().int().min(0).max(20)).default({}),
  promoCode: z.string().max(40).optional(),
  total: z.number().optional(), // what the player was shown
  customer: z.object({
    name: z.string().min(2).max(80),
    mobile: z.string().regex(/^(\+63|0)9\d{9}$/, "Use a PH mobile number, e.g. 0917xxxxxxx").transform(localMobile),
    email: z.string().email().optional().or(z.literal("")),
  }),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  }
  const { slots, addons, promoCode, total: shown, customer } = parsed.data;
  const startOf = (s: { date: string; startMinute: number }) => slotStart(s.date, s.startMinute);
  const endOf = (s: { date: string; endMinute: number }) => slotStart(s.date, s.endMinute);

  const last = lastBookable(manilaToday());
  if (slots.some((s) => s.date > last)) {
    return NextResponse.json({ error: `Online booking goes up to ${last}. For later dates, message us on Messenger or call the front desk.` }, { status: 400 });
  }
  const overlap = slots.some((a, i) => slots.slice(i + 1).some((b) => a.date === b.date && a.courtId === b.courtId && a.startMinute < b.endMinute && b.startMinute < a.endMinute));
  const perDay = new Map<string, number>();
  for (const s of slots) perDay.set(s.date, (perDay.get(s.date) ?? 0) + (s.endMinute - s.startMinute) / 60);
  const badSlot = slots.some(
    (s) =>
      !COURTS.some((c) => c.id === s.courtId) ||
      s.startMinute % VENUE.slotMinutes !== 0 ||
      s.startMinute < VENUE.hours.open ||
      s.endMinute % VENUE.slotMinutes !== 0 ||
      s.endMinute <= s.startMinute ||
      s.endMinute > VENUE.hours.close ||
      !(startOf(s).getTime() > Date.now()), // also catches impossible dates
  );
  const badAddon = Object.keys(addons).some((id) => !ADDONS.some((a) => a.id === id));
  const hours = [...perDay.values()];
  if (Math.max(...hours) > MAX_HOURS_PER_DAY || hours.reduce((a, h) => a + h, 0) > MAX_ORDER_HOURS || badSlot || badAddon || overlap) {
    return NextResponse.json({ error: "One of those slots can't be booked. Please pick again." }, { status: 400 });
  }
  // Never take money without a database to record it in, or hold slots nobody can pay for
  if (paymongoConfigured !== supabaseConfigured) {
    return NextResponse.json({ error: "Online booking isn't fully set up yet. Please contact the front desk." }, { status: 503 });
  }

  // Server is the source of truth for prices: read straight from the database, never the cached copy
  let catalogue, codes;
  try {
    catalogue = await readCatalogue();
    codes = catalogue && promoCode ? [await findCode(promoCode)].filter((c) => c !== null) : undefined;
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not load prices. Please try again." }, { status: 500 });
  }
  const priced = slots.map((s) => {
    const court = COURTS.find((c) => c.id === s.courtId);
    if (!court) throw new Error("Unknown court");
    return { ...s, court, price: priceForRange(s.courtId, priceDay(s.date), s.startMinute, s.endMinute, catalogue?.rates, catalogue?.promotions) };
  });
  const courtSubtotal = priced.reduce((a, s) => a + s.price, 0);
  const addonLines = Object.entries(addons)
    .filter(([, q]) => q > 0)
    .map(([id, q]) => {
      const a = ADDONS.find((x) => x.id === id);
      if (!a) throw new Error("Unknown add-on");
      return { addon: a, quantity: q };
    });
  const addonsTotal = addonLines.reduce((a, l) => a + l.addon.price * l.quantity, 0);
  const totals = computeTotals(courtSubtotal, addonsTotal, promoCode || undefined, codes);
  if (promoCode && totals.promoError) return NextResponse.json({ error: totals.promoError }, { status: 400 });
  if (supabaseConfigured && shown !== undefined && shown !== totals.total) {
    return NextResponse.json({ error: "Prices changed while you were booking. Please check your slots again." }, { status: 409 });
  }

  const reference = bookingReference();
  const group = randomUUID();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;

  // 1) Hold the slots (DB exclusion constraint rejects double-booking)
  if (supabaseConfigured) {
    const db = supabaseAdmin();
    await db.rpc("release_expired_holds");
    const times = priced.map((s) => startOf(s).getTime());
    const { data: blocked, error: blockErr } = await db
      .from("court_blocks")
      .select("court_id, starts_at, ends_at")
      .lt("starts_at", new Date(Math.max(...priced.map((s) => endOf(s).getTime()))).toISOString())
      .gt("ends_at", new Date(Math.min(...times)).toISOString());
    if (blockErr) return NextResponse.json({ error: "Could not check the court schedule" }, { status: 500 });
    const closed = priced.find((s, i) =>
      blocked.some((b) => b.court_id === s.courtId && Date.parse(b.starts_at) < endOf(s).getTime() && Date.parse(b.ends_at) > times[i]),
    );
    if (closed) return NextResponse.json({ error: `${closed.court.name} is closed at that time on ${closed.date}. Please pick another.` }, { status: 409 });
    const { data: cust, error: custErr } = await db
      .from("customers")
      .upsert({ full_name: customer.name, mobile: customer.mobile, email: customer.email || null }, { onConflict: "mobile" })
      .select("id")
      .single();
    if (custErr) return NextResponse.json({ error: "Could not save customer" }, { status: 500 });

    const holdUntil = new Date(Date.now() + VENUE.holdMinutes * 60_000).toISOString();
    // Each stretch gets its share of the discount, in centavos so they add up to exactly what was given
    let cents = Math.min(totals.discount, courtSubtotal) * 100;
    let left = courtSubtotal;
    const rows = priced.map((s, i) => {
      const share = Math.min(s.price, left ? Math.round((cents * s.price) / left) / 100 : 0);
      cents -= Math.round(share * 100);
      left -= s.price;
      return {
        reference: priced.length > 1 ? `${reference}-${i + 1}` : reference,
        court_id: s.courtId,
        customer_id: cust.id,
        starts_at: startOf(s).toISOString(),
        ends_at: endOf(s).toISOString(),
        status: "held",
        hold_expires_at: holdUntil,
        subtotal: s.price,
        discount: share,
        total: s.price - share,
        promo_code_id: totals.promo?.id ?? null,
        checkout_group: group,
      };
    });
    const { error } = await db.from("bookings").insert(rows);
    if (error) {
      if (error.message.includes("promo_used_up")) return NextResponse.json({ error: "That code has just been fully used. Remove it to continue." }, { status: 400 });
      if (error.message.includes("court_closed")) return NextResponse.json({ error: "One of those courts has just been closed at that time. Please pick another." }, { status: 409 });
      const taken = error.code === "23P01";
      return NextResponse.json(
        { error: taken ? "Someone just grabbed one of those slots. Please pick another." : "Could not hold slots" },
        { status: taken ? 409 : 500 },
      );
    }
    if (addonLines.length) {
      const { error: addonErr } = await db.from("booking_addons").insert(
        addonLines.map((l) => ({ checkout_group: group, addon_id: l.addon.id, quantity: l.quantity, unit_price: l.addon.price })),
      );
      if (addonErr) {
        await db.from("bookings").update({ status: "cancelled" }).eq("checkout_group", group);
        return NextResponse.json({ error: "Could not save add-ons" }, { status: 500 });
      }
    }
  }

  // 2) Create the PayMongo checkout
  if (paymongoConfigured) {
    try {
      // Repeats of the same court, time and price become one line with a quantity
      const courtLines = new Map<string, { name: string; amount: number; quantity: number }>();
      for (const s of priced) {
        const k = `${s.courtId}:${s.startMinute}:${s.endMinute}:${s.price}`;
        const line = courtLines.get(k);
        if (line) line.quantity++;
        else courtLines.set(k, { name: `${s.court.name} · ${rangeLabel(s.startMinute, s.endMinute)} · from ${s.date}`, amount: s.price, quantity: 1 });
      }
      const itemised = [
        ...courtLines.values(),
        ...addonLines.map((l) => ({ name: l.addon.name, amount: l.addon.price, quantity: l.quantity })),
      ];
      // Line items can't be negative, so a discounted order is sent as one line at the exact total
      const lineItems =
        totals.discount > 0
          ? [{ name: `Court booking ${reference} (${totals.promo?.code} applied)`, amount: totals.total, quantity: 1 }]
          : itemised;
      const session = await createCheckoutSession({
        reference,
        lineItems,
        customer: { name: customer.name, email: customer.email || undefined, phone: customer.mobile },
        description: `PickleCorner booking ${reference}`,
        successUrl: `${site}/book/success?ref=${reference}&order=${group}`,
        cancelUrl: `${site}/book?cancelled=${reference}`,
      });
      if (supabaseConfigured) {
        // Without this row the webhook can't match the payment, so don't send the player to pay
        const { error: payErr } = await supabaseAdmin()
          .from("payments")
          .insert({ checkout_group: group, provider_checkout_id: session.id, amount: totals.total });
        if (payErr) throw new Error(`Could not record payment: ${payErr.message}`);
      }
      return NextResponse.json({ mode: "live", reference, checkoutUrl: session.checkoutUrl, total: totals.total });
    } catch (e) {
      console.error(e);
      if (supabaseConfigured) await supabaseAdmin().from("bookings").update({ status: "cancelled" }).eq("checkout_group", group);
      return NextResponse.json({ error: "Payment provider is unavailable. Please try again." }, { status: 502 });
    }
  }

  // Demo mode: no payment keys configured
  return NextResponse.json({ mode: "demo", reference, total: totals.total });
}
