import { NextResponse } from "next/server";
import { hitpayConfigured, verifyHitpaySignature } from "@/lib/hitpay";
import { settleCheckout } from "@/lib/settle";
import { supabaseAdmin, supabaseConfigured } from "@/lib/supabase/server";

/**
 * HitPay webhook. Confirms a booking even if the player closes the page after paying.
 * Register this URL in HitPay for `payment_request.completed`.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyHitpaySignature(raw, req.headers.get("hitpay-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }
  const type = `${req.headers.get("hitpay-event-object")}.${req.headers.get("hitpay-event-type")}`;
  if (type !== "payment_request.completed") return NextResponse.json({ ok: true });
  if (!supabaseConfigured || !hitpayConfigured) return NextResponse.json({ error: "not set up" }, { status: 503 });

  try {
    const event = JSON.parse(raw);
    if (typeof event?.id !== "string") return NextResponse.json({ error: "malformed event" }, { status: 400 });
    const done = await settleCheckout({ session: event.id });
    if (!done) return NextResponse.json({ error: "payment not matched" }, { status: 500 });
    if (done.outcome === "pending") return NextResponse.json({ error: "not paid yet" }, { status: 500 });
    await supabaseAdmin().from("webhook_events").upsert({ id: `${type}:${event.id}`, type, payload: event });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "could not confirm booking" }, { status: 500 });
  }
}
